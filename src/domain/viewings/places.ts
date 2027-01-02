import { irishInstant, irishToday } from '@/lib/format';
import { BOOKING_CUTOFF_MINUTES } from './booking';

/**
 * How places at a viewing move down the list. A person decides who may view, in one press, and
 * the order is the order they asked (rule 1). From then on a place is offered to the next in
 * line whenever one is free: nobody left waiting while a time stands empty.
 *
 * Someone invited keeps a place while they think about it: a day, or less when the viewing is
 * close. Halfway through they're reminded, once. After that their place is offered on if anyone
 * is waiting, and they can still book for as long as a time is free.
 */
export interface ViewingTime {
  id: string;
  startsAt: Date;
  capacity: number;
  booked: number;
  /** When these times were set: new to anyone who said before then that they couldn't come. */
  setAt: Date;
}

export interface Viewer {
  id: string;
  status: string;
  askedAt: Date;
  /** Invited, and keeping a place until then. */
  heldUntil: Date | null;
  /** When they're next nudged: to pick a time, or once booked, to say if they came. */
  remindAt: Date | null;
  /** They said none of the times set by then suit. */
  cantMakeAt: Date | null;
}

const HOUR = 3_600_000;
/** The longest someone thinks about it before they're reminded, and again before it moves on. */
const LONGEST_WAIT = 24 * HOUR;
/** This close to the viewing there's no time to take turns: the first to book gets it. */
const FIRST_COME = 4 * HOUR;

export function canStillBook(
  time: Pick<ViewingTime, 'startsAt' | 'capacity' | 'booked'>,
  now: Date,
) {
  return (
    time.booked < time.capacity &&
    time.startsAt.getTime() > now.getTime() + BOOKING_CUTOFF_MINUTES * 60_000
  );
}

/** The times one person can pick from. */
export function timesFor(
  person: Pick<Viewer, 'cantMakeAt'>,
  times: readonly ViewingTime[],
  now: Date,
): ViewingTime[] {
  return times
    .filter(
      (time) => canStillBook(time, now) && (!person.cantMakeAt || time.setAt > person.cantMakeAt),
    )
    .sort((a, b) => a.startsAt.getTime() - b.startsAt.getTime());
}

/** How long an invitation keeps a place, and when its reminder goes. Null once it's first come. */
export function keptFor(
  times: readonly ViewingTime[],
  now: Date,
): { remindAt: Date; heldUntil: Date } | null {
  const last = Math.max(...times.map((time) => time.startsAt.getTime()));
  const left = last - now.getTime();
  if (left <= FIRST_COME) return null;
  const wait = Math.min(LONGEST_WAIT, left / 3);
  return {
    remindAt: new Date(now.getTime() + wait),
    heldUntil: new Date(now.getTime() + 2 * wait),
  };
}

/** Ten the morning after a viewing: when they're asked if they came, if nobody has said. */
export function askIfTheyCameAt(endsAt: Date): Date {
  const next = new Date(endsAt.getTime() + 24 * HOUR);
  return irishInstant(irishToday(next), '10:00');
}

const isKeeping = (person: Viewer, now: Date) =>
  person.status === 'invited' && person.heldUntil !== null && person.heldUntil > now;

const freeIn = (times: readonly ViewingTime[]) =>
  times.reduce((total, time) => total + time.capacity - time.booked, 0);

/** Places nobody has booked, and nobody is keeping while they think about it. */
export function placesFree(
  people: readonly Viewer[],
  times: readonly ViewingTime[],
  now: Date,
): number {
  const free = freeIn(times.filter((time) => canStillBook(time, now)));
  return Math.max(0, free - people.filter((person) => isKeeping(person, now)).length);
}

/** Whether an invited person can still pick a time: theirs to take, or one nobody is keeping. */
function mayPick(
  person: Viewer,
  people: readonly Viewer[],
  times: readonly ViewingTime[],
  now: Date,
): boolean {
  if (timesFor(person, times, now).length === 0) return false;
  return isKeeping(person, now) || placesFree(people, times, now) > 0;
}

