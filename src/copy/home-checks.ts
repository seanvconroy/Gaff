import { householdName } from '@/domain/applying/applying';
import type { DocumentFlag } from '@/domain/documents/flags';
import type { AmountPeriod, DocumentKind, LetterKind } from '@/domain/documents/kinds';
import { aboutAMonth, roundedToEuro } from '@/domain/documents/pay';
import type { DocumentReading } from '@/domain/documents/reading';
import type { WayToPay } from '@/domain/home-checks/paying';
import type { RefereeDoubt, RefereeIs } from '@/domain/home-checks/references';
import { type CheckStep, checkSteps } from '@/domain/home-checks/steps';
import { isWorthChecking } from '@/domain/home-checks/worth';
import { formatDayAndMonth, formatEuro } from '@/lib/format';
import type { AdultSeen } from '@/server/home-checks/team';
import type { CheckRow } from '@/ui/CheckRows';

/** The three checks, as the letter that reminds somebody of them says each. */
export const checkWords: Record<CheckStep, string> = {
  identity: 'show who you are',
  pay: 'show you can pay the rent',
  reference: 'give us someone who knows you',
};

const kinds: Record<DocumentKind, string> = {
  payslip: 'Payslip',
  contract: 'Contract or job offer',
  employer_letter: 'Letter from work',
  revenue_statement: 'Notice of Assessment',
  accountant_letter: 'Accountant’s letter',
  other_income: 'Statement',
};

const every: Record<AmountPeriod, string> = {
  weekly: 'a week',
  fortnightly: 'every two weeks',
  four_weekly: 'every four weeks',
  monthly: 'a month',
  yearly: 'a year',
  balance: 'in savings',
};

const amount = ({ amountCents, period }: DocumentReading) =>
  amountCents !== null && period !== null ? `${formatEuro(amountCents)} ${every[period]}` : null;

/** "€3,410 a month, 30 November". Nothing that couldn't be read. */
export const paperSays = (reading: DocumentReading | null) =>
  reading
    ? [amount(reading), reading.taxYear ?? (reading.date ? formatDayAndMonth(reading.date) : null)]
        .filter(Boolean)
        .join(', ') || null
    : null;

