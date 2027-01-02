import { and, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { Tx } from '@/db/client';
import { checkDocuments, checks, messages } from '@/db/schema';
import { type CheckFacts, REMIND_AFTER_DAYS } from '@/domain/home-checks/steps';
import { namesAgree } from '@/domain/identity/identity';
import { openJson, sealJson } from '@/lib/crypto';
import { endAccessLinks } from '@/server/access/links';
import type { applicationIn } from '@/server/answering/letters';
import { householdOf } from '@/server/household/household';
import { enqueue } from '@/server/jobs/enqueue';
import { recordEvent } from '@/server/record/events';

/**
 * The checks of a household that has been offered a home. Each adult has three of their own:
 * ID, that they can pay, and somebody who knows them as a tenant. They exist only once a person
 * has pressed "Offer it", and end with the offer.
 */
export type Application = NonNullable<Awaited<ReturnType<typeof applicationIn>>>;
export type Check = typeof checks.$inferSelect;

export interface Adult {
  /** Null for whoever asked about the home. */
  memberId: string | null;
  fullName: string;
  email: string;
  phone: string | null;
}

/** Everyone moving in, whoever asked about the home first. */
export async function adultsIn(tx: Tx, application: Application): Promise<Adult[]> {
  const { fullName, email, phone } = application;
  return [
    { memberId: null, fullName, email, phone },
    ...(await householdOf(tx, application.id)).map(({ id, ...each }) => ({
      memberId: id,
      ...each,
    })),
  ];
}

export interface AdultChecks {
  identity: Check;
  pay: Check;
  reference: Check;
}

export async function checksIn(tx: Tx, applicationId: string): Promise<Check[]> {
  return tx.select().from(checks).where(eq(checks.applicationId, applicationId));
}

/** One adult's three. Null before they've been chosen. */
export function checksOf(all: readonly Check[], memberId: string | null): AdultChecks | null {
  const find = (kind: Check['kind']) =>
    all.find((check) => check.memberId === memberId && check.kind === kind);
  const [identity, pay, reference] = [find('identity'), find('income'), find('landlord_reference')];
  return identity && pay && reference ? { identity, pay, reference } : null;
}

/** What Gaff keeps of an ID: the name on it and how it was seen. Never an image or a number. */
export interface SeenId {
  verifiedName: string;
  /** Somebody letting the home looked at it. Absent: it was scanned. */
  seen?: 'in_person' | 'video';
  /** The name differs from the one they gave, and they say both are theirs. */
  stands?: true;
}

export const seenIdOf = (check: Check): SeenId | null =>
  check.status === 'passed' && check.resultSealed ? openJson<SeenId>(check.resultSealed) : null;

export const namesDiffer = (id: SeenId | null, adult: Pick<Adult, 'fullName'>) =>
  id !== null && !namesAgree(id.verifiedName, adult.fullName);

/** Where each of their checks stands, for the rules. */
export function factsOf(own: AdultChecks, adult: Pick<Adult, 'fullName'>): CheckFacts {
  const id = seenIdOf(own.identity);
  return {
    identity: {
      status: own.identity.status,
      asksPerson: own.identity.inPersonAt !== null,
      asksName: namesDiffer(id, adult) && !id?.stands,
    },
    pay: { status: own.pay.status },
    reference: { status: own.reference.status },
  };
}

const DAY = 86_400_000;

/** A person has chosen them: each adult's checks are there to do, with nothing done twice. */
export async function openChecksIn(
  tx: Tx,
  application: Application,
  by: { type: 'person'; userId: string } | { type: 'landlord'; landlordId: string },
  now: Date,
): Promise<void> {
  const { organisationId, lettingId, id: applicationId } = application;
  const adults = await adultsIn(tx, application);
  const made = await tx
    .insert(checks)
    .values(
      adults.flatMap(({ memberId }) =>
        (['identity', 'income', 'landlord_reference'] as const).map((kind) => ({
          organisationId,
          lettingId,
          applicationId,
          memberId,
          kind,
        })),
      ),
    )
    .onConflictDoNothing()
    .returning({ id: checks.id });
  await recordEvent(tx, {
    organisationId,
    lettingId,
    actor: by,
    type: 'checks.requested',
    subject: { type: 'application', id: applicationId },
    data: { applicationId, checks: made.length },
  });
  await remindLaterIn(tx, application, 1, now);
}

export const remindLaterIn = (
  tx: Tx,
  application: Pick<Application, 'id' | 'organisationId'>,
  round: number,
  now: Date,
) =>
  enqueue(
    tx,
    'remind_checks',
    { organisationId: application.organisationId, applicationId: application.id, round },
    {
      runAt: new Date(now.getTime() + REMIND_AFTER_DAYS * DAY),
      jobKey: `remind_checks:${application.id}`,
    },
  );

export const cancelRemindersIn = (tx: Tx, checkId: string) =>
  tx
    .update(messages)
    .set({ status: 'cancelled' })
    .where(and(eq(messages.checkId, checkId), eq(messages.status, 'scheduled')));

/** Nobody waits on a referee any more: their link ends and nothing else is sent to them. */
export async function stopAskingIn(tx: Tx, checkId: string): Promise<void> {
  await cancelRemindersIn(tx, checkId);
  await endAccessLinks(tx, { purpose: 'referee', subjectId: checkId });
}

/**
 * The offer has come to nothing, or one of them isn't moving in. What they shared is out of
 * reach at once and its files go that night; referees are left alone. An ID that passed stays
 * with the application, so nobody is asked for it twice if the home comes back to them.
 */
export async function closeChecksIn(
  tx: Tx,
  application: Pick<Application, 'id'>,
  only: { memberId: string } | 'everyone',
  now: Date,
): Promise<void> {
  const mine = (await checksIn(tx, application.id)).filter(
    (check) => only === 'everyone' || check.memberId === only.memberId,
  );
  const ending = mine.filter((check) => check.kind !== 'identity');
  if (ending.length === 0) return;
  for (const check of ending) {
    if (check.kind === 'landlord_reference') await stopAskingIn(tx, check.id);
  }
  const ids = ending.map((check) => check.id);
  await tx
    .update(checks)
    .set({
      status: 'to_do',
      refereeName: null,
      refereeEmail: null,
      refereeIs: null,
      resultSealed: null,
      reason: null,
      requestedAt: null,
      completedAt: null,
      remindersSent: 0,
    })
    .where(inArray(checks.id, ids));
  await tx
    .update(checks)
    .set({ inPersonAt: null })
    .where(
      inArray(
        checks.id,
        mine.map((check) => check.id),
      ),
    );
  await tx
    .update(checkDocuments)
    .set({ readingSealed: null, deleteAfter: now })
    .where(and(inArray(checkDocuments.checkId, ids), isNull(checkDocuments.deletedAt)));
  if (only === 'everyone') return;
  // If the one who was paying isn't moving in, it's asked again of everyone who is.
  const pays = (await checksIn(tx, application.id)).filter(
    (check) => check.kind === 'income' && check.memberId !== only.memberId,
  );
  if (pays.length > 0 && pays.every((check) => check.status === 'not_needed')) {
    await tx
      .update(checks)
      .set({ status: 'to_do', completedAt: null })
      .where(
        inArray(
          checks.id,
          pays.map((check) => check.id),
        ),
      );
  }
}

/** The name on their ID goes with their own yes to it, for the lease to come. */
export const standsBy = (id: SeenId) => sealJson({ ...id, stands: true } satisfies SeenId);

/** Counts one more reminder to an adult, on whichever of their checks is still to do. */
export const countReminder = (tx: Tx, checkId: string) =>
  tx
    .update(checks)
    .set({ remindersSent: sql`${checks.remindersSent} + 1` })
    .where(eq(checks.id, checkId));
