import { ALREADY_LET_TEMPLATE, alreadyLetLetter } from '@/copy/templates/lease-letters';
import { and, asc, desc, eq, isNull, notExists, sql } from 'drizzle-orm';
import { ALREADY_OFFERED_TEMPLATE, alreadyOfferedLetter } from '@/copy/templates/applying-letters';
import {
  askedOnGaff,
  ASKED_ON_GAFF_TEMPLATE,
  firstLetter,
  FIRST_LETTER_TEMPLATE,
  type PassedOn,
  questionAnswered,
  QUESTION_ANSWERED_TEMPLATE,
  viewingAskedFor,
  VIEWING_ASKED_TEMPLATE,
} from '@/copy/templates/letters';
import type { Tx } from '@/db/client';
import { applications, lettings, messages } from '@/db/schema';
import { stillToAsk } from '@/domain/enquiries/told';
import { type Letter, letterText } from '@/domain/messages/letter';
import { env } from '@/lib/env';
import { createAccessLink } from '@/server/access/links';
import { enqueue } from '@/server/jobs/enqueue';
import { type OutboundKind, queueMessage } from '@/server/messages/outbox';
import { type AnsweringHome, answeringHomeIn, detailsFrom, shownToIn } from './home';
import { keepQuestionsIn, resolveKnownIn, saidOf, whatIsAsked } from './questions';

type Application = typeof applications.$inferSelect;

export async function applicationIn(tx: Tx, id: string): Promise<Application | null> {
  const [application] = await tx
    .select()
    .from(applications)
    .where(and(eq(applications.id, id), isNull(applications.personalDataDeletedAt)));
  return application ?? null;
}

/** A renter's own page. Each email carries a link of its own, and only its hash is kept. */
async function pageUrl(tx: Tx, application: Application): Promise<string> {
  const token = await createAccessLink(tx, {
    organisationId: application.organisationId,
    purpose: 'renter',
    subjectId: application.id,
  });
  return new URL(`/r/${token}`, env().APP_URL).toString();
}

/** What every letter to a renter is made from. */
export const letterParts = async (tx: Tx, home: AnsweringHome, application: Application) => ({
  renterName: application.fullName,
  from: home.from,
  home: await shownToIn(tx, home, application.id),
  source: detailsFrom(application.sources),
  pageUrl: await pageUrl(tx, application),
});

export type LetterKind = Extract<
  OutboundKind,
  | 'first_letter'
  | 'question_answered'
  | 'viewing_asked'
  | 'invitation'
  | 'pick_reminder'
  | 'waitlisted'
  | 'not_invited'
  | 'viewing_off'
  | 'booking_confirmation'
  | 'reminder'
  | 'did_you_come'
  | 'apply_invitation'
  | 'application_received'
  | 'household_added'
  | 'household_changed'
  | 'offer'
  | 'not_chosen'
  | 'offer_ended'
  | 'available_again'
  | 'checks_reminder'
  | 'reference_missing'
  | 'lease_ready'
  | 'lease_reminder'
  | 'lease_signed'
  | 'account_changed'
  | 'money_in'
  | 'welcome'
  | 'page_added'
  | 'home_let'
>;

export async function queueLetter(
  tx: Tx,
  application: Application,
  input: {
    kind: LetterKind;
    templateKey: string;
    author: 'template' | 'ai' | 'person';
    authorUserId?: string;
    inReplyToId?: string;
    bookingId?: string;
    sendAt?: Date;
    written: { subject: string; letter: Letter };
  },
): Promise<void> {
  await queueMessage(tx, {
    organisationId: application.organisationId,
    lettingId: application.lettingId,
    applicationId: application.id,
    kind: input.kind,
    author: input.author,
    authorUserId: input.authorUserId,
    templateKey: input.templateKey,
    toAddress: application.email,
    subject: input.written.subject,
    body: letterText(input.written.letter),
    letter: input.written.letter,
    inReplyToId: input.inReplyToId,
    bookingId: input.bookingId,
    sendAt: input.sendAt,
  });
}

const hasFirstLetter = (tx: Tx) =>
  tx
    .select({ one: sql`1` })
    .from(messages)
    .where(and(eq(messages.applicationId, applications.id), eq(messages.kind, 'first_letter')));

