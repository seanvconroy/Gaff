import { and, eq } from 'drizzle-orm';
import { bookedLetter, viewingReminderLetter } from '@/copy/templates/viewing-letters';
import { type Tx, withOrg } from '@/db/client';
import { applications, bookings } from '@/db/schema';
import { reminderTimes } from '@/domain/viewings/booking';
import { askIfTheyCameAt, viewingStanding, type ViewingStanding } from '@/domain/viewings/places';
import { resolveAccessLink } from '@/server/access/links';
import { type AnsweringHome, answeringHomeIn } from '@/server/answering/home';
import { applicationIn } from '@/server/answering/letters';
import { cancelBookingMessages } from '@/server/messages/outbox';
import { recordEvent } from '@/server/record/events';
import { sendViewingLetterIn } from './letters';
import { movePlacesIn } from './places';
import { type BookedPlace, lockHomeIn, type Viewings, viewingsIn } from './state';

/** Where a renter stands with the home's viewings, for their own page. */
export interface RenterViewing {
  standing: ViewingStanding;
  booking: BookedPlace | null;
  /** The next viewing still to come: what they can't make, if none of its times suit. */
  next: Date | null;
}

export function renterViewingOf(
  viewings: Viewings,
  applicationId: string,
  now: Date,
): RenterViewing | null {
  const person = viewings.people.find((each) => each.id === applicationId);
  if (!person) return null;
  const booking =
    viewings.booked.findLast((place) => place.applicationId === applicationId) ?? null;
  return {
    standing: viewingStanding(person, viewings.people, viewings.times, booking, now),
    booking,
    next: viewings.times.find((time) => time.startsAt > now)?.startsAt ?? null,
  };
}

interface Standing extends RenterViewing {
  home: AnsweringHome;
  application: NonNullable<Awaited<ReturnType<typeof applicationIn>>>;
}

/** A renter doing something on their own page, one at a time for each home. */
async function onTheirPage(
  token: string,
  now: Date,
  act: (tx: Tx, here: Standing) => Promise<boolean>,
): Promise<boolean> {
  const link = await resolveAccessLink(token, 'renter');
  if (!link) return false;
  return withOrg(link.organisationId, async (tx) => {
    const found = await applicationIn(tx, link.subjectId);
    if (!found) return false;
    await lockHomeIn(tx, found.lettingId);
    const home = await answeringHomeIn(tx, found.lettingId);
    const application = await applicationIn(tx, link.subjectId);
    if (!home || !application) return false;
    const viewing = renterViewingOf(await viewingsIn(tx, found.lettingId), found.id, now);
    return viewing ? act(tx, { home, application, ...viewing }) : false;
  });
}

const letGo = async (tx: Tx, place: BookedPlace, now: Date) => {
  await tx
    .update(bookings)
    .set({ status: 'cancelled', cancelledAt: now })
    .where(and(eq(bookings.id, place.id), eq(bookings.status, 'booked')));
  await cancelBookingMessages(tx, place.id);
};

/**
 * Books a time, or moves to another. False where it has just gone: their page shows what's left.
 * Booking confirms by email and sets its reminders, in the same transaction.
 */
export async function bookTime(token: string, slotId: string, now = new Date()): Promise<boolean> {
  return onTheirPage(token, now, async (tx, { home, application, standing, booking }) => {
    const held = standing.at === 'booked' ? booking : null;
    if (held?.slotId === slotId) return true;
    if (standing.at !== 'pick' && standing.at !== 'booked') return false;
    const time = standing.times.find((each) => each.id === slotId);
    if (!time) return false;
    if (held) await letGo(tx, held, now);
    const { organisationId, lettingId, id: applicationId } = application;
    const [made] = await tx
      .insert(bookings)
      .values({ organisationId, lettingId, slotId, applicationId, bookedAt: now })
      .returning({ id: bookings.id });
    const bookingId = made!.id;
    const ends = (await viewingsIn(tx, lettingId)).booked.find((each) => each.id === bookingId)!;
    await tx
      .update(applications)
      .set({
        status: 'booked',
        viewingHeldUntil: null,
        viewingRemindAt: askIfTheyCameAt(ends.endsAt),
        cantMakeViewingsAt: null,
      })
      .where(eq(applications.id, applicationId));
    await sendViewingLetterIn(tx, {
      home,
      applicationId,
      kind: 'booking_confirmation',
      bookingId,
      write: (to) => bookedLetter(to, time.startsAt, held !== null, now),
    });
    for (const { sendAt } of reminderTimes(time.startsAt, now)) {
      await sendViewingLetterIn(tx, {
        home,
        applicationId,
        kind: 'reminder',
        bookingId,
        sendAt,
        write: (to) => viewingReminderLetter(to, time.startsAt, sendAt),
      });
    }
    await recordEvent(tx, {
      organisationId,
      lettingId,
      actor: { type: 'renter', applicationId },
      type: 'viewing.booked',
      subject: { type: 'booking', id: bookingId },
      data: { bookingId, slotId, rescheduled: held !== null },
    });
    await movePlacesIn(tx, lettingId, now);
    return true;
  });
}

