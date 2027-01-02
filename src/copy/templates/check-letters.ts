import type { RefereeIs } from '@/domain/home-checks/references';
import type { Letter } from '@/domain/messages/letter';
import { type LetterFrom, type LetterHome, frame, greeting } from './letters';
import { type ViewingLetterTo, type Written, written } from './viewing-letters';

/**
 * The new letting side's emails about the checks. Fixed wording, which a solicitor reviews.
 */
export const CHECK_LETTERS_VERSION = '1';

const first = (name: string) => name.trim().split(/\s+/)[0]!;

/** What a household gave somebody's name as. */
const as: Record<RefereeIs, string> = {
  landlord: 'their last landlord',
  employer: 'someone they work for',
  college: 'someone at their college',
};

/** To a referee. It never says which home, and asks nothing about them. */
export function referenceLetter(input: {
  refereeName: string;
  renterName: string;
  is: RefereeIs;
  from: LetterFrom;
  home: LetterHome;
  isReminder: boolean;
  pageUrl: string;
}): { subject: string; letter: Letter } {
  const { from, renterName } = input;
  return {
    subject: `A reference for ${renterName}`,
    letter: {
      ...frame(from, input.home, 'gaff'),
      // A referee has no need to know where somebody is moving to.
      home: null,
      heading: `A reference for ${renterName}`,
      greeting: greeting(input.refereeName),
      lines: [
        ...(input.isReminder ? [`${first(renterName)} is still waiting for this one.`] : []),
        `${renterName} is renting a home through ${from.name}, and gave us your name as ${as[input.is]}.`,
        'It’s a few questions, a tap each, and takes a minute.',
      ],
      answers: [],
      ask: null,
      button: { label: 'Answer them', url: input.pageUrl },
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

/** A referee can't, or hasn't, or the address didn't work: it's back with the renter. */
export const referenceMissingLetter = (
  to: ViewingLetterTo,
  referee: string,
  why: 'cant_give' | 'undelivered' | 'no_answer',
): Written =>
  written(to, {
    subject: `Your reference for ${to.home.address}`,
    heading: {
      cant_give: `${referee} can’t give you a reference`,
      undelivered: `Our email didn’t reach ${referee}`,
      no_answer: `${referee} hasn’t answered`,
    }[why],
    lines: [
      why === 'undelivered'
        ? 'Check their email address, or ask someone else who knows you.'
        : 'Someone else who knows you can: an employer, a college or a letting agent.',
    ],
    button: 'Ask someone else',
  });

/** The next thing each adult has to do, for whoever hasn't finished. */
export const checksReminderLetter = (to: ViewingLetterTo, left: string[]): Written =>
  written(to, {
    subject: `Before your lease for ${to.home.address}`,
    heading: left.length === 1 ? 'One thing left before your lease' : 'Before your lease',
    lines: [`Still to do: ${left.join(', ')}.`],
    button: 'Carry on',
  });
