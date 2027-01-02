import { householdName } from '@/domain/applying/applying';
import type { Letter } from '@/domain/messages/letter';
import { formatDate } from '@/lib/format';
import { frame, greeting, type LetterFrom, type LetterHome } from './letters';
import { type ViewingLetterTo, type Written, written } from './viewing-letters';

/**
 * The new letting side's emails from the lease to the keys. Fixed wording, which a solicitor
 * reviews. None of them ever holds bank details, and the one about paying says so.
 */
export const LEASE_LETTERS_VERSION = '1';

const capital = (text: string) => text[0]!.toUpperCase() + text.slice(1);

/** To each adult, when it's sent, and again when one put right takes its place. */
export const leaseReadyLetter = (
  to: ViewingLetterTo,
  input: { isNew: boolean; onPaper: boolean },
): Written =>
  written(to, {
    subject: `${input.isNew ? 'A new version of your' : 'Your'} lease for ${to.home.address}`,
    heading: input.isNew ? 'There’s a new version of your lease' : 'Your lease is ready',
    lines: [
      ...(input.isNew ? ['Something in it was put right, so everyone signs this one.'] : []),
      input.onPaper
        ? `${to.from.person} will meet you to sign it. You can read it on your page first.`
        : 'Read it and sign it on your page. Then it goes to the landlord to sign.',
    ],
    button: input.onPaper ? 'Read it' : 'Read and sign',
    opens: '/lease',
  });

export const leaseReminderLetter = (to: ViewingLetterTo): Written =>
  written(to, {
    subject: `Your lease for ${to.home.address} is waiting`,
    heading: 'Your lease is waiting for you',
    lines: ['Once you’ve signed, it goes to the landlord.'],
    button: 'Read and sign',
    opens: '/lease',
  });

export const leaseSignedLetter = (to: ViewingLetterTo): Written =>
  written(to, {
    subject: `Everyone has signed: ${to.home.address}`,
    heading: 'Everyone has signed',
    lines: [
      'Next is the first month’s rent and the deposit. How to pay is on your page, with your copy of the lease.',
      'We never send bank details by email or text.',
    ],
    button: 'See how to pay',
    opens: '/lease',
  });

/** The account was changed while they were part of the way through paying. */
export const accountChangedLetter = (to: ViewingLetterTo): Written =>
  written(to, {
    subject: `Before you pay for ${to.home.address}`,
    heading: 'Ring before you pay',
    lines: [
      `The bank account has changed. Ring ${to.from.person}${to.from.phone ? ` on ${to.from.phone}` : ''} to check it before you send anything.`,
    ],
  });

export const moneyInLetter = (to: ViewingLetterTo, startDate: string): Written =>
  written(to, {
    subject: `Your payment has arrived: ${to.home.address}`,
    heading: 'Your payment has arrived',
    lines: [
      `You get the keys on ${formatDate(startDate)}. ${to.from.person} will arrange where to meet.`,
    ],
  });

export const welcomeLetter = (to: ViewingLetterTo): Written =>
  written(to, {
    subject: `Welcome home: ${to.home.address}`,
    heading: 'Welcome home',
    lines: ['Your lease, who to ring and how the home runs are all on your page.'],
  });

/** Something for their page that came after the keys. */
export const addedToPageLetter = (to: ViewingLetterTo, what: 'notice' | 'pack'): Written =>
  written(to, {
    subject: `${what === 'notice' ? 'Your rent notice' : 'About your home'}: ${to.home.address}`,
    heading: what === 'notice' ? 'Your rent notice is ready' : 'How your home runs',
    lines: [
      what === 'notice'
        ? 'It says how your rent was set. It’s on your page with your lease.'
        : 'What comes with the home, and how everything works, is on your page.',
    ],
  });

/** To everyone who had stayed on the list, once somebody else has paid and it's theirs. */
export const letToAnotherLetter = (to: ViewingLetterTo): Written =>
  written(to, {
    subject: `${to.home.address} has been let`,
    heading: 'This one has been let',
    lines: ['Thank you for waiting. If that changes, we’ll tell you.'],
    link: null,
  });

export const ALREADY_LET_TEMPLATE = 'already_let@1';

/** To someone whose first enquiry came once the home was let. */
export const alreadyLetLetter = (to: ViewingLetterTo): Written =>
  written(to, {
    subject: `It’s been let: ${to.home.address}`,
    heading: 'Sorry, it’s been let',
    lines: [
      `I’m Gaff, an AI assistant answering for ${to.from.owner ? `${to.from.person}, the owner` : to.from.person}.`,
      'The home went to somebody else, and the advert is on its way down.',
    ],
    link: null,
  });

/** To a landlord: it's their turn, or everyone has signed. */
export function landlordLeaseLetter(input: {
  landlordName: string;
  from: LetterFrom;
  home: LetterHome;
  renters: readonly string[];
  why: 'turn' | 'reminder' | 'signed';
  pageUrl: string;
}): { subject: string; letter: Letter } {
  const { from, home, renters, why } = input;
  const who = householdName(renters);
  const isDone = why === 'signed';
  return {
    subject: isDone
      ? `Everyone has signed: ${home.address}`
      : `Your turn to sign the lease for ${home.address}`,
    letter: {
      ...frame(from, home, 'gaff'),
      heading: isDone ? 'Everyone has signed' : 'Your turn to sign',
      greeting: greeting(input.landlordName),
      lines: [
        isDone
          ? `Your copy of the lease is on your page. ${capital(from.person)} looks after the payment and the keys.`
          : `${who} ${renters.length > 1 ? 'have' : 'has'} signed. Once you do, they’re told how to pay.`,
      ],
      answers: [],
      ask: null,
      button: { label: isDone ? 'See the lease' : 'Read and sign', url: `${input.pageUrl}/lease` },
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

/** To everyone at the agency, whoever changed it: it's what somebody in their account would do. */
export const accountChangedTeamEmail = (input: { by: string; settingsUrl: string }) => ({
  subject: 'The account your tenants pay into has changed',
  text: [
    'Hello,',
    '',
    `${input.by} has changed the bank account your tenants pay into. If that’s right, there’s nothing to do.`,
    '',
    'If it isn’t, change it back and tell us.',
    '',
    input.settingsUrl,
    '',
    'Gaff',
  ].join('\n'),
  button: 'See the account',
});

/** A week before a tenancy has to be registered, to whoever is letting the home. */
export const registerReminderEmail = (input: { address: string; by: string; pageUrl: string }) => ({
  subject: `Register ${input.address} with the RTB by ${input.by}`,
  text: [
    'Hello,',
    '',
    `${input.address} has to be registered with the RTB by ${input.by}. Every answer it asks for is here, ready to copy:`,
    '',
    input.pageUrl,
    '',
    'Gaff',
  ].join('\n'),
  button: 'Open the answers',
});
