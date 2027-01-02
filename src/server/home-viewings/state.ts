import { and, asc, eq, isNotNull, isNull } from 'drizzle-orm';
import type { Tx } from '@/db/client';
import { applications, bookings, lettings, viewingSessions, viewingSlots } from '@/db/schema';
import { joinedIn } from '@/server/applying/state';
import { canStillBook, type Viewer, type ViewingTime } from '@/domain/viewings/places';

/** Everyone who has asked to view a home, in the order they asked. */
export interface Asker extends Viewer {
  name: string;
  phone: string | null;
  answers: (typeof applications.$inferSelect)['answers'];
}

export interface BookedPlace {
  id: string;
  applicationId: string;
  slotId: string;
  sessionId: string;
  startsAt: Date;
  endsAt: Date;
  status: 'booked' | 'attended' | 'no_show';
  /** Someone letting the home said so, rather than the renter. */
  marked: boolean;
}

export interface BookableTime extends ViewingTime {
  sessionId: string;
  endsAt: Date;
}

export interface Viewings {
  people: Asker[];
  times: BookableTime[];
  booked: BookedPlace[];
}

/**
 * One change at a time for a home's viewings: whoever holds its row goes first. Two people
 * pressing the same last time are answered one after the other.
 */
export async function lockHomeIn(tx: Tx, lettingId: string): Promise<void> {
  await tx
    .select({ id: lettings.id })
    .from(lettings)
    .where(eq(lettings.id, lettingId))
    .for('update');
}

export async function viewingsIn(tx: Tx, lettingId: string): Promise<Viewings> {
  const people = await tx
    .select({
      id: applications.id,
      status: applications.status,
      askedAt: applications.askedToViewAt,
      heldUntil: applications.viewingHeldUntil,
      remindAt: applications.viewingRemindAt,
      cantMakeAt: applications.cantMakeViewingsAt,
      name: applications.fullName,
      phone: applications.phone,
      answers: applications.answers,
    })
    .from(applications)
    .where(
      and(
        eq(applications.lettingId, lettingId),
        isNotNull(applications.askedToViewAt),
        isNull(applications.personalDataDeletedAt),
      ),
    )
    .orderBy(asc(applications.askedToViewAt), asc(applications.createdAt));
  const joined = await joinedIn(tx, lettingId);
  const slots = await tx
    .select({
      id: viewingSlots.id,
      sessionId: viewingSlots.sessionId,
      startsAt: viewingSlots.startsAt,
      endsAt: viewingSlots.endsAt,
      capacity: viewingSlots.capacity,
      setAt: viewingSessions.createdAt,
    })
    .from(viewingSlots)
    .innerJoin(viewingSessions, eq(viewingSessions.id, viewingSlots.sessionId))
    .where(and(eq(viewingSlots.lettingId, lettingId), isNull(viewingSessions.cancelledAt)))
    .orderBy(asc(viewingSlots.startsAt));
  const places = await tx
    .select({
      id: bookings.id,
      applicationId: bookings.applicationId,
      slotId: bookings.slotId,
      status: bookings.status,
      markedBy: bookings.attendanceMarkedBy,
    })
    .from(bookings)
    .where(eq(bookings.lettingId, lettingId))
    .orderBy(asc(bookings.bookedAt));
  const booked = places.flatMap(({ markedBy, ...place }) => {
    const slot = slots.find((each) => each.id === place.slotId);
    if (!slot || place.status === 'cancelled') return [];
    const { sessionId, startsAt, endsAt } = slot;
    const { status } = place;
    return [{ ...place, status, sessionId, startsAt, endsAt, marked: markedBy !== null }];
  });
  return {
    // Someone in another person's application has seen it, or is happy not to.
    people: people.map((person) => ({
      ...person,
      askedAt: person.askedAt!,
      status: joined.has(person.id) ? 'applied' : person.status,
    })),
    times: slots.map((slot) => ({
      ...slot,
      booked: booked.filter((place) => place.slotId === slot.id && place.status === 'booked')
        .length,
    })),
    booked,
  };
}

/** Each day's times together, the soonest first: "Saturday 13 February, 10am to 12pm". */
export function sessionsOf(times: readonly BookableTime[]) {
  const sessions: Array<{ id: string; startsAt: Date; endsAt: Date; times: BookableTime[] }> = [];
  for (const time of times) {
    const session = sessions.find((each) => each.id === time.sessionId);
    if (session) {
      session.times.push(time);
      if (time.endsAt > session.endsAt) session.endsAt = time.endsAt;
    } else {
      sessions.push({
        id: time.sessionId,
        startsAt: time.startsAt,
        endsAt: time.endsAt,
        times: [time],
      });
    }
  }
  return sessions;
}

/** The days a renter could still come. */
export const openDays = (times: readonly BookableTime[], now: Date) =>
  sessionsOf(times).filter((session) => session.times.some((time) => canStillBook(time, now)));