/** What a renter sees of the three checks. */
export const renterChecksCopy = {
  list: 'What’s left to do',
  steps: {
    identity: {
      title: 'Show who you are',
      hint: 'Passport, driving licence or EU ID card',
      waiting: (person: string) => `${person} will ask to see your ID`,
    },
    pay: { title: 'Show you can pay the rent', hint: 'Payslips, pension or HAP' },
    reference: {
      title: 'Your last landlord',
      hint: 'Or someone else who knows you',
      waiting: (name: string) => `We’ve asked ${name}`,
    },
  },
  done: 'Done',
  start: 'Start',
  identity: {
    line: 'A photo of your ID and a selfie. We keep your name and the date, never the pictures.',
    scan: 'Scan it',
    scanning: 'Opening…',
    inPerson: (person: string) => `Show it to ${person} instead`,
    scanInstead: 'Scan it instead',
    askedLine: (person: string) => `${person} will look at it in person or on a video call.`,
    onlyPerson: (person: string) =>
      `Show it to ${person}, in person or on a video call. Your passport, driving licence or EU ID card.`,
    showPerson: (person: string) => `Show it to ${person}`,
    problems: {
      document: 'We couldn’t read your ID. Try somewhere brighter.',
      face_mismatch: 'The selfie didn’t match your ID. Try somewhere brighter.',
      gave_up: 'That wasn’t finished.',
      other: 'That didn’t work. Try again.',
    } as Record<string, string>,
    otherName: (onId: string, given: string) => `Your ID says ${onId}. You told us ${given}.`,
    bothMine: 'Both names are mine',
    scanAnother: 'Scan it again',
    useKept: (date: string) => `You did an ID check on ${date}.`,
    use: 'Use that one',
    again: 'Do a new one',
    keep: 'Keep your ID check for your next home?',
    keepLine: 'Your name and the date, on your profile.',
    keepButton: 'Keep it',
  },
  pay: {
    ask: {
      payslips: 'Your last three payslips.',
      new_job: 'Your contract, or a letter from work with your pay and start date.',
      self_employed: 'Your latest Notice of Assessment, or a letter from your accountant.',
      support: 'A recent statement or letter for each payment you get.',
      studying: 'Your grant letter, or a statement that shows only your savings.',
    } satisfies Record<WayToPay, string>,
    /** Said only where it's true: the statement itself is never seen. */
    private: (person: string) => `${person} sees the amount, never the statement or who pays it.`,
    formats: 'Photos or PDFs',
    add: 'Add them',
    addOne: 'Add it',
    addMore: 'Add more',
    adding: 'Reading…',
    addingOf: (n: number, of: number) => `Reading ${n} of ${of}…`,
    other: 'I don’t have payslips',
    otherTitle: 'What do you have?',
    ways: {
      payslips: 'Payslips',
      new_job: 'I’ve just started, or I’m about to',
      self_employed: 'I work for myself',
      support: 'A pension, HAP or other support',
      studying: 'A grant or savings',
    } satisfies Record<WayToPay, string>,
    others: (names: string) => `${names} ${/ and /.test(names) ? 'are' : 'is'} paying the rent`,
    yours: 'What you’ve added',
    kind: (kind: DocumentKind) => kinds[kind],
    remove: (kind: DocumentKind) => `Remove ${kinds[kind].toLowerCase()}`,
    stands: 'It’s right',
    stood: 'You said it’s right',
    typeIn: 'Type it in',
    typeTitle: 'What does it say?',
    amount: 'How much',
    period: 'How often',
    periods: {
      weekly: 'Every week',
      fortnightly: 'Every two weeks',
      four_weekly: 'Every four weeks',
      monthly: 'Every month',
      yearly: 'Every year',
      balance: 'It’s savings',
    } satisfies Record<AmountPeriod, string>,
    save: 'Save',
    typeProblems: {
      amount: 'Enter an amount, like 1,480.',
      period: 'Choose how often.',
    },
    send: 'Send',
    sending: 'Sending',
    sendFewer: 'Send what I have',
    flag: (flag: DocumentFlag, kind: DocumentKind, name: string, person: string) => {
      const what = {
        kind_differs: `This doesn’t look like a ${kinds[kind].toLowerCase()}.`,
        name_differs: `The name on it isn’t ${name}.`,
        out_of_date:
          kind === 'payslip'
            ? 'It’s more than six weeks old. Add a newer one if you have it.'
            : 'It’s a while ago. Add a newer one if you have it.',
        not_read:
          kind === 'other_income'
            ? 'We couldn’t read this one.'
            : `We couldn’t read this one, so ${person} will open it.`,
        figures_differ: 'The pay and deductions don’t add up to the take-home pay.',
        same_twice: 'You’ve added this one already.',
        edited: 'It was last saved in an editing app. Add the one you were sent if you have it.',
      } satisfies Record<DocumentFlag, string>;
      return what[flag];
    },
    problems: {
      not_a_document: 'That isn’t a photo or a PDF. Try another.',
      too_big: 'That one is over 10 MB. Try a photo of it.',
      too_many_pages: 'That has more than 10 pages. Add only the ones with your pay.',
      empty: 'That file is empty. Try it again.',
      full: 'That’s ten, which is plenty. Remove one to add another.',
      link: 'This page has changed. Open it again from your email.',
      failed: 'That didn’t send. Check your connection and try again.',
      locked: 'That PDF is locked with a password. Save a copy without one, or take a photo.',
    } as Record<string, string>,
  },
  reference: {
    line: 'We’ll email them a few questions. It takes a minute.',
    name: 'Their name',
    email: 'Their email',
    ask: 'Ask them',
    asking: 'Sending',
    else: 'Someone else who knows you',
    whoTitle: 'Who can tell us about you?',
    who: {
      landlord: 'My landlord or letting agent',
      employer: 'Someone I work for',
      college: 'My college',
    } satisfies Record<RefereeIs, string>,
    titles: {
      landlord: 'Your last landlord',
      employer: 'Someone you work for',
      college: 'Your college',
    } satisfies Record<RefereeIs, string>,
    missed: {
      cant_give: (name: string) => `${name} can’t give one. Ask someone else who knows you.`,
      undelivered: (name: string) => `Our email didn’t reach ${name}. Check the address.`,
      no_answer: (name: string) => `${name} hasn’t answered. Ask someone else who knows you.`,
    },
    change: 'Ask someone else',
  },
  allSent: {
    title: 'That’s everything from you',
    waitingFor: (name: string) => `We’re waiting to hear from ${name}.`,
    others: (names: string) =>
      `${names} ${/ and /.test(names) ? 'have' : 'has'} a few things left.`,
  },
  allBack: { title: 'That’s everything', line: 'Your lease is next.' },
  partner: {
    again: (name: string) => `Send ${name} the link again`,
    title: (name: string) => `Send ${name} the link again`,
    email: 'Their email',
    button: 'Send it',
    sent: (name: string) => `Sent to ${name}.`,
  },
} as const;

