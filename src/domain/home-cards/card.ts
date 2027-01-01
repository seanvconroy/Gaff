import type { Answering } from '@/domain/lettings/home';

/** What a home's card is worked out from. */
export interface HomeFacts {
  answering: Answering;
  /** The first names of everyone who has asked about it, the newest first. */
  asked: readonly string[];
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
  line: string;
  /** The one button, and the quiet link under it. */
  primary: 'switch_on' | null;
  quiet: 'switch_off' | 'not_now' | null;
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

export function cardFor(home: HomeFacts): HomeCard {
  if (home.answering === 'waiting') {
    return {
      needsYou: true,
      pill: 'New enquiry',
      title: whoAsked(home.asked),
      line: 'Let Gaff answer?',
      primary: 'switch_on',
      quiet: 'not_now',
    };
  }
  if (home.answering === 'on') {
    return {
      needsYou: false,
      pill: 'Switched on',
      title: 'Gaff is on for this home',
      line: soFar(home.asked),
      primary: null,
      quiet: 'switch_off',
    };
  }
  return {
    needsYou: false,
    pill: 'Switched off',
    title: 'You’re answering this one',
    line: soFar(home.asked),
    primary: 'switch_on',
    quiet: null,
  };
}
