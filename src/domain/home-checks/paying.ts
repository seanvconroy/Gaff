import type { DocumentFlag } from '@/domain/documents/flags';
import { isRecent, newestPayslipDate } from '@/domain/documents/flags';
import type { DocumentKind } from '@/domain/documents/kinds';
import type { DocumentReading } from '@/domain/documents/reading';
import { namesAgree } from '@/domain/identity/identity';

/**
 * Showing they can pay the rent. Payslips are what most people have, so they're asked for first;
 * everyone else says which of these they are and gets a short list of their own. Which one they
 * picked is never kept: it could say that somebody is ill, retired or on HAP (rule 3).
 */
export const waysToPay = ['payslips', 'new_job', 'self_employed', 'support', 'studying'] as const;
export type WayToPay = (typeof waysToPay)[number];

const kindOf: Record<WayToPay, DocumentKind> = {
  payslips: 'payslip',
  new_job: 'contract',
  self_employed: 'revenue_statement',
  support: 'other_income',
  studying: 'other_income',
};

export const PAYSLIPS = 3;

/**
 * What a document is kept as. What Gaff read wins over what they picked, so a pension statement
 * dropped in among payslips is still never shown to whoever lets the home. The other way round,
 * nothing added as support is ever taken for a work document, whatever it looked like.
 */
export function keptAs(way: WayToPay, reading: DocumentReading | null): DocumentKind {
  const expected = kindOf[way];
  if (expected === 'other_income' || !reading || reading.kind === 'not_recognised') return expected;
  return reading.kind;
}

/**
 * A reading as it's kept: support says nothing of who pays it. Whoever lets the home sees only
 * its amount, so one without an amount that can be trusted counts as not read.
 */
export function readingAs(kind: DocumentKind, reading: DocumentReading): DocumentReading | null {
  if (kind !== 'other_income') return reading;
  if (reading.kind === 'not_recognised' || reading.amountCents === null) return null;
  return { ...reading, kind, employer: null };
}

/** Three payslips, or one of anything else. Fewer can still be sent. */
export const isEnough = (kinds: readonly DocumentKind[]) =>
  kinds.some((kind) => kind !== 'payslip') || kinds.length >= PAYSLIPS;

export interface PayDocument {
  id: string;
  kind: DocumentKind;
  /** Null where it couldn't be read. */
  reading: DocumentReading | null;
  /** They typed in what it says. */
  typedIn: boolean;
}

/** Only these are made by payroll or an office, so an editing program is out of place. */
const MADE_BY_SYSTEMS: readonly DocumentKind[] = ['payslip', 'revenue_statement', 'other_income'];

/**
 * What to look at in each document, told to the renter straight away and to whoever lets the
 * home only with what the renter says about it. Counted as carefully for false alarms as for
 * catches (tests/evals/planted.ts): each one asks an honest person to explain themselves.
 */
export function lookAt(
  documents: readonly PayDocument[],
  context: { name: string; today: string },
): Map<string, DocumentFlag[]> {
  const readings = documents.map((each) => each.reading);
  const newest = newestPayslipDate(readings.filter((each) => each !== null));
  const payslip = ({ date, employer, amountCents }: DocumentReading) =>
    [date, employer, amountCents].join('|');
  return new Map(
    documents.map(({ id, kind, reading, typedIn }, i) => {
      // What they typed in is told as theirs, and there's nothing of Gaff's to check it by.
      if (typedIn) return [id, []];
      if (!reading) return [id, ['not_read']];
      const flags: DocumentFlag[] = [];
      if (reading.kind === 'not_recognised') return [id, ['kind_differs']];
      if (reading.name !== null && !namesAgree(reading.name, context.name)) {
        flags.push('name_differs');
      }
      const isOlderPayslip = kind === 'payslip' && newest !== null && reading.date !== newest;
      // Nobody is asked to explain a date they couldn't have typed in.
      const isDated = reading.date !== null || reading.taxYear !== null;
      if (isDated && !isOlderPayslip && !isRecent(kind, reading, context.today)) {
        flags.push('out_of_date');
      }
      if (reading.sumsDiffer) flags.push('figures_differ');
      if (reading.edited && MADE_BY_SYSTEMS.includes(kind)) flags.push('edited');
      const isTwice =
        kind === 'payslip' &&
        reading.date !== null &&
        readings.slice(0, i).some((each) => each !== null && payslip(each) === payslip(reading));
      if (isTwice) flags.push('same_twice');
      return [id, flags];
    }),
  );
}
