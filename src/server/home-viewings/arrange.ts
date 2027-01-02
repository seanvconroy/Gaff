import { and, eq, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { applyLetter } from '@/copy/templates/applying-letters';
import { calledOffLetter, notInvitedLetter, waitingLetter } from '@/copy/templates/viewing-letters';
import { type Tx, withOrg } from '@/db/client';
import { applications, bookings, lettings, viewingSessions, viewingSlots } from '@/db/schema';
import { toldLine } from '@/domain/enquiries/told';
import { runsOnCards } from '@/domain/lettings/home';
import { placesIn, bookableTimes, type ViewingTimes } from '@/domain/viewings/times';
import { canStillBook, placesFree } from '@/domain/viewings/places';
import { requireDecision } from '@/domain/decisions/person-decision';
import { irishToday } from '@/lib/format';
import { type AnsweringHome, answeringHomeIn } from '@/server/answering/home';
import { sendApplyingLetterIn } from '@/server/applying/letters';
import type { Member } from '@/server/auth/member';
import { recordDecision } from '@/server/decisions/record-decision';
import { UserFacingError } from '@/server/errors';
import { cancelBookingMessages } from '@/server/messages/outbox';
import { recordEvent } from '@/server/record/events';
import { assertMayActOn } from '@/server/team/permissions';
import { sendViewingLetterIn } from './letters';
import { movePlacesIn } from './places';
import { type Asker, lockHomeIn, sessionsOf, type Viewings, viewingsIn } from './state';

const notFound = () => new UserFacingError('We couldn’t find that home.');
const isId = (id: string) => z.uuid().safeParse(id).success;

/** Who a person is shown: everyone who has asked and has no viewing yet, in the order they asked. */
function toShow({ people, times }: Viewings, now: Date): Asker[] {
  return people.filter((person) => {
    if (['enquired', 'waitlisted', 'not_invited'].includes(person.status)) return true;
    // Invited, and keeping a place or still free to take one: there's nothing to ask again.
    return (
      person.status === 'invited' &&
      !(person.heldUntil && person.heldUntil > now) &&
      !times.some((time) => canStillBook(time, now))
    );
  });
}

export interface PersonToShow {
  id: string;
  name: string;
  /** "2 people · 1 March · two years". */
  told: string | null;
  /** Ticked to start with: everyone but those turned down before. */
  ticked: boolean;
}

/** What "Set a viewing" shows. */
export interface ViewingToSet {
  address: string;
  people: PersonToShow[];
  /** Those of them nobody has said yes or no to yet. */
  newcomers: PersonToShow[];
  /** Places nobody has booked or is keeping. */
  free: number;
  /** Viewings still to come. */
  coming: Array<{ id: string; startsAt: Date; endsAt: Date; booked: number }>;
}

export async function viewingToSet(
  member: Member,
  lettingId: string,
  now = new Date(),
): Promise<ViewingToSet | null> {
  if (!isId(lettingId)) return null;
  return withOrg(member.organisationId, async (tx) => {
    const home = await answeringHomeIn(tx, lettingId);
    if (!home) return null;
    const viewings = await viewingsIn(tx, lettingId);
    const show = (person: Asker): PersonToShow => ({
      id: person.id,
      name: person.name,
      told: toldLine(person.answers, irishToday(now)),
      ticked: person.status !== 'not_invited',
    });
    const people = toShow(viewings, now);
    return {
      address: home.home.address,
      people: people.map(show),
      newcomers: people.filter((person) => person.status === 'enquired').map(show),
      free: placesFree(viewings.people, viewings.times, now),
      coming: sessionsOf(viewings.times)
        .filter((session) => session.endsAt > now)
        .map(({ id, startsAt, endsAt, times }) => ({
          id,
          startsAt,
          endsAt,
          booked: times.reduce((total, time) => total + time.booked, 0),
        })),
    };
  });
}

/** The home, locked, once they may act on it and Gaff may write for it. */
async function homeToArrange(tx: Tx, member: Member, lettingId: string): Promise<AnsweringHome> {
  if (!isId(lettingId)) throw notFound();
  await lockHomeIn(tx, lettingId);
  const home = await answeringHomeIn(tx, lettingId);
  if (!home) throw notFound();
  await assertMayActOn(tx, member, lettingId, 'any');
  if (home.answering !== 'on' || !home.mayWrite) {
    throw new UserFacingError('Switch Gaff on for this home first.');
  }
  return home;
}

async function addTimesIn(
  tx: Tx,
  member: Member,
  lettingId: string,
  times: ViewingTimes,
  now: Date,
): Promise<void> {
  const slots = bookableTimes(times);
  const [session] = await tx
    .insert(viewingSessions)
    .values({
      organisationId: member.organisationId,
      lettingId,
      kind: 'slots',
      startsAt: times.startsAt,
      endsAt: slots.at(-1)!.endsAt,
      slotMinutes: times.slotMinutes,
      capacity: times.atATime,
      createdBy: member.userId,
      createdAt: now,
    })
    .returning({ id: viewingSessions.id });
  await tx.insert(viewingSlots).values(
    slots.map((slot) => ({
      organisationId: member.organisationId,
      lettingId,
      sessionId: session!.id,
      ...slot,
      capacity: times.atATime,
    })),
  );
  // Anyone who let the last times go hears about these, in their turn.
  await tx
    .update(applications)
    .set({ status: 'waitlisted', viewingHeldUntil: null, viewingRemindAt: null })
    .where(
      inArray(
        applications.id,
        (await viewingsIn(tx, lettingId)).people
          .filter(
            (person) =>
              person.status === 'invited' && !(person.heldUntil && person.heldUntil > now),
          )
          .map((person) => person.id),
      ),
    );
  await recordEvent(tx, {
    organisationId: member.organisationId,
    lettingId,
    actor: { type: 'person', userId: member.userId },
    type: 'viewings.session_added',
    subject: { type: 'viewing_session', id: session!.id },
    data: {
      sessionId: session!.id,
      kind: 'slots',
      slots: slots.length,
      places: placesIn(times),
    },
  });
}

/**
 * "Invite 12 people": the times, if there are new ones, and a person's decision about who may
 * view (rule 1). Everyone ticked is on the list, and places go to them in the order they asked:
 * those there's a place for are invited now, and the rest hear they're on the list. Anyone shown
 * and not ticked is told. Someone who asked while the screen was open isn't touched.
 */
export async function inviteToView(
  member: Member,
  lettingId: string,
  input: { shown: readonly string[]; mayView: readonly string[]; times: ViewingTimes | null },
  now = new Date(),
): Promise<void> {
  await withOrg(member.organisationId, async (tx) => {
    const home = await homeToArrange(tx, member, lettingId);
    const before = await viewingsIn(tx, lettingId);
    const shown = toShow(before, now).filter((person) => input.shown.includes(person.id));
    const mayView = shown.filter((person) => input.mayView.includes(person.id));
    const notInvited = shown.filter((person) => !input.mayView.includes(person.id));
    if (input.times && shown.length === 0) {
      // Another viewing with nobody new to decide about: it's for whoever is waiting, or asks next.
      await addTimesIn(tx, member, lettingId, input.times, now);
      await movePlacesIn(tx, lettingId, now);
      return;
    }
    if (mayView.length === 0) throw new UserFacingError('Tick at least one person.');
    if (input.times) await addTimesIn(tx, member, lettingId, input.times, now);
    const ids = (people: readonly Asker[]) => people.map((person) => person.id);
    const decision = requireDecision(
      await recordDecision(tx, {
        member,
        kind: 'invite_to_view',
        lettingId,
        homes: 'any',
        basis: {
          shown: ids(shown),
          mayView: ids(mayView),
          notInvited: ids(notInvited),
          places: input.times ? placesIn(input.times) : 0,
        },
      }),
      'invite_to_view',
      lettingId,
    );
    await tx
      .update(applications)
      .set({ status: 'waitlisted', viewingHeldUntil: null, viewingRemindAt: null })
      .where(inArray(applications.id, ids(mayView)));
    if (notInvited.length > 0) {
      await tx
        .update(applications)
        .set({ status: 'not_invited', viewingHeldUntil: null, viewingRemindAt: null })
        .where(inArray(applications.id, ids(notInvited)));
    }
    await recordEvent(tx, {
      organisationId: member.organisationId,
      lettingId,
      actor: { type: 'person', userId: member.userId },
      type: 'viewings.decided',
      subject: { type: 'decision', id: decision.id },
      data: {
        decisionId: decision.id,
        mayView: mayView.length,
        notInvited: notInvited.length,
      },
    });
    await movePlacesIn(tx, lettingId, now);
    // Everyone hears back: those with a place from the line above, and the rest here.
    const after = (await viewingsIn(tx, lettingId)).people;
    const isNew = (person: Asker) => ['enquired', 'not_invited'].includes(person.status);
    for (const person of mayView.filter(isNew)) {
      if (after.find((each) => each.id === person.id)?.status !== 'waitlisted') continue;
      await sendViewingLetterIn(tx, {
        home,
        applicationId: person.id,
        kind: 'waitlisted',
        write: waitingLetter,
      });
    }
    for (const person of notInvited.filter((each) => each.status !== 'not_invited')) {
      await sendViewingLetterIn(tx, {
        home,
        applicationId: person.id,
        kind: 'not_invited',
        write: notInvitedLetter,
      });
    }
  });
}

/**
 * Moves a viewing to another time, or calls it off. Everyone who had a time, or was picking one,
 * is told once: with the new times to pick from, or that there'll be another.
 */
export async function changeViewing(
  member: Member,
  lettingId: string,
  sessionId: string,
  to: ViewingTimes | null,
  now = new Date(),
): Promise<void> {
  if (!isId(sessionId)) throw notFound();
  await withOrg(member.organisationId, async (tx) => {
    const home = await homeToArrange(tx, member, lettingId);
    const before = await viewingsIn(tx, lettingId);
    const session = sessionsOf(before.times).find((each) => each.id === sessionId);
    // Changed by somebody else a moment ago, or already begun: it stands.
    if (!session || session.startsAt <= now) return;
    const booked = before.booked.filter(
      (place) => place.sessionId === sessionId && place.status === 'booked',
    );
    const others = before.times.filter((time) => time.sessionId !== sessionId);
    const picking = before.people.filter(
      (person) => person.status === 'invited' && !others.some((time) => canStillBook(time, now)),
    );
    for (const place of booked) {
      await tx
        .update(bookings)
        .set({ status: 'cancelled', cancelledAt: now })
        .where(eq(bookings.id, place.id));
      await cancelBookingMessages(tx, place.id);
    }
    await tx
      .update(viewingSessions)
      .set({ cancelledAt: now })
      .where(and(eq(viewingSessions.id, sessionId), isNull(viewingSessions.cancelledAt)));
    const affected = [
      ...booked.map((place) => place.applicationId),
      ...picking.map((person) => person.id),
    ];
    if (affected.length > 0) {
      await tx
        .update(applications)
        .set({ status: 'waitlisted', viewingHeldUntil: null, viewingRemindAt: null })
        .where(inArray(applications.id, affected));
    }
    await recordEvent(tx, {
      organisationId: member.organisationId,
      lettingId,
      actor: { type: 'person', userId: member.userId },
      type: 'viewings.session_removed',
      subject: { type: 'viewing_session', id: sessionId },
      data: { sessionId, told: affected.length },
    });
    if (to) await addTimesIn(tx, member, lettingId, to, now);
    await movePlacesIn(
      tx,
      lettingId,
      now,
      new Map(affected.map((id) => [id, session.startsAt] as const)),
    );
    const after = (await viewingsIn(tx, lettingId)).people;
    for (const id of affected) {
      if (after.find((each) => each.id === id)?.status !== 'waitlisted') continue;
      await sendViewingLetterIn(tx, {
        home,
        applicationId: id,
        kind: 'viewing_off',
        write: (letter) => calledOffLetter(letter, session.startsAt, now),
      });
    }
  });
}

/** Who came, said by a person once the viewing is over (rule 1: it decides who may apply). */
export async function markWhoCame(
  member: Member,
  lettingId: string,
  sessionId: string,
  came: readonly string[],
  now = new Date(),
): Promise<void> {
  if (!isId(lettingId) || !isId(sessionId)) throw notFound();
  await withOrg(member.organisationId, async (tx) => {
    await lockHomeIn(tx, lettingId);
    const [home] = await tx
      .select({ origin: lettings.origin, answering: lettings.answering })
      .from(lettings)
      .where(eq(lettings.id, lettingId));
    if (!home || !runsOnCards(home)) throw notFound();
    await assertMayActOn(tx, member, lettingId, 'any');
    const places = (await viewingsIn(tx, lettingId)).booked.filter(
      (place) => place.sessionId === sessionId && !place.marked && place.startsAt <= now,
    );
    if (places.length === 0) return;
    const answering = await answeringHomeIn(tx, lettingId);
    const isCame = (place: (typeof places)[number]) => came.includes(place.applicationId);
    const decision = await recordDecision(tx, {
      member,
      kind: 'mark_attendance',
      lettingId,
      homes: 'any',
      basis: {
        sessionId,
        came: places.filter(isCame).map((place) => place.applicationId),
        missed: places.filter((place) => !isCame(place)).map((place) => place.applicationId),
      },
    });
    for (const place of places) {
      const status = isCame(place) ? ('attended' as const) : ('no_show' as const);
      await tx
        .update(bookings)
        .set({ status, attendanceMarkedBy: member.userId, attendanceMarkedAt: now })
        .where(eq(bookings.id, place.id));
      const [marked] = await tx
        .update(applications)
        .set({ status, viewingRemindAt: null })
        .where(
          and(
            eq(applications.id, place.applicationId),
            inArray(applications.status, ['booked', 'attended', 'no_show']),
          ),
        )
        .returning({ id: applications.id });
      // They've seen it, and can apply: this email asks them, in the same press.
      if (marked && status === 'attended' && answering?.answering === 'on' && answering.mayWrite) {
        await sendApplyingLetterIn(tx, {
          home: answering,
          applicationId: marked.id,
          kind: 'apply_invitation',
          to: 'applicant',
          write: applyLetter,
        });
      }
      await recordEvent(tx, {
        organisationId: member.organisationId,
        lettingId,
        actor: { type: 'person', userId: member.userId },
        type: 'viewing.attendance_marked',
        subject: { type: 'booking', id: place.id },
        data: {
          decisionId: decision.id,
          bookingId: place.id,
          slotId: place.slotId,
          attended: status === 'attended',
        },
      });
    }
  });
}
