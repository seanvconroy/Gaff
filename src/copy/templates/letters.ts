import type { Letter } from '@/domain/messages/letter';
import { type HomePaperKind, paperLabel, paperPath } from '@/domain/home-papers/papers';
import { topics, type TopicKey } from '@/domain/questions/topics';
import { formatRent } from '@/lib/format';

/**
 * The new letting side's emails to a renter. Fixed wording, which a solicitor reviews; Gaff
 * fills in names, the home and its links, and nothing in it is written by the AI.
 */
export const FIRST_LETTER_TEMPLATE = 'first_letter@1';
export const QUESTION_ANSWERED_TEMPLATE = 'question_answered@1';
export const VIEWING_ASKED_TEMPLATE = 'viewing_asked@1';
export const ASKED_ON_GAFF_TEMPLATE = 'asked_on_gaff@1';
export const CONFIRM_ENQUIRY_TEMPLATE = 'confirm_enquiry@1';

/** Whoever is letting the home, as a renter meets them. */
export interface LetterFrom {
  /** "Larkfield Lettings", or a private landlord's own name. */
  name: string;
  logo: string | null;
  /** An agency's licence number, once it's confirmed. */
  licence: string | null;
  phone: string | null;
  /** The first name of the person who looks after the home. */
  person: string;
  /** They're letting their own home. */
  owner: boolean;
  privacyUrl: string;
}

export interface LetterHome {
  address: string;
  monthlyRentCents: number | null;
  berRating: string | null;
  photo: string | null;
  papers: readonly HomePaperKind[];
}

/** How they came by the renter's details. */
export type DetailsFrom = 'daft' | 'myhome' | 'website' | 'gaff';

const passedOn: Record<DetailsFrom, string> = {
  daft: 'Daft passed on your details, and we use them only for this home.',
  myhome: 'MyHome passed on your details, and we use them only for this home.',
  website: 'You gave us your details on our website, and we use them only for this home.',
  gaff: 'We use your details only for this home.',
};