/**
 * The first email to someone who asked about a home Gaff answers for: once each, however many
 * times or places they asked from. What they wrote is read by plain code alone: what Gaff knows
 * is answered in it, and anything else is passed on to the person letting.
 */
export async function sendFirstLetterIn(
  tx: Tx,
  home: AnsweringHome,
  applicationId: string,
  /** What they asked on the home's page on Gaff, already answered. */
  answered: Letter['answers'] = [],
): Promise<boolean> {
  if (home.answering !== 'on' || !home.mayWrite || home.isStale) return false;
  const application = await applicationIn(tx, applicationId);
  if (!application) return false;
  const [already] = await tx
    .select({ id: messages.id })
    .from(messages)
    .where(and(eq(messages.applicationId, applicationId), eq(messages.kind, 'first_letter')))
    .limit(1);
  if (already) return false;
  if (home.isLet) {
    await queueLetter(tx, application, {
      kind: 'first_letter',
      templateKey: ALREADY_LET_TEMPLATE,
      author: 'template',
      written: alreadyLetLetter(await letterParts(tx, home, application)),
    });
    return true;
  }
  if (home.offered) {
    await queueLetter(tx, application, {
      kind: 'first_letter',
      templateKey: ALREADY_OFFERED_TEMPLATE,
      author: 'template',
      written: alreadyOfferedLetter(await letterParts(tx, home, application)),
    });
    return true;
  }
  // Nobody has a page of their own to ask from before this letter: they asked on Gaff.
  if (application.askedToViewAt) {
    await queueLetter(tx, application, {
      kind: 'first_letter',
      templateKey: ASKED_ON_GAFF_TEMPLATE,
      author: 'template',
      written: askedOnGaff({
        ...(await letterParts(tx, home, application)),
        answers: answered,
        asksMore: stillToAsk(application.answers).length > 0,
      }),
    });
    return true;
  }
  const enquiries = await tx
    .select({ id: messages.id, body: messages.body })
    .from(messages)
    .where(and(eq(messages.applicationId, applicationId), eq(messages.kind, 'enquiry')))
    .orderBy(asc(messages.createdAt));
  const answers: Letter['answers'] = [];
  const passedOn: PassedOn[] = [];
  for (const enquiry of enquiries) {
    const kept = await keepQuestionsIn(tx, {
      home,
      applicationId,
      messageId: enquiry.id,
      from: 'enquiry',
      questions: await resolveKnownIn(tx, home, whatIsAsked(enquiry.body, 'enquiry')),
    });
    answers.push(...kept.answers);
    passedOn.push(...kept.passedOn);
  }
  await queueLetter(tx, application, {
    kind: 'first_letter',
    templateKey: FIRST_LETTER_TEMPLATE,
    author: 'template',
    inReplyToId: enquiries.at(-1)?.id,
    written: firstLetter({ ...(await letterParts(tx, home, application)), answers, passedOn }),
  });
  return true;
}

/**
 * The letter the newest person to ask would get, for whoever is about to say yes to it. Nothing
 * is kept or sent: its links go nowhere.
 */
export async function previewFirstLetterIn(
  tx: Tx,
  lettingId: string,
): Promise<{ letter: Letter } | null> {
  const home = await answeringHomeIn(tx, lettingId);
  const [newest] = await tx
    .select()
    .from(applications)
    .where(and(eq(applications.lettingId, lettingId), isNull(applications.personalDataDeletedAt)))
    .orderBy(desc(applications.firstEnquiredAt))
    .limit(1);
  if (!home || !newest) return null;
  const enquiries = await tx
    .select({ body: messages.body })
    .from(messages)
    .where(and(eq(messages.applicationId, newest.id), eq(messages.kind, 'enquiry')))
    .orderBy(asc(messages.createdAt));
  const asked = enquiries.flatMap((each) => whatIsAsked(each.body, 'enquiry'));
  const said = (await resolveKnownIn(tx, home, asked)).map((each) => saidOf(each, each.answer));
  return firstLetter({
    renterName: newest.fullName,
    from: home.from,
    home: home.asListed,
    source: detailsFrom(newest.sources),
    pageUrl: '',
    answers: said.flatMap((each) => each.answers),
    passedOn: said.flatMap((each) => each.passedOn),
  });
}