const letterKinds: Record<LetterKind, string> = {
  payslip: 'Payslip',
  contract: 'Contract or job offer',
  employer_letter: 'Letter from work',
  revenue_statement: 'Notice of Assessment',
  accountant_letter: 'Accountant’s letter',
  regular_income: 'Regular income',
};

/** What somebody brings in each month, from a document. Null for savings, or an unread one. */
const monthly = (reading: DocumentReading | null) =>
  reading?.amountCents != null && reading.period !== null
    ? aboutAMonth(reading.amountCents, reading.period)
    : null;

/** "€3,410 a month after tax", from the newest payslip alone. */
function takeHome(
  papers: ReadonlyArray<{ kind: LetterKind; reading: DocumentReading | null }>,
): string | null {
  const [newest] = papers
    .filter((paper) => paper.kind === 'payslip')
    .sort((a, b) => (b.reading?.date ?? '').localeCompare(a.reading?.date ?? ''));
  const pay = monthly(newest?.reading ?? null);
  if (pay === null) return null;
  const isMonthly = newest!.reading!.period === 'monthly';
  return `${isMonthly ? formatEuro(pay) : `About ${formatEuro(roundedToEuro(pay))}`} a month after tax`;
}

function paying(adults: readonly AdultSeen[]): string | null {
  const each = adults.flatMap((adult) => {
    const pay = takeHome(adult.pay.papers);
    return pay ? [adults.length > 1 ? `${adult.firstName}: ${pay}.` : `${pay}.`] : [];
  });
  return each.join(' ') || null;
}

/** One reference leads with what it says; two or more, with whose each is. */
function referenceRow(adults: readonly AdultSeen[]): { title: string; line: string | null } {
  const [only] = adults;
  const title = teamChecksCopy.reference.title(adults.length);
  if (adults.length === 1 && only) {
    const { said, name, is, goneWithout } = only.reference;
    return said
      ? { title: said.short, line: name && is ? teamChecksCopy.reference.from(name, is) : null }
      : { title, line: goneWithout ? teamChecksCopy.reference.without : null };
  }
  const line = adults.flatMap(({ firstName, reference }) =>
    reference.said ? [`${firstName}: ${reference.said.short.toLowerCase()}.`] : [],
  );
  return { title, line: line.join(' ') || null };
}

const are = (who: string) => (/ and /.test(who) ? 'are' : 'is');

