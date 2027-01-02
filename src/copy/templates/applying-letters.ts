import type { Letter } from '@/domain/messages/letter';
import { formatDateTime } from '@/lib/format';
import { type LetterFrom, type LetterHome, frame, greeting } from './letters';
import { type ViewingLetterTo, type Written, written } from './viewing-letters';

/**
 * The new letting side's emails about applying, from "Would you like to live here?" to who was
 * chosen. Fixed wording, which a solicitor reviews. Every adult in a household gets each one.
 */
export const APPLYING_LETTERS_VERSION = '2';

/** They came to see it, and can apply. */
export const applyLetter = (to: ViewingLetterTo): Written =>
  written(to, {
    subject: `Would you like to live at ${to.home.address}?`,
    heading: 'Would you like to live here?',
    lines: ['Thanks for coming to see it. Applying takes a minute, and needs no documents.'],
    button: 'Apply',
  });

/** Who reads the applications: an owner, or the landlord an agent brings them to. */
const reads = (from: LetterFrom) =>
  from.owner ? `${from.person} reads every one.` : `${from.person} brings it to the landlord.`;

export const appliedLetter = (to: ViewingLetterTo, others: string | null): Written =>
  written(to, {
    subject: `You’ve applied for ${to.home.address}`,
    heading: 'You’ve applied',
    lines: [
      `${others ? `We have your application with ${others}. ` : ''}${reads(to.from)} You’ll hear either way.`,
    ],
  });

/**
 * To each adult somebody said is moving in with them. Someone who had asked about the home
 * themselves is asked if it's so first.
 */
export const addedLetter = (to: ViewingLetterTo, by: string, isAsked: boolean): Written =>
  written(to, {
    subject: `${by} has applied for ${to.home.address} with you`,
    heading: isAsked ? `Are you moving in with ${by}?` : `${by} has applied with you`,
    button: isAsked ? 'Answer' : undefined,
    lines: isAsked
      ? [`${by} has applied with you. Your own enquiry stands until you say yes.`]
      : [
          `${by} gave us your name and email as someone moving in with them. ${reads(to.from)} You’ll hear either way.`,
          'If you’re not moving in, tell us on your page.',
        ],
  });

/** Someone they added says they're not moving in. */
export const memberLeftLetter = (to: ViewingLetterTo, who: string): Written =>
  written(to, {
    subject: `${who} isn’t moving in: ${to.home.address}`,
    heading: `${who} isn’t moving in with you`,
    lines: [`${who} told us, so we’ve taken them off your application. The rest of it stands.`],
  });

/** To the rest of a household whose application has been taken back. */
export const applicationEndedLetter = (to: ViewingLetterTo, by: string): Written =>
  written(to, {
    subject: `${by} has withdrawn your application: ${to.home.address}`,
    heading: `${by} has withdrawn your application`,
    lines: ['You’re no longer applying for this home together.'],
  });

export const offerLetter = (to: ViewingLetterTo): Written =>
  written(to, {
    subject: `You’ve been chosen for ${to.home.address}`,
    heading: 'It’s yours, if you’d like it',
    lines: ['Three quick checks, then the lease.'],
    button: 'Start',
  });

/** The home is offered to another household. */
export const notChosenLetter = (
  to: ViewingLetterTo,
  hadApplied: boolean,
  viewingOff: Date | null,
): Written =>
  written(to, {
    subject: `About ${to.home.address}`,
    heading: 'This one went to someone else',
    lines: [
      hadApplied
        ? 'Thank you for applying. The home has been offered to another household.'
        : 'Thank you for asking to see it. The home has been offered to another household.',
      ...(viewingOff ? [`Your viewing on ${formatDateTime(viewingOff)} is off.`] : []),
      'That can still change. Stay on the list and you’ll hear if it does.',
    ],
    button: 'Stay on the list',
    link: null,
  });

/** Nobody who had applied was chosen. */
export const noneChosenLetter = (to: ViewingLetterTo): Written =>
  written(to, {
    subject: `About ${to.home.address}`,
    heading: 'We can’t offer you this one',
    lines: ['Thank you for applying. The home is being shown to more people.'],
  });

/** They had been chosen, and the offer has been taken back. */
export const offerEndedLetter = (to: ViewingLetterTo, hasPaid = false): Written =>
  written(to, {
    subject: `About ${to.home.address}`,
    heading: 'The home is no longer being offered to you',
    lines: [
      ...(hasPaid ? ['Everything you’ve paid will be sent back to you.'] : []),
      `If you’d still like it, get in touch with ${to.from.person}.`,
    ],
  });

/** The home is free again, to everyone who stayed on its list. */
export const availableAgainLetter = (
  to: ViewingLetterTo,
  is: 'applied' | 'attended' | 'enquired',
): Written =>
  written(to, {
    subject: `It’s available again: ${to.home.address}`,
    heading: 'It’s available again',
    lines: [
      {
        applied:
          'Your application is back in, so there’s nothing to do. If you’ve found somewhere else, tell us.',
        attended: 'You’ve seen it, so you can apply.',
        enquired: `${to.from.person} will send you times to see it.`,
      }[is],
    ],
    button: is === 'attended' ? 'Apply' : 'Open your page',
  });

export const ALREADY_OFFERED_TEMPLATE = 'already_offered@1';

/** To someone whose first enquiry came while the home was offered to somebody. */
export const alreadyOfferedLetter = (to: ViewingLetterTo): Written =>
  written(to, {
    subject: `It’s just been offered to someone: ${to.home.address}`,
    heading: 'It’s just been offered to someone',
    lines: [
      `I’m Gaff, an AI assistant answering for ${to.from.owner ? `${to.from.person}, the owner` : to.from.person}.`,
      'That can still change. Stay on the list and you’ll hear if it does.',
    ],
    button: 'Stay on the list',
    link: null,
  });

const applications = (n: number) => (n === 1 ? '1 application' : `${n} applications`);

/** To whoever owns the home: who applied is on their page, never in the email. */
export function landlordLetter(input: {
  landlordName: string;
  from: LetterFrom;
  home: LetterHome;
  applied: number;
  /** Sent the first time, when more have applied since, or when an offer came to nothing. */
  why: 'first' | 'more' | 'again';
  pageUrl: string;
}): { subject: string; letter: Letter } {
  const { from, home, applied } = input;
  const line = {
    first: `${applied === 1 ? '1 household has' : `${applied} households have`} applied. See them and choose, on one page.`,
    more: `You have ${applications(applied)} to choose from now.`,
    again: `The offer didn’t go ahead. ${applied === 1 ? '1 household is' : `${applied} households are`} still on the list.`,
  }[input.why];
  return {
    subject: `${applications(applied)} for ${home.address}`,
    letter: {
      ...frame(from, home, 'gaff'),
      heading: 'Who would you like?',
      greeting: greeting(input.landlordName),
      lines: [line],
      answers: [],
      ask: null,
      button: { label: 'See them', url: input.pageUrl },
      link: null,
      small: [
        from.licence ? `PSRA ${from.licence}` : null,
        from.phone,
        'Reply to this email to reach a person',
      ]
        .filter(Boolean)
        .join('. ')
        .concat('.'),
    },
  };
}