/** Switched on, or the agency confirmed: everyone who has been waiting hears now. How many. */
export async function sendWaitingLettersIn(tx: Tx, lettingId: string): Promise<number> {
  const home = await answeringHomeIn(tx, lettingId);
  if (!home) return 0;
  const waiting = await tx
    .select({ id: applications.id })
    .from(applications)
    .where(
      and(
        eq(applications.lettingId, lettingId),
        isNull(applications.personalDataDeletedAt),
        notExists(hasFirstLetter(tx)),
      ),
    )
    .orderBy(asc(applications.firstEnquiredAt));
  let sent = 0;
  for (const { id } of waiting) if (await sendFirstLetterIn(tx, home, id)) sent += 1;
  return sent;
}

/** An agency has just been confirmed: every home it had switched on starts answering. */
export async function sendHeldLettersIn(tx: Tx, organisationId: string): Promise<void> {
  const homes = await tx
    .select({ id: lettings.id })
    .from(lettings)
    .where(and(eq(lettings.organisationId, organisationId), eq(lettings.answering, 'on')));
  for (const { id } of homes) await sendWaitingLettersIn(tx, id);
}

/** What a renter asked has answers now, or has been passed on. */
export async function sendAnswersIn(
  tx: Tx,
  input: {
    home: AnsweringHome;
    application: Application;
    answers: Letter['answers'];
    passedOn: readonly PassedOn[];
    author: 'template' | 'ai' | 'person';
    authorUserId?: string;
    inReplyToId?: string;
  },
): Promise<void> {
  const { home, application } = input;
  await queueLetter(tx, application, {
    kind: 'question_answered',
    templateKey: QUESTION_ANSWERED_TEMPLATE,
    author: input.author,
    authorUserId: input.authorUserId,
    inReplyToId: input.inReplyToId,
    written: questionAnswered({
      ...(await letterParts(tx, home, application)),
      answers: input.answers,
      passedOn: input.passedOn,
      byAi: input.author === 'ai',
      askedToView: application.askedToViewAt !== null,
    }),
  });
}

export async function sendViewingAskedIn(
  tx: Tx,
  home: AnsweringHome,
  application: Application,
  inReplyToId: string,
): Promise<void> {
  await queueLetter(tx, application, {
    kind: 'viewing_asked',
    templateKey: VIEWING_ASKED_TEMPLATE,
    author: 'template',
    inReplyToId,
    written: viewingAskedFor({
      ...(await letterParts(tx, home, application)),
      asksMore: stillToAsk(application.answers).length > 0,
    }),
  });
}

/**
 * A renter's message about a home from an enquiry has just been kept. The first brings the first
 * letter; the same person asking from a second site gets no second one, only answers to what
 * they hadn't asked before. A reply by email is read by a job, since the AI may be needed.
 */
export async function messageArrivedIn(
  tx: Tx,
  organisationId: string,
  message: {
    kind: 'enquiry' | 'repeat' | 'reply';
    applicationId: string;
    lettingId: string;
    messageId: string;
  },
): Promise<void> {
  if (message.kind === 'reply') {
    await tx
      .update(applications)
      .set({ confirmedAt: sql`coalesce(${applications.confirmedAt}, now())` })
      .where(eq(applications.id, message.applicationId));
    await enqueue(
      tx,
      'draft_answers',
      { organisationId, messageId: message.messageId },
      { jobKey: `draft:${message.messageId}` },
    );
    return;
  }
  const home = await answeringHomeIn(tx, message.lettingId);
  if (!home || home.answering !== 'on' || !home.mayWrite || home.isStale) return;
  if (await sendFirstLetterIn(tx, home, message.applicationId)) return;
  const application = await applicationIn(tx, message.applicationId);
  const [repeat] = await tx
    .select({ body: messages.body })
    .from(messages)
    .where(eq(messages.id, message.messageId));
  if (!application || !repeat) return;
  const kept = await keepQuestionsIn(tx, {
    home,
    applicationId: application.id,
    messageId: message.messageId,
    from: 'enquiry',
    questions: await resolveKnownIn(tx, home, whatIsAsked(repeat.body, 'enquiry')),
  });
  // Nothing they hadn't asked already: the first letter stands.
  if (!kept.anyNew) return;
  await sendAnswersIn(tx, {
    home,
    application,
    answers: kept.answers,
    passedOn: kept.passedOn,
    author: 'template',
    inReplyToId: message.messageId,
  });
}
