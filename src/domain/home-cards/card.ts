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
  /** How many have asked to view it. */
  toView?: number;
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
  primary: 'switch_on' | null;
  quiet: 'switch_off' | 'not_now' | null;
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

export function cardFor(home: HomeFacts): HomeCard {
  const nothing = { needsYou: false, line: null, primary: null, quiet: null, reply: null };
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
  if (home.toView) {
    return {
      ...on,
      title:
        home.toView === 1
          ? '1 person would like to see it'
          : `${home.toView} people would like to see it`,
    };
  }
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
