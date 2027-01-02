import { rtbDeadline } from '@/domain/tenancy/tenancy';

/** What a lease on the new letting side says, and where signing it, paying and the keys stand. */
export interface LeaseTerms {
  rentCents: number;
  depositCents: number;
  startDate: string;
  /** A fixed term, in months. Afterwards the tenancy carries on, as the law has it. */
  months: number;
  /** Paid to hold the home before the lease: part of the first payment, never on top of it. */
  bookingCents: number;
}

/** The fixed terms a lease can have, in the words renters answered in. */
export const leaseLengths = [
  { months: 6, label: 'Six months' },
  { months: 9, label: 'Nine months' },
  { months: 12, label: 'A year' },
  { months: 24, label: 'Two years' },
  { months: 36, label: 'Three years' },
] as const;

export const lengthLabel = (months: number) =>
  leaseLengths.find((each) => each.months === months)?.label ?? `${months} months`;

/** What to start from: how long they said they'd like to stay, or a year. */
export const lengthFor = (stayMonths: number | undefined) =>
  leaseLengths.findLast((each) => each.months <= (stayMonths ?? 12))?.months ?? 12;

/**
 * What a renter pays before the keys: the first month's rent and the deposit, each at most one
 * month's rent (rule 4, section 19B of the 2004 Act), less anything paid already to hold it.
 */
export const toPayCents = ({ rentCents, depositCents, bookingCents }: LeaseTerms) =>
  rentCents + Math.min(depositCents, rentCents) - bookingCents;

/** What still has to arrive. */
export const leftToPayCents = (terms: LeaseTerms, arrivedCents: number) =>
  Math.max(0, toPayCents(terms) - arrivedCents);

export const parties = ['renter', 'landlord', 'agent'] as const;
export type Party = (typeof parties)[number];

export interface Signer {
  id: string;
  party: Party;
  name: string;
  signedAt: Date | null;
}

/** The renters sign first, in any order. Whoever signs for the home signs once they all have. */
export const isTurn = (signer: Signer, all: readonly Signer[]) =>
  signer.signedAt === null &&
  (signer.party === 'renter' || all.every((each) => each.party !== 'renter' || each.signedAt));

export const hasEveryoneSigned = (all: readonly Signer[]) =>
  all.length > 0 && all.every((each) => each.signedAt !== null);

/** Whoever signs next, for "Declan signs next". */
export const signsNext = (all: readonly Signer[]) => all.filter((each) => isTurn(each, all));

/** What's left to do about a lease, apart from signing it and the money. */
export const leaseJobs = ['notice', 'pack', 'register', 'advert'] as const;
export type LeaseJob = (typeof leaseJobs)[number];

const addDays = (date: string, days: number) => {
  const at = new Date(`${date}T00:00:00Z`);
  at.setUTCDate(at.getUTCDate() + days);
  return at;
};

/** Ten working days on. A bank holiday isn't taken off, so it's never said to be later than it is. */
export function advertDeadline(startDate: string): string {
  let day = new Date(`${startDate}T00:00:00Z`);
  for (let left = 10; left > 0;) {
    day = new Date(day.getTime() + 86_400_000);
    if (day.getUTCDay() % 6 !== 0) left -= 1;
  }
  return day.toISOString().slice(0, 10);
}

/**
 * When each is due: the rent notice and the start pack by the day the tenancy starts (sections
 * 12 and S.I. 146/1993), registering within a month of it (section 134), and the advert within
 * ten working days (S.I. 564/2020, regulation 10).
 */
export const jobDue = (job: LeaseJob, startDate: string): string =>
  ({
    notice: startDate,
    pack: startDate,
    register: rtbDeadline(startDate),
    advert: advertDeadline(startDate),
  })[job];

/** The renter's details and the home's papers stay on their page this long after the keys. */
export const PAGE_KEPT_DAYS = 120;
/** An agent keeps a record of each letting for six years (section 44 of the 2011 Act). */
export const AGENT_KEEPS_YEARS = 6;

export const pageKeptUntil = (from: string) =>
  addDays(from, PAGE_KEPT_DAYS).toISOString().slice(0, 10);

export const agentKeepsUntil = (from: string) =>
  `${Number(from.slice(0, 4)) + AGENT_KEEPS_YEARS}${from.slice(4).replace('-02-29', '-02-28')}`;

/** They're due the keys: the money is in, and the day has come. Never before the money. */
export const keysDue = (
  lease: { receivedAt: Date | null; terms: Pick<LeaseTerms, 'startDate'> },
  today: string,
) => lease.receivedAt !== null && lease.terms.startDate <= today;

/**
 * The account changed after everyone signed, and they haven't rung about it since: what they
 * were told to pay into may not be where it should go, so it isn't shown until they have.
 */
export const mustRingFirst = (
  lease: { signedAt: Date | null; accountShownAt: Date | null; accountCheckedAt: Date | null },
  accountChangedAt: Date | null,
) =>
  accountChangedAt !== null &&
  lease.signedAt !== null &&
  accountChangedAt > (lease.accountShownAt ?? lease.signedAt) &&
  (lease.accountCheckedAt === null || lease.accountCheckedAt < accountChangedAt);

/** Where a renter stands from the lease on. */
export type LeaseStanding =
  | { at: 'sign' }
  /** They've signed: who's next. */
  | { at: 'signed'; next: string[] }
  | { at: 'pay' }
  | { at: 'said_paid' }
  | { at: 'keys'; ready: boolean };

export function leaseStanding(
  lease: {
    receivedAt: Date | null;
    saidPaidAt: Date | null;
    terms: Pick<LeaseTerms, 'startDate'>;
    signers: readonly Signer[];
  },
  signerId: string | null,
  today: string,
): LeaseStanding {
  const { signers } = lease;
  if (!hasEveryoneSigned(signers)) {
    return signers.find((each) => each.id === signerId)?.signedAt === null
      ? { at: 'sign' }
      : { at: 'signed', next: signsNext(signers).map((each) => each.name) };
  }
  if (lease.receivedAt) return { at: 'keys', ready: lease.terms.startDate <= today };
  return { at: lease.saidPaidAt ? 'said_paid' : 'pay' };
}
