import { publishedIndex } from './price-index';

/**
 * The most the rent can be at the start of a new tenancy (Residential Tenancies Act 2004,
 * section 19, as amended from 1 March 2026). It can't pass the last rent by more than 2% of it
 * for each year since that was set, with part of a year counted in proportion, nor by more than
 * prices have risen in that time, whichever is lower. The cap doesn't apply to the first rent of
 * a new tenancy when the last one ended in certain ways, or nobody has rented the home for two
 * years. A solicitor confirms this table before launch (docs/launch-checklist.md).
 */
export const RENT_RULES = 'ie-2026-03-v2';
const A_YEAR = 0.02;

/** How the last tenancy ended, asked only where the rent is over the cap. */
export const lastEndings = ['left', 'breach', 'unsuitable', 'changed', 'other'] as const;
export type LastEnding = (typeof lastEndings)[number];

/** The endings after which the cap doesn't apply. */
export const isFree = (ending: LastEnding | null) => ending !== null && ending !== 'other';

/** The CPI for a month, "2026-11". Null where it isn't known. */
export type PriceIndex = (month: string) => number | null;

/** What Gaff starts with, and whatever has been read from the CSO since. */
export const priceIndex =
  (since: ReadonlyMap<string, number> = new Map()): PriceIndex =>
  (month) => {
    const [year, at] = month.split('-').map(Number) as [number, number];
    return since.get(month) ?? publishedIndex[year]?.[at - 1] ?? null;
  };

const monthOf = (date: string, back = 0) => {
  const [year, month] = date.split('-').map(Number) as [number, number];
  return new Date(Date.UTC(year, month - 1 - back, 1)).toISOString().slice(0, 7);
};

/** The CPI moved to the month before a rent is set from this day on. */
const SINCE = '2026-03-01';

/** The first month of these that is known. A new month's number comes out part of the way on. */
const firstKnown = (index: PriceIndex, months: readonly string[]) => {
  for (const month of months) {
    const number = index(month);
    if (number !== null) return number;
  }
  return null;
};

/** Years from one day to another, with what's over as a part of the year it's in. */
function yearsBetween(from: string, to: string): number {
  const on = (years: number) => {
    const [year, month, day] = from.split('-').map(Number) as [number, number, number];
    return Date.UTC(year + years, month - 1, day);
  };
  const end = Date.parse(`${to}T00:00:00Z`);
  let years = Number(to.slice(0, 4)) - Number(from.slice(0, 4));
  if (on(years) > end) years -= 1;
  return Math.max(0, years + (end - on(years)) / (on(years + 1) - on(years)));
}

/** The most the rent can be, in cents, while the cap applies. */
export function mostRentCents(
  last: { rentCents: number; setOn: string },
  today: string,
  index: PriceIndex,
): number {
  const yearly = A_YEAR * yearsBetween(last.setOn, today);
  const now = firstKnown(index, [monthOf(today, 1), monthOf(today, 2), monthOf(today, 3)]);
  const then = firstKnown(
    index,
    last.setOn < SINCE
      ? [monthOf(last.setOn)]
      : [monthOf(last.setOn, 1), monthOf(last.setOn, 2), monthOf(last.setOn, 3)],
  );
  // Before the numbers Gaff has, 2% a year alone is the most it can be.
  const prices = now !== null && then !== null ? Math.max(0, now / then - 1) : Infinity;
  const rise = last.rentCents * Math.min(yearly, prices);
  // A hair over a whole cent is how a computer holds a sum, not a rent.
  return Math.floor(last.rentCents + rise + 1e-6);
}

/** What's known of the last letting: nobody in two years, or what they paid and since when. */
export type LastRent = { rentCents: number; setOn: string } | null;

export type RentAsked =
  | { ok: true; basis: 'not_let' | 'within' | 'free' }
  /** Over the cap. `ask`: how the last tenancy ended would settle it, and hasn't been said. */
  | { ok: false; mostCents: number; ask: boolean };

/** Whether a rent can be asked, given the last one. */
export function rentAsked(
  rentCents: number,
  last: LastRent,
  ending: LastEnding | null,
  today: string,
  index: PriceIndex,
): RentAsked {
  if (!last) return { ok: true, basis: 'not_let' };
  const mostCents = mostRentCents(last, today, index);
  if (rentCents <= mostCents) return { ok: true, basis: 'within' };
  return isFree(ending) ? { ok: true, basis: 'free' } : { ok: false, mostCents, ask: !ending };
}
