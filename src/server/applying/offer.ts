import { and, asc, eq, gt, inArray, isNotNull, isNull } from 'drizzle-orm';
import { z } from 'zod';
import {
  availableAgainLetter,
  noneChosenLetter,
  notChosenLetter,
  offerEndedLetter,
  offerLetter,
} from '@/copy/templates/applying-letters';
import { type Tx, withOrg } from '@/db/client';
import { applications, bookings, lettings, viewingSessions, viewingSlots } from '@/db/schema';
import { backTo } from '@/domain/applying/applying';
import { type PersonDecision, requireDecision } from '@/domain/decisions/person-decision';
import { type AnsweringHome, answeringHomeIn } from '@/server/answering/home';
import { applicationIn } from '@/server/answering/letters';
import type { Member } from '@/server/auth/member';
import type { LandlordVisit } from '@/server/decisions/landlord-visit';
import { recordDecision, recordLandlordDecision } from '@/server/decisions/record-decision';
import { UserFacingError } from '@/server/errors';
import { closeChecksIn, openChecksIn } from '@/server/home-checks/adults';
import { endLeaseIn } from '@/server/leases/end';
import { lockHomeIn } from '@/server/home-viewings/state';
import { cancelBookingMessages } from '@/server/messages/outbox';
import { recordEvent } from '@/server/record/events';
import { assertMayActOn } from '@/server/team/permissions';
import { sendApplyingLetterIn, sendLandlordLettersIn } from './letters';
import { addedElsewhereIn, offeredIn } from './state';

/** Who is choosing: someone letting the home, or its landlord on their own link. */
export type Chooser = { member: Member } | { visit: LandlordVisit };

const orgOf = (by: Chooser) =>
  'member' in by ? by.member.organisationId : by.visit.organisationId;

async function homeToDecide(tx: Tx, by: Chooser, lettingId: string): Promise<AnsweringHome> {
  const isId = z.uuid().safeParse(lettingId).success;
  if (isId) await lockHomeIn(tx, lettingId);
  const home = isId ? await answeringHomeIn(tx, lettingId) : null;
  if (!home) throw new UserFacingError('We couldn’t find that home.');
  if ('member' in by) await assertMayActOn(tx, by.member, lettingId, 'any');
  if (home.answering !== 'on' || !home.mayWrite) {
    throw new UserFacingError(
      'member' in by
        ? 'Switch Gaff on for this home first.'
        : `This home is on hold. ${home.from.person} can tell you more.`,
    );
  }
  return home;
}

/**
 * The decision, recorded as whoever made it: never the agent's where the landlord pressed. An
 * agent pressing for them is entering what the landlord said, and the record says so.
 */
const decide = (tx: Tx, by: Chooser, home: AnsweringHome, basis: Record<string, unknown>) =>
  'member' in by
    ? recordDecision(tx, {
        member: by.member,
        kind: 'choose_applicants',
        lettingId: home.id,
        homes: 'any',
        basis: { ...basis, landlordSaid: !home.from.owner },
      })
    : recordLandlordDecision(tx, { visit: by.visit, kind: 'choose_applicants', basis });

const actorOf = (decision: PersonDecision) =>
  decision.decidedBy.type === 'member'
    ? { type: 'person' as const, userId: decision.decidedBy.userId }
    : { type: 'landlord' as const, landlordId: decision.decidedBy.landlordId };

/** In the order they applied, which is the order they're shown in. */
const appliedIn = async (tx: Tx, lettingId: string) =>
  (
    await tx
      .select({ id: applications.id })
      .from(applications)
      .where(and(eq(applications.lettingId, lettingId), eq(applications.status, 'applied')))
      .orderBy(asc(applications.appliedAt), asc(applications.createdAt))
  ).map((each) => each.id);

/**
 * "Offer it": one household, chosen by a person from everyone who applied (rule 1). Everyone
 * else who asked to see the home or applied hears now, and can stay on its list. Viewings still
 * to come are off: the home is spoken for. Nobody is asked why, and nothing keeps a reason.
 */