export interface Moves {
  /** Who is offered a place now, in order, and for how long it's theirs. */
  invite: Array<{ id: string; kept: { remindAt: Date; heldUntil: Date } | null }>;
  /** Who is reminded to pick a time. */
  remind: string[];
  /** Whose viewing is over, with nobody saying whether they came: they're asked. */
  ask: string[];
  /** When to look again, if nothing else happens first. */
  lookAgainAt: Date | null;
}

/** What happens next at a home's viewings, given who has a place and who is waiting. */
export function movePlaces(
  people: readonly Viewer[],
  times: readonly ViewingTime[],
  now: Date,
): Moves {
  const open = times.filter((time) => canStillBook(time, now));
  const keeping = people.filter((person) => isKeeping(person, now));
  const waiting = people
    .filter((person) => person.status === 'waitlisted' && timesFor(person, open, now).length > 0)
    .sort(
      (a, b) =>
        // Someone who missed theirs has had their turn: whoever hasn't comes first.
        Number(a.heldUntil !== null) - Number(b.heldUntil !== null) ||
        a.askedAt.getTime() - b.askedAt.getTime(),
    );
  let unspoken = placesFree(people, times, now);
  const invite: Moves['invite'] = [];
  for (const person of waiting) {
    if (unspoken === 0) break;
    const kept = keptFor(timesFor(person, open, now), now);
    invite.push({ id: person.id, kept });
    // First come, first served: everyone waiting hears while there's anything free at all.
    if (kept) unspoken -= 1;
  }
  const isDue = (person: Viewer) => person.remindAt !== null && person.remindAt <= now;
  const remind = keeping
    .filter((person) => isDue(person) && timesFor(person, open, now).length > 0)
    .map((person) => person.id);
  const ask = people
    .filter((person) => person.status === 'booked' && isDue(person))
    .map((person) => person.id);
  const moments = [
    ...keeping.flatMap((person) => [person.remindAt, person.heldUntil]),
    ...people.filter((person) => person.status === 'booked').map((person) => person.remindAt),
    ...invite.map(({ kept }) => kept?.remindAt),
  ]
    .map((at) => at?.getTime() ?? 0)
    .filter((at) => at > now.getTime());
  return {
    invite,
    remind,
    ask,
    lookAgainAt: moments.length > 0 ? new Date(Math.min(...moments)) : null,
  };
}

/** Where a renter stands with viewings, which is all their page says. */
export type ViewingStanding =
  | { at: 'asked' }
  | { at: 'waiting' }
  | { at: 'pick'; times: ViewingTime[] }
  /** Invited, and every place has gone since. One that frees up is theirs to take. */
  | { at: 'full' }
  /** None of the times suited. `again`: some are still free, if they can after all. */
  | { at: 'cant'; again: boolean }
  | { at: 'not_invited' }
  /** `times`: the others they could move to. */
  | { at: 'booked'; times: ViewingTime[] }
  /** Their viewing is over, and nobody has said whether they came. */
  | { at: 'did_you_come' }
  | { at: 'came' }
  | { at: 'missed' }
  /** They've applied, been offered it, or heard no: viewings have nothing more to say. */
  | { at: 'past' };

export function viewingStanding(
  person: Viewer,
  people: readonly Viewer[],
  times: readonly ViewingTime[],
  booking: { slotId: string; endsAt: Date } | null,
  now: Date,
): ViewingStanding {
  switch (person.status) {
    case 'booked':
      if (booking && booking.endsAt <= now) return { at: 'did_you_come' };
      return {
        at: 'booked',
        times: timesFor({ cantMakeAt: null }, times, now).filter(
          (time) => time.id !== booking?.slotId,
        ),
      };
    case 'attended':
      return { at: 'came' };
    case 'no_show':
      return { at: 'missed' };
    case 'not_invited':
      return { at: 'not_invited' };
    case 'invited':
      return mayPick(person, people, times, now)
        ? { at: 'pick', times: timesFor(person, times, now) }
        : { at: 'full' };
    case 'waitlisted':
      return person.cantMakeAt && timesFor(person, times, now).length === 0
        ? { at: 'cant', again: timesFor({ cantMakeAt: null }, times, now).length > 0 }
        : { at: 'waiting' };
    case 'enquired':
      return { at: 'asked' };
    default:
      return { at: 'past' };
  }
}
