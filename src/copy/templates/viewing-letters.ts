import type { Letter } from '@/domain/messages/letter';
import { formatDate, formatDateTime, formatTimeRange } from '@/lib/format';
import { type DetailsFrom, frame, greeting, type LetterFrom, type LetterHome } from './letters';

/**
 * The new letting side's emails about a viewing. Fixed wording, which a solicitor reviews. Each
 * says what happened and what to do, and its button opens the renter's own page.
 */
export const VIEWING_LETTERS_VERSION = '1';

export interface ViewingLetterTo {
  renterName: string;
  from: LetterFrom;
  home: LetterHome;
  source: DetailsFrom;
  pageUrl: string;
}

export type Written = { subject: string; letter: Letter };

export function written(
  to: ViewingLetterTo,
  says: {
    subject: string;
    heading: string;
    lines: string[];
    button?: string;
    /** The page of their own the button opens, where it isn't the first: "/lease". */
    opens?: string;
    link?: { label: string; url: string } | null;
  },
): Written {
  return {
    subject: says.subject,
    letter: {
      ...frame(to.from, to.home, to.source),
      heading: says.heading,
      greeting: greeting(to.renterName),
      lines: says.lines,
      answers: [],
      ask: null,
      button: { label: says.button ?? 'Open your page', url: `${to.pageUrl}${says.opens ?? ''}` },
      link:
        says.link === undefined
          ? { label: 'Ask a question', url: `${to.pageUrl}?ask=1` }
          : says.link,
    },
  };
}

/** A day's viewings: "Saturday 13 February, between 10am and 12pm". */
export interface ViewingDay {
  startsAt: Date;
  endsAt: Date;
}

const sameDay = (a: Date, b: Date) => formatDate(a) === formatDate(b);

const and = (words: string[]) =>
  words.length < 2 ? words.join('') : `${words.slice(0, -1).join(', ')} and ${words.at(-1)}`;

const dayOf = (day: ViewingDay, now: Date) =>
  `${formatDate(day.startsAt, now)}, ${formatTimeRange(day.startsAt, day.endsAt)}`;

/** Offered a place: they pick a time. */
export function invitationLetter(
  to: ViewingLetterTo,
  days: readonly ViewingDay[],
  now: Date,
  /** The viewing they had, or were picking a time at, which has been moved. */
  moved: Date | null,
): Written {
  const names = and([...new Set(days.map((day) => formatDate(day.startsAt, now)))]);
  return written(to, {
    subject: moved
      ? `Your viewing has moved: ${to.home.address}`
      : `Come and see ${to.home.address}`,
    heading: moved ? 'Your viewing has moved' : 'Come and see it',
    lines: [
      moved
        ? `The viewing on ${formatDate(moved, now)} has had to move. ${to.from.person} can show you round on ${names} instead.`
        : `${to.from.person} can show you round on ${names}.`,
      ...(days.length === 1
        ? [`There are times from ${formatTimeRange(days[0]!.startsAt, days[0]!.endsAt)}. Pick one.`]
        : [days.map((day) => dayOf(day, now)).join('\n')]),
    ],
    button: 'Pick a time',
  });
}

/** One reminder, halfway through the time their place is kept. */
export function pickReminderLetter(
  to: ViewingLetterTo,
  othersWait: boolean,
  days: readonly ViewingDay[],
  now: Date,
): Written {
  const names = and([...new Set(days.map((day) => formatDate(day.startsAt, now)))]);
  return written(to, {
    subject: `Would you still like to see ${to.home.address}?`,
    heading: 'Would you still like to see it?',
    lines: [
      `${to.from.person} has times on ${names}.`,
      othersWait
        ? 'Others are waiting, so pick one soon to keep your place.'
        : 'Pick the one that suits you.',
    ],
    button: 'Pick a time',
  });
}

/** Said yes to, with nothing free just now. */
export const waitingLetter = (to: ViewingLetterTo): Written =>
  written(to, {
    subject: `You’re on the list for ${to.home.address}`,
    heading: 'You’re on the list',
    lines: [
      'The times so far went to people who asked before you. We’ll email you as soon as there’s one for you.',
    ],
  });

export const notInvitedLetter = (to: ViewingLetterTo): Written =>
  written(to, {
    subject: `About viewing ${to.home.address}`,
    heading: 'We can’t offer you a viewing',
    lines: [
      `Thank you for asking. ${to.from.person} is showing the home to others. If that changes, we’ll email you.`,
    ],
  });

/** The viewing is called off, and there's no other time yet. */
export const calledOffLetter = (to: ViewingLetterTo, was: Date, now: Date): Written =>
  written(to, {
    subject: `Your viewing is off: ${to.home.address}`,
    heading: 'Your viewing is off',
    lines: [
      `The viewing on ${formatDate(was, now)} can’t go ahead. We’ll email you as soon as there’s another time, and you’ll be among the first to hear.`,
    ],
  });

const calendar = (to: ViewingLetterTo) => ({
  label: 'Add to your calendar',
  url: `${to.pageUrl}/viewing.ics`,
});

export const bookedLetter = (
  to: ViewingLetterTo,
  startsAt: Date,
  changed: boolean,
  now: Date,
): Written =>
  written(to, {
    subject: `${changed ? 'Your new time' : 'You’re booked'}: ${formatDateTime(startsAt, now)}`,
    heading: formatDateTime(startsAt, now),
    lines: [`${to.from.person} will meet you at the home. We’ll remind you before then.`],
    button: 'Change or cancel',
    link: calendar(to),
  });

export function viewingReminderLetter(
  to: ViewingLetterTo,
  startsAt: Date,
  /** When it goes. */
  at: Date,
): Written {
  const when = sameDay(startsAt, at) ? 'today' : 'tomorrow';
  const time = formatDateTime(startsAt, at).split(', ').at(-1);
  return written(to, {
    subject: `Your viewing is ${when} at ${time}: ${to.home.address}`,
    heading: `Your viewing is ${when} at ${time}`,
    lines: [
      `${to.from.person} will meet you at the home. If you can’t make it, tell us and someone else can have your place.`,
    ],
    button: 'Change or cancel',
    link: calendar(to),
  });
}

/** The morning after, if nobody has said who came. */
export const didYouComeLetter = (to: ViewingLetterTo, startsAt: Date, now: Date): Written =>
  written(to, {
    subject: `Did you see ${to.home.address}?`,
    heading: 'Did you make it?',
    lines: [`You were booked in on ${formatDate(startsAt, now)}.`],
    button: 'Tell us',
  });
