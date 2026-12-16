import { eq, inArray } from 'drizzle-orm';
import { z } from 'zod';
import { emailSender, gaffSender } from '@/adapters/email';
import { layOutAlertEmail, layOutGaffEmail } from '@/copy/email-layout';
import { confirmSearchEmail, searchAlertEmail, searchWords } from '@/copy/saved';
import { cardLine, freeFrom } from '@/copy/search';
import { withSystem } from '@/db/client';
import { savedSearches, users } from '@/db/schema';
import { emailingFrequencySchema, filtersToKeep } from '@/domain/saved/saved';
import { searchHref } from '@/domain/search/filters';
import { openJson } from '@/lib/crypto';
import { env } from '@/lib/env';
import { formatRent, irishToday } from '@/lib/format';
import { publicHomePages } from '@/server/homes/public-homes';
import { nameKey, placeNames } from '@/server/search/where';

/**
 * The emails of saved searches (UX-SR-10): the one that confirms an address, and the alert. Each
 * is queued in the transaction that made it due and sent here by the worker, through the
 * approved email provider only (section 11). The job's payload holds IDs and public references;
 * the address is read here, when the email is sent, and never logged.
 */
export const savedSearchEmailJob = z.discriminatedUnion('kind', [
  z.object({ kind: z.literal('confirm'), savedSearchId: z.uuid() }),
  z.object({
    kind: z.literal('alert'),
    /** M86: how these searches hear, for the words of when the next one comes. */
    frequency: emailingFrequencySchema.default('daily'),
    /** The searches of one person or address that found a home, the first leading. */
    savedSearchIds: z.array(z.uuid()).min(1),
    /** The homes shown, by public reference, newest first. */
    homeRefs: z.array(z.string().regex(/^[0-9a-f]{12}$/)).min(1),
    /** UX-SR-34: how many more homes fit than are shown. */
    more: z.number().int().min(0).default(0),
    /** UX-SR-33: what a home's rent was, in cents, where its coming down is the news. */
    rentWas: z.record(z.string().regex(/^[0-9a-f]{12}$/), z.number().int().positive()).default({}),
    /** The alert's own run, so a retry of this email is the same email. */
    alertId: z.uuid(),
  }),
]);
export type SavedSearchEmailJob = z.infer<typeof savedSearchEmailJob>;

/**
 * Where a search's links go. The token is in the path; only its hash is kept. UX-SR-29: each
 * opens a page that reads and changes nothing; the button on the page does the thing.
 */
export const alertPaths = {
  confirm: (token: string) => `/alerts/${token}`,
  stop: (token: string) => `/alerts/${token}/stop`,
  /** M86, UX-SR-32: how often these searches email. */
  often: (token: string) => `/alerts/${token}/often`,
  /**
   * UX-SR-29: where a mail app's own "Unsubscribe" posts (RFC 8058). It answers a POST alone,
   * so nothing that only opens links can stop anyone's emails.
   */
  oneClickStop: (token: string) => `/api/alerts/${token}/stop`,
};

/**
 * UX-SR-29: the headers that put "Unsubscribe" in the mail app itself, beside the sender's name,
 * for every alert: one press there stops them, the same as "Stop these".
 */
export function unsubscribeHeaders(app: string, token: string): Record<string, string> {
  return {
    'List-Unsubscribe': `<${app}${alertPaths.oneClickStop(token)}>`,
    'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
  };
}

async function send(
  to: string,
  email: { subject: string; text: string; html: string },
  key: string,
  headers?: Record<string, string>,
): Promise<void> {
  await emailSender().send({
    to,
    from: gaffSender(),
    subject: email.subject,
    text: email.text,
    html: email.html,
    idempotencyKey: key,
    headers,
  });
}

export async function sendSavedSearchEmail(payload: unknown): Promise<void> {
  const job = savedSearchEmailJob.parse(payload);
  const app = env().APP_URL.replace(/\/$/, '');
  const ids = job.kind === 'confirm' ? [job.savedSearchId] : job.savedSearchIds;
  const rows = await withSystem((tx) =>
    tx
      .select({
        id: savedSearches.id,
        email: savedSearches.email,
        accountEmail: users.email,
        filters: savedSearches.filters,
        frequency: savedSearches.frequency,
        tokenSealed: savedSearches.tokenSealed,
      })
      .from(savedSearches)
      .leftJoin(users, eq(users.id, savedSearches.userId))
      .where(inArray(savedSearches.id, ids)),
  );
  // Stopped or deleted since it was queued: there's nobody to write to.
  const searches = ids
    .map((id) => rows.find((row) => row.id === id))
    .filter((row) => row !== undefined);
  const lead = searches[0];
  if (!lead) return;
  const to = lead.email ?? lead.accountEmail;
  if (!to) return;
  const token = openJson<string>(lead.tokenSealed);
  // Each search's place, as Gaff's own place index names it.
  const names = await placeNames(searches.map((search) => filtersToKeep(search.filters)));
  const wordsOf = (filters: unknown) => {
    const kept = filtersToKeep(filters);
    return searchWords(kept, new Date(), names.get(nameKey(kept)) ?? '');
  };

  if (job.kind === 'confirm') {
    const frequency = emailingFrequencySchema.safeParse(lead.frequency);
    const email = confirmSearchEmail({
      search: wordsOf(lead.filters),
      confirmUrl: `${app}${alertPaths.confirm(token)}`,
      frequency: frequency.success ? frequency.data : 'instant',
    });
    const laidOut = layOutGaffEmail({
      subject: email.subject,
      body: email.text,
      button: email.button,
      appUrl: env().APP_URL,
    });
    await send(to, { subject: email.subject, ...laidOut }, `saved-search-confirm-${lead.id}`);
    return;
  }

  // A home let or taken off Gaff since the alert was queued is left out.
  const pages = await publicHomePages(job.homeRefs);
  const today = irishToday();
  const homes = job.homeRefs.flatMap((ref) => {
    const page = pages.get(ref);
    if (page?.state !== 'live') return [];
    const { home, photos } = page.home;
    const [kind, where] = cardLine(home).split(' · ');
    const was = job.rentWas[ref];
    return [
      {
        address: `${home.addressLine1}, ${where ?? home.area}`,
        kind: kind ?? '',
        area: home.area,
        rent: formatRent(home.monthlyRentCents),
        free: freeFrom(home.availableFrom, today),
        // Only where it is still lower than it was.
        rentWas: was !== undefined && was > home.monthlyRentCents ? formatRent(was) : null,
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
    stopUrl: `${app}${alertPaths.stop(token)}`,
    frequency: job.frequency,
    oftenUrl: `${app}${alertPaths.often(token)}`,
  });
  const laidOut = layOutAlertEmail({ ...email, appUrl: env().APP_URL });
  await send(
    to,
    { subject: email.subject, ...laidOut },
    `saved-search-alert-${job.alertId}`,
    unsubscribeHeaders(app, token),
  );
}
