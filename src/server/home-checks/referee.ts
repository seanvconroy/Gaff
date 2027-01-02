import { and, eq } from 'drizzle-orm';
import {
  CHECK_LETTERS_VERSION,
  referenceLetter,
  referenceMissingLetter,
} from '@/copy/templates/check-letters';
import { type Tx, withOrg } from '@/db/client';
import { checks } from '@/db/schema';
import { firstNameOf } from '@/domain/accounts/first-run';
import { referenceSchedule } from '@/domain/checks/checks';
import { askReferee, type RefereeIs, readAnswers } from '@/domain/home-checks/references';
import { letterText } from '@/domain/messages/letter';
import { sealJson } from '@/lib/crypto';
import { env } from '@/lib/env';
import { createAccessLink, resolveAccessLink } from '@/server/access/links';
import { type AnsweringHome, answeringHomeIn } from '@/server/answering/home';
import { applicationIn } from '@/server/answering/letters';
import { sendApplyingLetterIn } from '@/server/applying/letters';
import { enqueue } from '@/server/jobs/enqueue';
import { queueMessage } from '@/server/messages/outbox';
import { recordEvent } from '@/server/record/events';
import { adultsIn, cancelRemindersIn, type Check, stopAskingIn } from './adults';
import type { AtChecks } from './renter';

/**
 * A referee on the new letting side: asked the moment they're named, reminded twice, and never
 * told which home it is. If they can't or don't answer, it's back with the renter, who can name
 * somebody else.
 */
export async function askRefereeIn(
  tx: Tx,
  { own, adult, home, application }: AtChecks,
  referee: { is: RefereeIs; name: string; email: string },
  now: Date,
): Promise<void> {
  const { reference } = own;
  // Whoever was asked before has nothing more to answer, and their link opens nothing.
  await stopAskingIn(tx, reference.id);
  await tx
    .update(checks)
    .set({
      status: 'in_progress',
      refereeName: referee.name,
      refereeEmail: referee.email,
      refereeIs: referee.is,
      reason: null,
      requestedAt: now,
      completedAt: null,
    })
    .where(eq(checks.id, reference.id));
  const schedule = referenceSchedule(now);
  const token = await createAccessLink(tx, {
    organisationId: home.organisationId,
    purpose: 'referee',
    subjectId: reference.id,
  });
  const send = async (sendAt: Date, isReminder: boolean) => {
    const { subject, letter } = referenceLetter({
      refereeName: referee.name,
      renterName: adult.fullName,
      is: referee.is,
      from: home.from,
      home: home.home,
      isReminder,
      pageUrl: new URL(`/reference/${token}`, env().APP_URL).toString(),
    });
    const kind = isReminder ? ('reference_reminder' as const) : ('reference_request' as const);
    await queueMessage(tx, {
      organisationId: home.organisationId,
      lettingId: home.id,
      applicationId: application.id,
      checkId: reference.id,
      kind,
      author: 'template',
      templateKey: `home_${kind}@${CHECK_LETTERS_VERSION}`,
      toAddress: referee.email,
      subject,
      body: letterText(letter),
      letter,
      sendAt,
    });
  };
  await send(now, false);
  for (const sendAt of schedule.reminders) await send(sendAt, true);
  await enqueue(
    tx,
    'home_reference_overdue',
    { organisationId: home.organisationId, checkId: reference.id },
    { runAt: schedule.noAnswerAt, jobKey: `home_reference_overdue:${reference.id}` },
  );
  const record = {
    organisationId: home.organisationId,
    lettingId: home.id,
    actor: { type: 'renter', applicationId: application.id },
    subject: { type: 'check', id: reference.id },
    data: { checkId: reference.id, kind: 'landlord_reference' },
  } as const;
  await recordEvent(tx, { ...record, type: 'reference.named' });
  await recordEvent(tx, { ...record, type: 'reference.requested' });
}

/** What a referee's page shows. */
export interface HomeReference {
  from: AnsweringHome['from'];
  renter: string;
  is: RefereeIs;
  questions: ReturnType<typeof askReferee>;
  /** They've answered, or said they can't. */
  ended: 'answered' | 'cant_give' | null;
}

const refereeCheckIn = async (tx: Tx, checkId: string) => {
  const [check] = await tx.select().from(checks).where(eq(checks.id, checkId)).for('update');
  // One on the old letting side has a page of its own.
  return check?.refereeIs ? { ...check, refereeIs: check.refereeIs } : null;
};

const whoseIs = async (tx: Tx, check: Check) => {
  const application = await applicationIn(tx, check.applicationId);
  if (application?.status !== 'offered') return null;
  const adults = await adultsIn(tx, application);
  return adults.find((each) => each.memberId === check.memberId) ?? null;
};

