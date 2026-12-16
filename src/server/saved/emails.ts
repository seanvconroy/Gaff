import { eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { emailSender, gaffSender } from '@/adapters/email';
import { layOutAlertEmail } from '@/copy/email-layout';
import { searchAlertEmail, searchWords } from '@/copy/saved';
import { cardWords } from '@/copy/search';
import { withSystem } from '@/db/client';
import { savedSearches, users } from '@/db/schema';
import { cardListerName } from '@/domain/homes/home-page';
import { filtersToKeep } from '@/domain/saved/saved';
import { searchHref } from '@/domain/search/filters';
import { openJson } from '@/lib/crypto';
import { env } from '@/lib/env';
import { formatRent } from '@/lib/format';
import { publicHomePages } from '@/server/homes/public-homes';
import { nameKey, placeNames } from '@/server/search/where';

/**
 * The email of saved searches (UX-SR-10): the alert, to the signed-in address of the person who
 * saved the search. It is queued in the transaction that made it due and sent here by the worker, through the
 * approved email provider only (section 11). The job's payload holds IDs and public references;
 * the address is read here, when the email is sent, and never logged.
 */
export const savedSearchEmailJob = z.object({
  kind: z.literal('alert'),
  /** The searches of one person that found a home, the first leading. */
  savedSearchIds: z.array(z.uuid()).min(1),
  /** The homes shown, by public reference, newest first. */
  homeRefs: z.array(z.string().regex(/^[0-9a-f]{12}$/)).min(1),
  /** UX-SR-48: how many more homes fit than are shown. */
  more: z.number().int().min(0).default(0),
  /** The alert's own run, so a retry of this email is the same email. */
  alertId: z.uuid(),
});
export type SavedSearchEmailJob = z.infer<typeof savedSearchEmailJob>;

/**
 * Where an alert's links go. "Manage alerts" is Saved, which takes a sign-in. "Unsubscribe"
 * takes none: its token is in the path, and only the token's hash is kept. UX-SR-43: it opens a
 * page that reads and changes nothing; the button on the page does the thing.
 */
export const alertPaths = {
  manage: '/saved',
  stop: (token: string) => `/alerts/${token}/stop`,
  /**
   * UX-SR-43: where a mail app's own "Unsubscribe" posts (RFC 8058). It answers a POST alone,
   * so nothing that only opens links can stop anyone's emails.
   */
  oneClickStop: (token: string) => `/api/alerts/${token}/stop`,
};

/**
 * UX-SR-43: the headers that put "Unsubscribe" in the mail app itself, beside the sender's name,
 * for every alert: one press there stops them, the same as the email's own link.
 */
export function unsubscribeHeaders(app: string, token: string): Record<string, string> {
  return {
    'List-Unsubscribe': `<${app}${alertPaths.oneClickStop(token)}>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
  };
}

export async function sendSavedSearchEmail(payload: unknown): Promise<void> {
  const job = savedSearchEmailJob.parse(payload);
  const app = env().APP_URL.replace(/\/$/, '');
  const rows = await withSystem((tx) =>
    tx
      .select({
        id: savedSearches.id,
        to: users.email,
        filters: savedSearches.filters,
        tokenSealed: savedSearches.tokenSealed,
      })
      .from(savedSearches)
      .innerJoin(users, eq(users.id, savedSearches.userId))
      .where(inArray(savedSearches.id, job.savedSearchIds)),
  );
  // Removed since it was queued: there's nobody to write to.
  const searches = job.savedSearchIds
    .map((id) => rows.find((row) => row.id === id))
    .filter((row) => row !== undefined);
  const lead = searches[0];
  if (!lead) return;
  const token = openJson<string>(lead.tokenSealed);
  // Each search's place, as Gaff's own place index names it.
  const names = await placeNames(searches.map((search) => filtersToKeep(search.filters)));
  const wordsOf = (filters: unknown) => {
    const kept = filtersToKeep(filters);
    return searchWords(kept, new Date(), names.get(nameKey(kept)) ?? '');
  };

  // A home let or taken off Gaff since the alert was queued is left out.
  const pages = await publicHomePages(job.homeRefs);
  const homes = job.homeRefs.flatMap((ref) => {
    const page = pages.get(ref);
    if (page?.state !== 'live') return [];
    const { home, photos } = page.home;
    const words = cardWords({
      ...home,
      rentCents: home.monthlyRentCents,
      liveAt: page.home.liveAt,
      listerName: cardListerName(page.home.lister),
    });
    return [
      {
        kind: words.line.split(' · ')[0] ?? '',
        area: home.area,
        rent: formatRent(home.monthlyRentCents),
        facts: words.facts,
        where: words.where,
        free: words.available,
        lister: words.lister,
        url: `${app}${page.home.href}`,
        photo: photos[0] ? `${app}${photos[0].preview}` : null,
      },
    ];
  });
  if (homes.length === 0) return;
  const email = searchAlertEmail({
    homes,
    more: job.more,
    searches: searches.map((search) => wordsOf(search.filters)),
    searchUrl: `${app}${searchHref(filtersToKeep(lead.filters))}`,
    manageUrl: `${app}${alertPaths.manage}`,
    unsubscribeUrl: `${app}${alertPaths.stop(token)}`,
  });
  const laidOut = layOutAlertEmail({ ...email, appUrl: env().APP_URL });
  await emailSender().send({
    to: lead.to,
    from: gaffSender(),
    subject: email.subject,
    text: laidOut.text,
    html: laidOut.html,
    idempotencyKey: `saved-search-alert-${job.alertId}`,
    headers: unsubscribeHeaders(app, token),
  });
}
