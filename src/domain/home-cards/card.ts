import { formatDate, formatTime, formatTimeRange } from '@/lib/format';
import type { Answering } from '@/domain/lettings/home';
import { isAboutTheHome, isYesOrNo } from '@/domain/questions/topics';

/** Something a renter asked, or a renter our email didn't reach: it waits for a person. */
export interface WaitingQuestion {
  id: string;
  /** The renter's first name, and how to ring them. */
  who: string;
  phone: string | null;
  question: string;
  waits: 'no_facts' | 'asked_for_person' | 'adjustment' | 'message' | 'undelivered';
}

/** An Irish mobile as it's said aloud: "087 123 4567". Anything else as it was given. */
const spaced = (phone: string) => phone.replace(/^(?:\+353|0)(8\d)(\d{3})(\d{4})$/, '0$1 $2 $3');

/** What a home's card is worked out from. */
export interface HomeFacts {
  answering: Answering;
  /** The agency is still being confirmed by Gaff's team, so nothing goes out yet. */
  confirming?: boolean;
  /** The first names of everyone who has asked about it, the newest first. */
  asked: readonly string[];
  /** The one that has waited longest. */
  question?: WaitingQuestion | null;
  /** The last to be answered, and how many seconds after they asked. */
  answered?: { who: string; seconds: number } | null;
  viewings?: ViewingFacts | null;
}

/** One day's viewings: each time, and who has it. */
export interface ViewingFacts {
  /** Asked to view, and nobody has said yet whether they may. */
  toDecide: number;
  /** Invited, and still picking a time. */
  picking: number;
  /** Said yes to, with no time they can pick: none are left, or none suit. */
  withoutTime: number;
  /** The viewings still to come or going on now, the soonest first. */
  coming: Array<{
    startsAt: Date;
    endsAt: Date;
    times: Array<{ startsAt: Date; capacity: number; who: string[] }>;
  }>;
  /** One that's over, with nobody saying who came. */
  toMark: { id: string; startsAt: Date; people: Array<{ id: string; who: string }> } | null;
  /** How many have seen it. */
  came: number;
}

/** A day on a card: "10:20am", and who has it. */
export interface CardDay {
  /** Where there's more than one: "Sunday 14 February, 10am to 12pm". */
  heading: string | null;
  times: Array<{ time: string; who: string | null }>;
}

/**
 * One card for each home, showing the one thing that needs a person, in the agreed design's
 * words. Each step of a letting adds its own state here; the screen draws whatever comes back.
 */
export interface HomeCard {
  /** Something is waiting for a person: these come first. */
  needsYou: boolean;
  pill: string;
  title: string;
  line: string | null;
  /** The one button, and the quiet link under it. */
  primary: 'switch_on' | 'set_viewing' | 'see_who' | 'add_time' | null;
  quiet: 'switch_off' | 'not_now' | 'change_viewing' | null;
  /** The viewings coming up. */
  days: CardDay[];
  /** "Who came?": everyone who was booked, ticked to start with. */
  whoCame: { sessionId: string; people: Array<{ id: string; who: string }> } | null;
  /** What to answer, and how: with a tap, in their own words, or by ringing. */
  reply: {
    questionId: string;
    how: 'yes_or_no' | 'write' | 'write_or_leave' | 'ring';
    /** Their number, where they'd rather talk or our email didn't reach them. */
    ring: string | null;
  } | null;
}

/** "Priya just asked about this home", "Priya and 3 others asked about this home". */
function whoAsked(asked: readonly string[]): string {
  const [newest] = asked;
  const others = asked.length - 1;
  if (!newest) return 'Someone asked about this home';
  if (others === 0) return `${newest} just asked about this home`;
  return `${newest} and ${others === 1 ? '1 other' : `${others} others`} asked about this home`;
}

const soFar = (asked: readonly string[]) =>
  asked.length === 1
    ? '1 person has asked about it.'
    : `${asked.length} people have asked about it.`;

const ANSWERING = 'Answering';
/** The longest question that is read at a glance as a heading. */
const SHORT = 90;

/** "40 seconds", "3 minutes". Null once it's no longer worth saying. */
export function quickly(seconds: number): string | null {
  if (seconds < 0 || seconds > 30 * 60) return null;
  if (seconds < 100) return seconds <= 1 ? 'a second' : `${Math.round(seconds)} seconds`;
  return `${Math.round(seconds / 60)} minutes`;
}