export async function chooseHousehold(
  by: Chooser,
  lettingId: string,
  input: {
    applicationId: string;
    shown: readonly string[];
  },
  now = new Date(),
): Promise<void> {
  await withOrg(orgOf(by), async (tx) => {
    const home = await homeToDecide(tx, by, lettingId);
    const already = await offeredIn(tx, lettingId);
    // Pressed twice, or by both owners: the first stands.
    if (already === input.applicationId) return;
    if (already) throw new UserFacingError('Somebody has already been chosen.');
    const applied = await appliedIn(tx, lettingId);
    if (!applied.includes(input.applicationId)) {
      throw new UserFacingError('They’re no longer applying. Choose again.');
    }
    const decision = requireDecision(
      await decide(tx, by, home, {
        shown: applied.filter((id) => input.shown.includes(id)),
        chosen: input.applicationId,
      }),
      'choose_applicants',
      lettingId,
    );
    const added = await addedElsewhereIn(tx, lettingId);
    const joined = new Set(added.filter((each) => each.isIn).map((each) => each.applicationId));
    // Added to this household, and hasn't said yes yet: they hear of the offer as part of it.
    const addedHere = new Set(
      added
        .filter((each) => each.householdId === input.applicationId)
        .map((each) => each.applicationId),
    );
    const others = (
      await tx
        .select({ id: applications.id, appliedAt: applications.appliedAt })
        .from(applications)
        .where(
          and(
            eq(applications.lettingId, lettingId),
            isNotNull(applications.askedToViewAt),
            isNull(applications.personalDataDeletedAt),
            inArray(applications.status, [
              'enquired',
              'invited',
              'waitlisted',
              'booked',
              'attended',
              'applied',
            ]),
          ),
        )
    ).filter((each) => each.id !== input.applicationId && !joined.has(each.id));
    const viewingsOff = await callOffViewingsIn(tx, lettingId, now);
    await tx
      .update(applications)
      .set({ status: 'offered', offeredAt: now })
      .where(eq(applications.id, input.applicationId));
    if (others.length > 0) {
      await tx
        .update(applications)
        .set({
          status: 'not_chosen',
          passedOver: 'someone_else',
          staysOnListAt: null,
          viewingHeldUntil: null,
          viewingRemindAt: null,
        })
        .where(
          inArray(
            applications.id,
            others.map((each) => each.id),
          ),
        );
    }
    const inBoth = others.filter((each) => addedHere.has(each.id)).map((each) => each.id);
    if (inBoth.length > 0) {
      // If it comes to nothing, their own enquiry is back where it was.
      await tx
        .update(applications)
        .set({ staysOnListAt: now })
        .where(inArray(applications.id, inBoth));
    }
    await recordEvent(tx, {
      organisationId: home.organisationId,
      lettingId,
      actor: actorOf(decision),
      type: 'household.chosen',
      subject: { type: 'decision', id: decision.id },
      data: {
        decisionId: decision.id,
        applicationId: input.applicationId,
        applied: applied.length,
        told: others.length - inBoth.length,
      },
    });
    const chosen = await applicationIn(tx, input.applicationId);
    if (chosen) await openChecksIn(tx, chosen, actorOf(decision), now);
    await sendApplyingLetterIn(tx, {
      home,
      applicationId: input.applicationId,
      kind: 'offer',
      write: offerLetter,
    });
    for (const other of others) {
      if (addedHere.has(other.id)) continue;
      await sendApplyingLetterIn(tx, {
        home,
        applicationId: other.id,
        kind: 'not_chosen',
        write: (to) =>
          notChosenLetter(to, other.appliedAt !== null, viewingsOff.get(other.id) ?? null),
      });
    }
  });
}

/** The home is spoken for: nobody should turn up to see it. Who was booked, and for when. */
async function callOffViewingsIn(tx: Tx, lettingId: string, now: Date): Promise<Map<string, Date>> {
  const off = await tx
    .update(viewingSessions)
    .set({ cancelledAt: now })
    .where(
      and(
        eq(viewingSessions.lettingId, lettingId),
        isNull(viewingSessions.cancelledAt),
        gt(viewingSessions.startsAt, now),
      ),
    )
    .returning({ id: viewingSessions.id });
  if (off.length === 0) return new Map();
  const places = await tx
    .select({
      id: bookings.id,
      applicationId: bookings.applicationId,
      startsAt: viewingSlots.startsAt,
    })
    .from(bookings)
    .innerJoin(viewingSlots, eq(viewingSlots.id, bookings.slotId))
    .where(
      and(
        inArray(
          viewingSlots.sessionId,
          off.map((each) => each.id),
        ),
        eq(bookings.status, 'booked'),
      ),
    );
  for (const { id } of places) {
    await tx
      .update(bookings)
      .set({ status: 'cancelled', cancelledAt: now })
      .where(eq(bookings.id, id));
    await cancelBookingMessages(tx, id);
  }
  return new Map(places.map((place) => [place.applicationId, place.startsAt]));
}

