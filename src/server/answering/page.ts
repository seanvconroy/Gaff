import { and, asc, eq, isNotNull, sql } from 'drizzle-orm';
import { withOrg } from '@/db/client';
import { applications, operatorQuestions } from '@/db/schema';
import { firstNameOf } from '@/domain/accounts/first-run';
import type { RenterAnswers } from '@/domain/criteria/answers';
import { type RenterViewing, renterViewingOf } from '@/server/home-viewings/renter';
import { viewingsIn } from '@/server/home-viewings/state';
import {
  holderIn,
  holderOfIn,
  openRenterLink,
  type RenterApplying,
  renterApplyingIn,
} from '@/server/applying/apply';
import { resolveAccessLink } from '@/server/access/links';
import { confirmWaitingEnquiry } from '@/server/enquiries/ask-to-view';
import { askedFor } from '@/copy/enquiry-page';
import { askOnPage, askToViewIn } from './answer';
import { type AnsweringHome, answeringHomeIn, shownToIn } from './home';
import { applicationIn } from './letters';
import { carryOverIn } from './told';

/** What a renter's own page shows on the new letting side. */
export interface HomePage {
  home: AnsweringHome;
  renter: string;
  application: { id: string; fullName: string; email: string; answers: RenterAnswers };
  /** Where they stand with viewings. Null until they've asked to view. */
  viewing: RenterViewing | null;
  /** Where they stand with applying, which says it all once it has anything to say. */
  applying: RenterApplying;
  /** What they've asked that has an answer, oldest first. */
  answers: Array<{ question: string; answer: string }>;
}

/** Null where the link has ended, or its home was added to Gaff the old way. */
export async function homePageFor(token: string, now = new Date()): Promise<HomePage | null> {
  // UX-AV-6: the link in the first email of an enquiry made on Gaff. Opening it is the yes.
  const link =
    (await openRenterLink(token)) ??
    ((await confirmWaitingEnquiry(token)) ? await openRenterLink(token) : null);
  if (!link) return null;
  if (!link.isMember) return homePageOf(link.organisationId, link.subjectId, now);
  return withOrg(link.organisationId, async (tx) => {
    const holder = await holderOfIn(tx, link);
    const home = holder ? await answeringHomeIn(tx, holder.application.lettingId) : null;
    if (!holder || !home) return null;
    const applying = await renterApplyingIn(tx, holder, home.offered);
    if (!applying.askedBy && (!holder.member || !applying.standing)) return null;
    const { fullName } = holder.member ?? holder.application;
    // What the person who applied has asked, and the address they gave, stay theirs.
    return {
      home: { ...home, home: await shownToIn(tx, home, holder.application.id) },
      renter: firstNameOf(fullName),
      application: { id: holder.application.id, fullName, email: '', answers: {} },
      viewing: null,
      applying,
      answers: [],
    };
  });
}

/** The same page, for a renter's own list of enquiries. */
export async function homePageOf(
  organisationId: string,
  applicationId: string,
  now = new Date(),
): Promise<HomePage | null> {
  return withOrg(organisationId, async (tx) => {
    const application = await applicationIn(tx, applicationId);
    const home = application ? await answeringHomeIn(tx, application.lettingId) : null;
    if (!application || !home) return null;
    const answers = await tx
      .select({ question: operatorQuestions.question, answer: operatorQuestions.answer })
      .from(operatorQuestions)
      .where(
        and(
          eq(operatorQuestions.applicationId, application.id),
          eq(operatorQuestions.reason, 'no_facts'),
          isNotNull(operatorQuestions.answer),
        ),
      )
      .orderBy(asc(operatorQuestions.createdAt));
    return {
      home: { ...home, home: await shownToIn(tx, home, application.id) },
      renter: firstNameOf(application.fullName),
      application: {
        id: application.id,
        fullName: application.fullName,
        email: application.email,
        answers: application.answers ?? {},
      },
      viewing: application.askedToViewAt
        ? renterViewingOf(await viewingsIn(tx, application.lettingId), application.id, now)
        : null,
      applying: await renterApplyingIn(tx, await holderIn(tx, application), home.offered),
      answers: answers.map(({ question, answer }) => ({ question, answer: answer! })),
    };
  });
}

/** From here on, what Gaff holds is what they gave it themselves. */
const confirmed = { confirmedAt: sql`coalesce(${applications.confirmedAt}, now())` };

/**
 * "Ask to view", from their own page. `told` is what their own profile holds, which the page
 * showed them: it fills only what their enquiry didn't say.
 */
export async function askToView(token: string, told: RenterAnswers = {}): Promise<boolean> {
  const link = await resolveAccessLink(token, 'renter');
  if (!link) return false;
  return withOrg(link.organisationId, async (tx) => {
    const application = await applicationIn(tx, link.subjectId);
    if (!application || !(await answeringHomeIn(tx, application.lettingId))) return false;
    await tx.update(applications).set(confirmed).where(eq(applications.id, application.id));
    await carryOverIn(tx, application.id, told);
    await askToViewIn(tx, application);
    return true;
  });
}

/** A day's questions from one person: well past what anyone asks, and short of a flood. */
const MOST_A_DAY = 30;
const LONGEST = 500;

export type PageAnswer = { ok: true; said: string } | { ok: false };

/** A question typed on their own page. */
export async function askFromPage(token: string, text: string): Promise<PageAnswer> {
  const question = text.trim().slice(0, LONGEST);
  const link = question ? await resolveAccessLink(token, 'renter') : null;
  if (!link) return { ok: false };
  const room = await withOrg(link.organisationId, async (tx) => {
    const application = await applicationIn(tx, link.subjectId);
    if (!application) return false;
    await tx.update(applications).set(confirmed).where(eq(applications.id, application.id));
    const [today] = await tx
      .select({ n: sql<number>`count(*)::int` })
      .from(operatorQuestions)
      .where(
        and(
          eq(operatorQuestions.applicationId, application.id),
          sql`${operatorQuestions.createdAt} > now() - interval '1 day'`,
        ),
      );
    return (today?.n ?? 0) < MOST_A_DAY;
  });
  if (!room) return { ok: false };
  const said = await askOnPage({
    organisationId: link.organisationId,
    applicationId: link.subjectId,
    text: question,
  });
  if (!said) return { ok: false };
  return {
    ok: true,
    said: said.answer ?? askedFor(said.person, said.isMessage),
  };
}