/** "I can't make Saturday": their place goes to the next in line, and they hear of other times. */
export async function cantMakeIt(token: string, now = new Date()): Promise<boolean> {
  return onTheirPage(token, now, async (tx, { application, standing, booking }) => {
    if (!['pick', 'full', 'booked'].includes(standing.at)) return false;
    const { organisationId, lettingId, id: applicationId } = application;
    const actor = { type: 'renter' as const, applicationId };
    if (standing.at === 'booked' && booking) {
      await letGo(tx, booking, now);
      await recordEvent(tx, {
        organisationId,
        lettingId,
        actor,
        type: 'viewing.cancelled',
        subject: { type: 'booking', id: booking.id },
        data: { bookingId: booking.id, slotId: booking.slotId },
      });
    }
    await tx
      .update(applications)
      .set({
        status: 'waitlisted',
        cantMakeViewingsAt: now,
        viewingHeldUntil: null,
        viewingRemindAt: null,
      })
      .where(eq(applications.id, applicationId));
    await recordEvent(tx, {
      organisationId,
      lettingId,
      actor,
      type: 'viewing.cant_make',
      subject: { type: 'application', id: applicationId },
      data: { applicationId, canAfterAll: false },
    });
    await movePlacesIn(tx, lettingId, now);
    return true;
  });
}

/** "I can make it after all": back in line where they were, for whatever is still free. */
export async function canMakeItAfterAll(token: string, now = new Date()): Promise<boolean> {
  return onTheirPage(token, now, async (tx, { application, standing }) => {
    if (standing.at !== 'cant') return false;
    const { organisationId, lettingId, id: applicationId } = application;
    await tx
      .update(applications)
      .set({ cantMakeViewingsAt: null })
      .where(eq(applications.id, applicationId));
    await recordEvent(tx, {
      organisationId,
      lettingId,
      actor: { type: 'renter', applicationId },
      type: 'viewing.cant_make',
      subject: { type: 'application', id: applicationId },
      data: { applicationId, canAfterAll: true },
    });
    await movePlacesIn(tx, lettingId, now);
    return true;
  });
}

/** "Did you make it?", which only the renter answers where nobody has marked it. */
export async function sayIfTheyCame(
  token: string,
  came: boolean,
  now = new Date(),
): Promise<boolean> {
  return onTheirPage(token, now, async (tx, { application, standing, booking }) => {
    if (standing.at !== 'did_you_come' || !booking) return false;
    const { organisationId, lettingId, id: applicationId } = application;
    const status = came ? ('attended' as const) : ('no_show' as const);
    await tx.update(bookings).set({ status }).where(eq(bookings.id, booking.id));
    await tx
      .update(applications)
      .set({ status, viewingRemindAt: null })
      .where(eq(applications.id, applicationId));
    await recordEvent(tx, {
      organisationId,
      lettingId,
      actor: { type: 'renter', applicationId },
      type: 'viewing.said_came',
      subject: { type: 'booking', id: booking.id },
      data: { bookingId: booking.id, came },
    });
    return true;
  });
}

/** They missed it, and would like another time: in line, behind whoever hasn't had a turn. */
export async function askForAnotherTime(token: string, now = new Date()): Promise<boolean> {
  return onTheirPage(token, now, async (tx, { application, standing }) => {
    if (standing.at !== 'missed') return false;
    await tx
      .update(applications)
      .set({ status: 'waitlisted', viewingHeldUntil: now, viewingRemindAt: null })
      .where(eq(applications.id, application.id));
    await movePlacesIn(tx, application.lettingId, now);
    return true;
  });
}