/** What whoever lets the home sees of them. Nothing in it is a score: a person decides. */
export const teamChecksCopy = {
  ready: (who: string) => `${who} ${are(who)} ready`,
  readyLine: 'Every check is back.',
  underWay: 'Their checks come in here.',
  list: 'Checks',
  identity: {
    scanned: 'Checked against a selfie. The name matches.',
    in_person: 'You saw it in person.',
    video: 'You saw it on a video call.',
    differs: (onId: string, given: string, first: string, bothTheirs: boolean) =>
      `It says ${onId}. They applied as ${given}${bothTheirs ? `, and ${first} says both are theirs` : ''}.`,
    asks: (first: string) => `${first} would rather show it to you than scan it.`,
    seeLine: (name: string) =>
      `Look at their passport, driving licence or EU ID card. Is it them, and does it say ${name}?`,
    sawInPerson: 'It’s them, in person',
    sawOnVideo: 'It’s them, on a video call',
  },
  pay: {
    leftToOthers: 'Somebody else is paying.',
    kind: (kind: LetterKind) => letterKinds[kind],
    each: takeHome,
    typedIn: (first: string) => `${first} typed this in.`,
    says: (first: string) => `${first} says it’s right.`,
    flag: (flag: DocumentFlag, reading: DocumentReading | null) => {
      const what = {
        kind_differs: 'It may not be what it was added as. Open it to see.',
        name_differs: reading?.name
          ? `The name on it is ${reading.name}.`
          : 'The name on it is different.',
        out_of_date: 'It’s not a recent one.',
        not_read: 'We couldn’t read it. Open it to see.',
        figures_differ: 'The pay and deductions don’t add up to the take-home pay.',
        same_twice: 'It’s here twice.',
        edited: 'It was last saved in an editing app.',
      } satisfies Record<DocumentFlag, string>;
      return what[flag];
    },
  },
  reference: {
    title: (n: number) => (n === 1 ? 'Reference' : 'References'),
    from: (name: string, is: RefereeIs) =>
      `${name}, ${{ landlord: 'last landlord', employer: 'work', college: 'college' }[is]}`,
    asked: (from: string) => `Asked ${from}.`,
    without: 'Going on without one.',
    doubt: {
      same_name: 'They have the same name as somebody moving in.',
      like_theirs: 'The email address looks like it belongs to somebody moving in.',
      personal_address: 'It came from a personal email address, not a work one.',
    } satisfies Record<RefereeDoubt, string>,
    goOn: 'Go on without it',
    goOnLine: 'Your landlord has to agree in writing to go on without it.',
    agreed: 'They’ve agreed, go on without it',
  },
  worthChecking: 'Worth checking',
  notYet: (first: string) => `${first} hasn’t done this yet.`,
  /** The three rows: what each comes down to, and whose is still to come. */
  rows: (adults: readonly AdultSeen[]): CheckRow[] =>
    checkSteps.map((step) => {
      const waiting = adults.filter((adult) => adult[step].state !== 'done');
      const look = adults.some(isWorthChecking[step]);
      const isIn = waiting.length === 0;
      const state = look ? ('look' as const) : isIn ? ('done' as const) : ('waiting' as const);
      const says = {
        identity: () => ({
          title: isIn ? 'ID checked' : 'ID',
          line: look ? 'A name is different.' : 'The name matches.',
        }),
        pay: () => ({
          title: isIn ? 'Can pay the rent' : 'Paying the rent',
          line: paying(adults),
        }),
        reference: () => referenceRow(adults),
      }[step]();
      return {
        id: step,
        title: says.title,
        line: isIn
          ? says.line
          : `Waiting for ${householdName(waiting.map((adult) => adult.firstName))}.`,
        state,
        stateLabel: look ? 'Worth checking' : isIn ? 'Back' : 'To come',
      };
    }),
  ownId: {
    title: 'Show who you are',
    line: 'The same check your renters do. Once, for all your homes.',
    button: 'Scan it',
    none: 'We’ll be in touch to check your ID.',
  },
  failed: 'That didn’t send. Check your connection and try again.',
} as const;

/** A referee's page, where they're never told which home it is. */
export const homeRefereeCopy = {
  title: (renter: string) => `A reference for ${renter}`,
  line: (renter: string, from: string) => `${renter} is renting a home through ${from}.`,
  small: (from: string) => `Only ${from} sees your answers.`,
  send: 'Send',
  cantGive: 'I can’t give one',
  problem: 'Choose an answer.',
  thanks: { title: 'Thank you', line: (renter: string) => `That’s a real help to ${renter}.` },
  told: { title: 'Thanks for telling us', line: 'You won’t hear from us again about this.' },
} as const;