const firstName = (fullName: string): string | null => {
  const first = fullName.trim().split(/\s+/)[0] ?? '';
  return /^[\p{L}'’-]{2,}$/u.test(first) ? first : null;
};

export const greeting = (fullName: string) => {
  const name = firstName(fullName);
  return name ? `Hi ${name},` : 'Hi,';
};

/** "€2,150 a month · BER B2" */
export function homeLine(home: Pick<LetterHome, 'monthlyRentCents' | 'berRating'>): string | null {
  const parts = [
    home.monthlyRentCents === null ? null : formatRent(home.monthlyRentCents),
    home.berRating ? `BER ${home.berRating}` : null,
  ].filter((part) => part !== null);
  return parts.length > 0 ? parts.join(' · ') : null;
}

function smallPrint(from: LetterFrom, source: DetailsFrom): string {
  const who = [from.licence ? `PSRA ${from.licence}` : null, from.phone].filter(Boolean).join(', ');
  return [
    who ? `${who}.` : null,
    from.phone ? null : 'Reply to this email to reach a person.',
    passedOn[source],
  ]
    .filter(Boolean)
    .join(' ');
}

export const frame = (from: LetterFrom, home: LetterHome, source: DetailsFrom) => ({
  from: { name: from.name, logo: from.logo },
  home: { address: home.address, line: homeLine(home), photo: home.photo },
  small: smallPrint(from, source),
  privacyUrl: from.privacyUrl,
});

/** What was asked that Gaff can't answer yet. */
export type PassedOn = { kind: 'question'; topic: TopicKey | null } | { kind: 'message' };

function passedOnLine(passed: readonly PassedOn[], person: string): string | null {
  const [first] = passed;
  if (!first) return null;
  if (passed.some((each) => each.kind === 'message')) {
    return `I’ve passed your message on to ${person}, who’ll come back to you.`;
  }
  const about = passed.map((each) =>
    each.kind === 'question' && each.topic ? topics[each.topic].about : null,
  );
  if (about.length <= 2 && about.every((each) => each !== null)) {
    return `I’ve asked ${person} about ${about.join(' and ')}, and I’ll come back to you.`;
  }
  return `I’ve passed your ${passed.length === 1 ? 'question' : 'questions'} on to ${person}, and I’ll come back to you.`;
}

/** The first email says who's writing: an AI assistant (rule 6). */
const theAssistant = (from: LetterFrom) =>
  `I’m Gaff, an AI assistant answering for ${from.owner ? `${from.person}, the owner` : from.person}.`;

const papersIn = (home: LetterHome, pageUrl: string) =>
  home.papers.map((kind) => ({
    label: paperLabel(kind),
    url: `${pageUrl}/papers/${paperPath(kind)}`,
  }));

/** The first email to everyone who asks about a home, once Gaff is switched on for it. */
export function firstLetter(input: {
  renterName: string;
  from: LetterFrom;
  home: LetterHome;
  source: DetailsFrom;
  answers: Letter['answers'];
  passedOn: readonly PassedOn[];
  pageUrl: string;
}): { subject: string; letter: Letter } {
  const { from } = input;
  return {
    subject: `Yes, it’s still available: ${input.home.address}`,
    letter: {
      ...frame(from, input.home, input.source),
      heading: 'Yes, it’s still available',
      greeting: greeting(input.renterName),
      lines: [
        [theAssistant(from), passedOnLine(input.passedOn, from.person)].filter(Boolean).join(' '),
      ],
      answers: [...input.answers],
      ask: 'Would you like to see it?',
      papers: papersIn(input.home, input.pageUrl),
      button: { label: 'Ask to view', url: `${input.pageUrl}?view=1` },
      link: { label: 'Ask a question', url: `${input.pageUrl}?ask=1` },
    },
  };
}

/** The first email to someone who asked to view from the home's own page on Gaff. */
export function askedOnGaff(input: {
  renterName: string;
  from: LetterFrom;
  home: LetterHome;
  source: DetailsFrom;
  answers: Letter['answers'];
  asksMore: boolean;
  pageUrl: string;
}): { subject: string; letter: Letter } {
  const { subject, letter } = viewingAskedFor(input);
  return {
    subject,
    letter: {
      ...letter,
      lines: [`${theAssistant(input.from)} ${letter.lines[0]}`],
      answers: [...input.answers],
      papers: papersIn(input.home, input.pageUrl),
    },
  };
}

/**
 * To an email address somebody typed on a home's page: nothing goes any further until its owner
 * opens it. Nothing they wrote is repeated here, since it may not have been them who wrote it.
 */
export function confirmEnquiryLetter(input: {
  renterName: string;
  from: LetterFrom;
  home: LetterHome;
  /** Gaff answers for this home. Otherwise a person does, and there's no assistant to name. */
  answering: boolean;
  pageUrl: string;
}): { subject: string; letter: Letter } {
  const { from } = input;
  return {
    subject: `Confirm your enquiry: ${input.home.address}`,
    letter: {
      ...frame(from, input.home, 'gaff'),
      heading: 'Confirm your enquiry',
      greeting: greeting(input.renterName),
      lines: [
        ...(input.answering ? [theAssistant(from)] : []),
        `Confirm within 24 hours and your enquiry goes to ${from.person}. If you didn’t ask, there’s nothing to do.`,
      ],
      answers: [],
      ask: null,
      button: { label: 'Confirm', url: input.pageUrl },
      link: null,
    },
  };
}

/** UX-AI-1: what the assistant wrote is marked as the assistant's, in words. */
const FROM_THE_AI = 'This is Gaff, the AI assistant.';

/** Their reply by email asked to view: what they'd have seen on their own page. */
export function viewingAskedFor(input: {
  renterName: string;
  from: LetterFrom;
  home: LetterHome;
  source: DetailsFrom;
  /** There's a question or two their enquiry didn't answer. */
  asksMore: boolean;
  pageUrl: string;
}): { subject: string; letter: Letter } {
  return {
    subject: `You’ve asked to view ${input.home.address}`,
    letter: {
      ...frame(input.from, input.home, input.source),
      heading: 'You’ve asked to view',
      greeting: greeting(input.renterName),
      lines: [`${input.from.person} will send you times.`],
      answers: [],
      ask: input.asksMore ? 'First, a quick question about your move.' : null,
      button: {
        label: input.asksMore ? 'Answer it' : 'Open your page',
        url: input.pageUrl,
      },
      link: { label: 'Ask a question', url: `${input.pageUrl}?ask=1` },
    },
  };
}

/** What they asked has an answer now: from the person letting, or Gaff replying to an email. */
export function questionAnswered(input: {
  renterName: string;
  from: LetterFrom;
  home: LetterHome;
  source: DetailsFrom;
  answers: Letter['answers'];
  /** The rest of what they wrote, which waits for a person. */
  passedOn: readonly PassedOn[];
  /** Gaff answered from the home's facts, and nobody has read it. */
  byAi: boolean;
  /** They've asked to view already, so the button only opens their page. */
  askedToView: boolean;
  pageUrl: string;
}): { subject: string; letter: Letter } {
  const [only] = input.answers;
  const line = passedOnLine(input.passedOn, input.from.person);
  return {
    subject: `About ${input.home.address}`,
    letter: {
      ...frame(input.from, input.home, input.source),
      heading: only
        ? input.answers.length === 1
          ? 'You asked, and here’s the answer'
          : 'You asked, and here are the answers'
        : `${input.from.person} has your message`,
      greeting: greeting(input.renterName),
      lines: [input.byAi ? FROM_THE_AI : null, line].filter((each) => each !== null),
      answers: [...input.answers],
      ask: input.askedToView ? null : 'Would you like to see it?',
      button: {
        label: input.askedToView ? 'Open your page' : 'Ask to view',
        url: input.askedToView ? input.pageUrl : `${input.pageUrl}?view=1`,
      },
      link: { label: 'Ask another question', url: `${input.pageUrl}?ask=1` },
    },
  };
}