function questionCard({ id, who, phone, question, waits }: WaitingQuestion) {
  switch (waits) {
    case 'no_facts': {
      const short = question.length <= SHORT;
      return {
        title: short ? question : `${who} has a question`,
        line: [
          short ? `${who} asked.` : `“${question}”`,
          isAboutTheHome(question) ? 'Answer once, and Gaff tells anyone else who asks.' : null,
        ]
          .filter(Boolean)
          .join(' '),
        reply: {
          questionId: id,
          how: isYesOrNo(question) ? ('yes_or_no' as const) : ('write' as const),
          ring: null,
        },
      };
    }
    case 'asked_for_person':
    case 'adjustment':
    case 'message': {
      const talk = waits === 'asked_for_person';
      return {
        title: talk ? `${who} would like to talk to you` : `${who} wrote to you`,
        line: `“${question}”`,
        reply: {
          questionId: id,
          how: 'write_or_leave' as const,
          ring: talk && phone ? spaced(phone) : null,
        },
      };
    }
    case 'undelivered':
      return {
        title: `Our email didn’t reach ${who}`,
        line: phone ? null : 'They didn’t leave a phone number.',
        reply: { questionId: id, how: 'ring' as const, ring: phone ? spaced(phone) : null },
      };
  }
}

const people = (n: number) => (n === 1 ? '1 person' : `${n} people`);

/** What a home's viewings need, or show. Null while nobody has asked for one. */
function viewingCard(
  facts: ViewingFacts,
  now: Date,
): (Partial<HomeCard> & { title: string }) | null {
  const { toDecide, picking, withoutTime, coming, toMark, came } = facts;
  if (toMark) {
    return {
      needsYou: true,
      title: `Who came on ${formatDate(toMark.startsAt, now)}?`,
      whoCame: { sessionId: toMark.id, people: toMark.people },
    };
  }
  const days = coming.map((day) => ({
    heading:
      coming.length > 1
        ? `${formatDate(day.startsAt, now)}, ${formatTimeRange(day.startsAt, day.endsAt)}`
        : null,
    times: day.times.map(({ startsAt, who }) => ({
      time: formatTime(startsAt),
      who: who.length > 0 ? who.join(', ') : null,
    })),
  }));
  if (toDecide > 0) {
    return {
      needsYou: true,
      title:
        days.length > 0
          ? `${toDecide === 1 ? '1 more person' : `${toDecide} more people`} would like to see it`
          : `${people(toDecide)} would like to see it`,
      primary: days.length > 0 ? 'see_who' : 'set_viewing',
      quiet: days.length > 0 ? 'change_viewing' : 'switch_off',
      days,
    };
  }
  const [first] = coming;
  if (first) {
    const booked = coming.flatMap((day) => day.times).reduce((n, time) => n + time.who.length, 0);
    const line = [
      booked > 0 ? `${booked} booked` : null,
      picking > 0 ? `${picking} picking a time` : null,
      withoutTime > 0 ? `${withoutTime} waiting for another` : null,
    ].filter((part) => part !== null);
    return {
      title: coming.length > 1 ? `${coming.length} viewings` : formatDate(first.startsAt, now),
      line: line.length > 0 ? `${line.join(', ')}.` : null,
      primary: withoutTime > 0 ? 'add_time' : null,
      quiet: 'change_viewing',
      days,
    };
  }
  if (withoutTime > 0) {
    return {
      needsYou: true,
      title: `${people(withoutTime)} ${withoutTime === 1 ? 'is' : 'are'} waiting for a time`,
      primary: 'set_viewing',
      quiet: 'switch_off',
    };
  }
  return came > 0 ? { title: `${people(came)} came to see it`, quiet: 'switch_off' } : null;
}

export function cardFor(home: HomeFacts, now = new Date()): HomeCard {
  const nothing = {
    needsYou: false,
    line: null,
    primary: null,
    quiet: null,
    reply: null,
    days: [],
    whoCame: null,
  };
  if (home.answering === 'waiting') {
    return {
      ...nothing,
      needsYou: true,
      pill: 'New enquiry',
      title: whoAsked(home.asked),
      line: 'Let Gaff answer?',
      primary: 'switch_on',
      quiet: 'not_now',
    };
  }
  if (home.question) {
    return {
      ...nothing,
      pill: home.answering === 'on' ? ANSWERING : 'Switched off',
      ...questionCard(home.question),
      needsYou: true,
    };
  }
  if (home.answering === 'off') {
    return {
      ...nothing,
      pill: 'Switched off',
      title: 'You’re answering this one',
      line: soFar(home.asked),
      primary: 'switch_on',
    };
  }
  if (home.confirming) {
    return {
      ...nothing,
      pill: 'Switched on',
      title: 'We’re confirming your agency',
      line:
        home.asked.length === 1
          ? `${home.asked[0]} is answered as soon as that’s done.`
          : 'Everyone who asked is answered as soon as that’s done.',
      quiet: 'switch_off',
    };
  }
  const on = { ...nothing, pill: ANSWERING, quiet: 'switch_off' as const };
  const viewing = home.viewings ? viewingCard(home.viewings, now) : null;
  if (viewing) return { ...on, quiet: null, ...viewing };
  const time = home.answered ? quickly(home.answered.seconds) : null;
  return {
    ...on,
    title: home.answered
      ? time
        ? `${home.answered.who} was answered in ${time}`
        : `${home.answered.who} has been answered`
      : 'Gaff is answering for this home',
    line: 'You don’t need to do anything.',
  };
}
