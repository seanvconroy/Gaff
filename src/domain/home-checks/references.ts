import type { ReferenceQuestion } from '@/domain/checks/checks';
import { isPersonalEmail } from '@/domain/documents/flags';
import { namesAgree } from '@/domain/identity/identity';
import { normaliseEmail } from '@/domain/enquiries/parse';

/**
 * A reference on the new letting side: from their last landlord or that landlord's agent, or from
 * an employer or a college for somebody who has never rented or whose landlord won't answer.
 * Facts first, each answered with one tap. There is no free text, so nothing that touches a
 * protected ground can be written down (rule 3).
 */
export const refereeIs = ['landlord', 'employer', 'college'] as const;
export type RefereeIs = (typeof refereeIs)[number];

interface Question {
  name: string;
  label: (firstName: string) => string;
  options: Array<{ value: string; label: string }>;
  /** It can be left. */
  optional?: true;
}

const yesNo = [
  { value: 'yes', label: 'Yes' },
  { value: 'no', label: 'No' },
];

const howLong = [
  { value: 'under_1', label: 'Less than a year' },
  { value: '1_to_3', label: '1 to 3 years' },
  { value: 'over_3', label: 'More than 3 years' },
];

/** The first asks whether they know them as the renter says. A no ends it there. */
const questions: Record<RefereeIs, readonly Question[]> = {
  landlord: [
    { name: 'knows', label: (name) => `Did ${name} rent a home from you?`, options: yesNo },
    { name: 'howLong', label: () => 'For how long?', options: howLong },
    {
      name: 'paidOnTime',
      label: () => 'Was the rent paid on time?',
      options: [
        { value: 'always', label: 'Always' },
        { value: 'mostly', label: 'Mostly' },
        { value: 'often_late', label: 'It was often late' },
      ],
    },
    {
      name: 'problems',
      label: () => 'Were there any problems?',
      options: [
        { value: 'none', label: 'No' },
        { value: 'sorted', label: 'Small ones, all sorted' },
        { value: 'yes', label: 'Yes' },
      ],
    },
    {
      name: 'ended',
      label: () => 'How did it end?',
      options: [
        { value: 'still_there', label: 'They’re still there' },
        { value: 'they_left', label: 'They gave notice' },
        { value: 'i_ended_it', label: 'I ended it' },
      ],
    },
    {
      name: 'again',
      label: (name) => `Would you let to ${name} again? You can skip this one.`,
      options: yesNo,
      optional: true,
    },
  ],
  employer: [
    { name: 'knows', label: (name) => `Does ${name} work for you?`, options: yesNo },
    { name: 'howLong', label: () => 'For how long?', options: howLong },
    {
      name: 'job',
      label: () => 'What kind of job is it?',
      options: [
        { value: 'permanent', label: 'Permanent' },
        { value: 'fixed_term', label: 'Fixed-term' },
        { value: 'other', label: 'Something else' },
      ],
    },
  ],
  college: [
    { name: 'knows', label: (name) => `Is ${name} studying with you?`, options: yesNo },
    {
      name: 'until',
      label: () => 'Until when?',
      options: [
        { value: 'this_year', label: 'The end of this college year' },
        { value: 'longer', label: 'Longer than that' },
      ],
    },
  ],
};

export type Answers = Record<string, string>;

/** The questions as their page asks them. */
export const askReferee = (is: RefereeIs, firstName: string): ReferenceQuestion[] =>
  questions[is].map(({ name, label, options }, i) => ({
    name,
    label: label(firstName),
    options,
    ifYes: i > 0,
  }));

/** What was answered, or the questions still to answer. Anything that wasn't asked is dropped. */
export function readAnswers(
  is: RefereeIs,
  values: Readonly<Record<string, unknown>>,
): { ok: true; answers: Answers } | { ok: false; missing: string[] } {
  const answers: Answers = {};
  const missing: string[] = [];
  for (const question of questions[is]) {
    const value = values[question.name];
    const known = question.options.find((option) => option.value === value);
    if (known) answers[question.name] = known.value;
    else if (!question.optional) missing.push(question.name);
    if (question.name === 'knows' && known?.value === 'no') return { ok: true, answers };
  }
  return missing.length > 0 ? { ok: false, missing } : { ok: true, answers };
}

const said: Record<string, Record<string, string>> = {
  howLong: {
    under_1: 'For less than a year.',
    '1_to_3': 'For 1 to 3 years.',
    over_3: 'For more than 3 years.',
  },
  problems: {
    none: 'No problems.',
    sorted: 'Small problems, all sorted.',
    yes: 'There were problems.',
  },
  ended: {
    still_there: 'They’re still there.',
    they_left: 'They gave notice.',
    i_ended_it: 'The landlord ended it.',
  },
  again: { yes: 'Would let to them again.', no: 'Wouldn’t let to them again.' },
  job: {
    permanent: 'A permanent job.',
    fixed_term: 'A fixed-term job.',
    other: 'Another kind of job.',
  },
  until: {
    this_year: 'Until the end of this college year.',
    longer: 'For longer than this college year.',
  },
};

/** `denies`: they aren't who the renter said they are. */
export interface Said {
  short: string;
  rest: string;
  denies: boolean;
}

/** What a referee said: the one thing it comes down to, and the rest in a few words. */
export function whatTheySaid(is: RefereeIs, answers: Answers): Said {
  const knows = answers.knows === 'yes';
  const short = {
    landlord: knows
      ? ({
          always: 'Always paid on time',
          mostly: 'Mostly paid on time',
          often_late: 'Often paid late',
        }[answers.paidOnTime ?? ''] ?? 'Rented from them')
      : 'Says they didn’t rent from them',
    employer: knows ? 'Works for them' : 'Says they don’t work for them',
    college: knows ? 'Studying with them' : 'Says they’re not studying with them',
  }[is];
  const rest = knows
    ? questions[is].flatMap(({ name }) => said[name]?.[answers[name] ?? ''] ?? [])
    : [];
  return { short, rest: rest.join(' '), denies: !knows };
}

/** Why a person should look twice at a reference. Nothing is held up by one. */
export const refereeDoubts = ['same_name', 'like_theirs', 'personal_address'] as const;
export type RefereeDoubt = (typeof refereeDoubts)[number];

const letters = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .toLowerCase()
    .replace(/[^a-z]/g, '');

/**
 * Whether a referee could be somebody in the household under another name: the same name, or an
 * address with one of their own names in it. Work and college references should come from a work
 * or college address. A landlord's own email is often a personal one, so it says nothing.
 */
export function doubtsAbout(
  referee: { is: RefereeIs; name: string; email: string },
  household: readonly string[],
): RefereeDoubt[] {
  const doubts: RefereeDoubt[] = [];
  const [mailbox = ''] = referee.email.split('@');
  if (household.some((name) => namesAgree(name, referee.name))) doubts.push('same_name');
  else if (
    isPersonalEmail(referee.email) &&
    household.some((name) => {
      const words = name.split(/\s+/).map(letters);
      const [first, last] = [words[0]!, words.at(-1)!];
      return first.length > 1 && last.length > 1 && first !== last
        ? letters(mailbox).includes(first) && letters(mailbox).includes(last)
        : false;
    })
  ) {
    doubts.push('like_theirs');
  }
  if (referee.is !== 'landlord' && isPersonalEmail(referee.email)) doubts.push('personal_address');
  return doubts;
}

/** Nobody can be their own referee, or each other's. */
export const isInHousehold = (email: string, household: readonly string[]) =>
  household.some((each) => normaliseEmail(each) === normaliseEmail(email));