/** "None of these": everyone who applied hears, and the home goes back to viewings. */
export async function chooseNobody(
  by: Chooser,
  lettingId: string,
  input: { shown: readonly string[] },
): Promise<void> {
  await withOrg(orgOf(by), async (tx) => {
    const home = await homeToDecide(tx, by, lettingId);
    // Only those they were shown: someone who applied a moment ago hasn't been looked at yet.
    const shown = (await appliedIn(tx, lettingId)).filter((id) => input.shown.includes(id));
    if (shown.length === 0 || (await offeredIn(tx, lettingId))) return;
    const decision = requireDecision(
      await decide(tx, by, home, { shown, chosen: null }),
      'choose_applicants',
      lettingId,
    );
    await tx
      .update(applications)
      .set({ status: 'not_chosen', passedOver: 'none_chosen' })
      .where(inArray(applications.id, shown));
    await tx.update(lettings).set({ landlordAskedAt: null }).where(eq(lettings.id, lettingId));
    await recordEvent(tx, {
      organisationId: home.organisationId,
      lettingId,
      actor: actorOf(decision),
      type: 'household.none_chosen',
      subject: { type: 'decision', id: decision.id },
      data: { decisionId: decision.id, told: shown.length },
    });
    for (const applicationId of shown) {
      await sendApplyingLetterIn(tx, {
        home,
        applicationId,
        kind: 'not_chosen',
        write: noneChosenLetter,
      });
    }
  });
}

/** "Choose someone else": whoever was chosen has gone quiet, or can't go ahead. */
export async function takeBackOffer(member: Member, lettingId: string): Promise<void> {
  await withOrg(member.organisationId, async (tx) => {
    const home = await homeToDecide(tx, { member }, lettingId);
    const offered = await offeredIn(tx, lettingId);
    if (!offered) return;
    const hasPaid = await endLeaseIn(tx, home, { member }, new Date());
    await recordDecision(tx, {
      member,
      kind: 'choose_applicants',
      lettingId,
      homes: 'any',
      basis: { tookBackFrom: offered },
    });
    await tx
      .update(applications)
      .set({ status: 'not_chosen', passedOver: 'someone_else', staysOnListAt: null })
      .where(eq(applications.id, offered));
    await closeChecksIn(tx, { id: offered }, 'everyone', new Date());
    await sendApplyingLetterIn(tx, {
      home,
      applicationId: offered,
      kind: 'offer_ended',
      write: (to) => offerEndedLetter(to, hasPaid),
    });
    await openAgainIn(tx, home, { applicationId: offered, by: { member } });
  });
}

/**
 * The home is free again. Everyone who stayed on its list goes back to where they were and
 * hears; whoever chooses is asked again if any of them had applied. The caller holds the home.
 */
export async function openAgainIn(
  tx: Tx,
  home: AnsweringHome,
  ended: { applicationId: string; by: 'renter' | { member: Member } },
): Promise<void> {
  const stayed = await tx
    .select({ id: applications.id, appliedAt: applications.appliedAt })
    .from(applications)
    .where(
      and(
        eq(applications.lettingId, home.id),
        eq(applications.status, 'not_chosen'),
        isNotNull(applications.staysOnListAt),
        isNull(applications.personalDataDeletedAt),
      ),
    );
  for (const { id } of stayed) await putBackIn(tx, home, id);
  await recordEvent(tx, {
    organisationId: home.organisationId,
    lettingId: home.id,
    actor:
      ended.by === 'renter'
        ? { type: 'renter', applicationId: ended.applicationId }
        : { type: 'person', userId: ended.by.member.userId },
    type: 'household.offer_ended',
    subject: { type: 'application', id: ended.applicationId },
    data: {
      applicationId: ended.applicationId,
      by: ended.by === 'renter' ? 'renter' : 'person',
      backOnList: stayed.length,
    },
  });
  const applied = (await appliedIn(tx, home.id)).length;
  const [letting] = await tx
    .select({ askedAt: lettings.landlordAskedAt })
    .from(lettings)
    .where(eq(lettings.id, home.id));
  if (applied > 0 && letting?.askedAt) await sendLandlordLettersIn(tx, home, applied, 'again');
}

/** One household back where it was, and told. */
export async function putBackIn(tx: Tx, home: AnsweringHome, applicationId: string) {
  const [person] = await tx
    .select({ appliedAt: applications.appliedAt })
    .from(applications)
    .where(eq(applications.id, applicationId));
  const [seen] = await tx
    .select({ id: bookings.id })
    .from(bookings)
    .where(and(eq(bookings.applicationId, applicationId), eq(bookings.status, 'attended')))
    .limit(1);
  const status = backTo({ hasApplied: person!.appliedAt !== null, came: seen !== undefined });
  await tx
    .update(applications)
    .set({ status, passedOver: null, staysOnListAt: null })
    .where(eq(applications.id, applicationId));
  await sendApplyingLetterIn(tx, {
    home,
    applicationId,
    kind: 'available_again',
    write: (to) => availableAgainLetter(to, status),
  });
}