export async function homeReferenceFor(token: string): Promise<HomeReference | null> {
  const link = await resolveAccessLink(token, 'referee');
  if (!link) return null;
  return withOrg(link.organisationId, async (tx) => {
    const check = await refereeCheckIn(tx, link.subjectId);
    const renter = check ? await whoseIs(tx, check) : null;
    const home = check ? await answeringHomeIn(tx, check.lettingId) : null;
    if (!check || !renter || !home) return null;
    return {
      from: home.from,
      renter: renter.fullName,
      is: check.refereeIs,
      questions: askReferee(check.refereeIs, firstNameOf(renter.fullName)),
      ended:
        check.status === 'answered'
          ? 'answered'
          : check.reason === 'cant_give'
            ? 'cant_give'
            : null,
    };
  });
}

/** Their answers, sealed. Null where the link has ended; otherwise the questions left out. */
export async function answerReference(
  token: string,
  values: Readonly<Record<string, unknown>>,
  now = new Date(),
): Promise<string[] | null> {
  const link = await resolveAccessLink(token, 'referee');
  if (!link) return null;
  return withOrg(link.organisationId, async (tx) => {
    const check = await refereeCheckIn(tx, link.subjectId);
    if (!check || !(await whoseIs(tx, check))) return null;
    if (check.status === 'answered' || check.reason === 'cant_give') return [];
    const read = readAnswers(check.refereeIs, values);
    if (!read.ok) return read.missing;
    await tx
      .update(checks)
      .set({
        status: 'answered',
        reason: null,
        resultSealed: sealJson(read.answers),
        completedAt: now,
      })
      .where(eq(checks.id, check.id));
    await noteEndIn(tx, check, 'answered');
    return [];
  });
}

const noteEndIn = async (tx: Tx, check: Check, outcome: 'answered' | 'cant_give' | 'no_answer') => {
  await recordEvent(tx, {
    organisationId: check.organisationId,
    lettingId: check.lettingId,
    actor: { type: 'system' },
    type: 'check.completed',
    subject: { type: 'check', id: check.id },
    data: { checkId: check.id, kind: 'landlord_reference', outcome },
  });
  // Their page stays open, to say thanks. A late answer is still welcome after six days.
  await cancelRemindersIn(tx, check.id);
};

/** "I can't give this reference": nothing is asked of them and no reason is kept. */
export async function cantGiveReference(token: string, now = new Date()): Promise<boolean> {
  const link = await resolveAccessLink(token, 'referee');
  if (!link) return false;
  return withOrg(link.organisationId, async (tx) => {
    const check = await refereeCheckIn(tx, link.subjectId);
    if (!check) return false;
    if (check.status === 'in_progress') await missedIn(tx, check, 'cant_give', now);
    return true;
  });
}

/** Six days, two reminders and no answer. */
export async function referenceOverdue(input: {
  organisationId: string;
  checkId: string;
}): Promise<void> {
  await withOrg(input.organisationId, (tx) => referenceMissedIn(tx, input.checkId, 'no_answer'));
}

/** The renter hears, unless it has been answered or somebody else has been asked since. */
export async function referenceMissedIn(
  tx: Tx,
  checkId: string,
  why: 'undelivered' | 'no_answer',
  /** Whose address turned it away: nobody asked since is taken for them. */
  toAddress?: string,
): Promise<void> {
  const check = await refereeCheckIn(tx, checkId);
  if (check?.status !== 'in_progress') return;
  if (toAddress !== undefined && check.refereeEmail !== toAddress) return;
  await missedIn(tx, check, why, new Date());
}

async function missedIn(
  tx: Tx,
  check: Check,
  why: 'cant_give' | 'undelivered' | 'no_answer',
  now: Date,
): Promise<void> {
  await tx
    .update(checks)
    .set({ status: 'no_answer', reason: why === 'no_answer' ? null : why, completedAt: now })
    .where(and(eq(checks.id, check.id), eq(checks.status, 'in_progress')));
  await noteEndIn(tx, check, why === 'cant_give' ? 'cant_give' : 'no_answer');
  const home = await answeringHomeIn(tx, check.lettingId);
  if (!home || !(await whoseIs(tx, check))) return;
  await sendApplyingLetterIn(tx, {
    home,
    applicationId: check.applicationId,
    kind: 'reference_missing',
    to: check.memberId ? { memberId: check.memberId } : 'applicant',
    write: (to) => referenceMissingLetter(to, check.refereeName ?? 'They', why),
  });
}
