import { MAX_SEARCH_RENT, MIN_SEARCH_RENT } from './filters';

/**
 * UX-SR-41 (Q77): the rents of the homes a search finds, as a chart to choose a price from, as
 * Airbnb and Zillow show it: bars along a line, tallest where most homes are, with a handle at
 * each end. It counts the homes that fit everything else the search asks, whatever their rent,
 * so the bars show what moving a handle would bring in. Facts about homes only: nothing is
 * counted about anyone, and no home can be told from a bar.
 */

/** A handle moves a step at a time, in euro. */
export const PRICE_STEP = 50;
/** The most bars the chart draws. */
export const PRICE_BARS = 40;
/** The least the line spans, in euro, so one home still gives a line to choose on. */
const LEAST_SPAN = 1000;
/** From this many homes, the line stops short of the few dearest. */
const MANY_HOMES = 20;
/** The share of the homes the line reaches, where there are many. */
const SHARE_ON_THE_LINE = 0.97;

export interface PriceChart {
  /** The line's two ends, in whole euro a month: the low one on a €100, the high one on a step. */
  min: number;
  max: number;
  /** What one step of a handle is worth. */
  step: number;
  /**
   * How many homes are in each bar, left to right. The bars share the line equally, each a
   * whole number of steps wide. Every home is in one: a home dearer than the line is in the last.
   */
  bars: number[];
}

/**
 * The chart for these rents (whole euro a month), or null when there are none.
 *
 * The line runs from the cheapest home, down to the €100, to the dearest, up to the €100. Where
 * there are many homes it stops at the rent 97 in 100 of them are at or under, so one very dear
 * home doesn't squeeze the rest into a corner. The homes above that are counted in the last
 * bar, and a handle at that end means no limit, so a search still finds them.
 */
export function priceChart(rents: readonly number[]): PriceChart | null {
  if (rents.length === 0) return null;
  const sorted = [...rents].sort((a, b) => a - b);
  const lowest = sorted[0]!;
  const top =
    sorted.length >= MANY_HOMES
      ? sorted[Math.ceil(sorted.length * SHARE_ON_THE_LINE) - 1]!
      : sorted[sorted.length - 1]!;
  let min = Math.floor(lowest / 100) * 100;
  let max = Math.ceil(top / 100) * 100;
  if (max - min < LEAST_SPAN) {
    // Too narrow to choose on: widened evenly, and never below nothing.
    const spare = LEAST_SPAN - (max - min);
    min = Math.max(0, min - Math.ceil(spare / 200) * 100);
    max = min + Math.max(LEAST_SPAN, max - min);
  }
  // Each bar is a whole number of steps wide, so a handle always rests between two bars.
  const width = Math.ceil((max - min) / PRICE_STEP / PRICE_BARS) * PRICE_STEP;
  const count = Math.ceil((max - min) / width);
  max = min + count * width;
  const bars = new Array<number>(count).fill(0);
  for (const rent of sorted) {
    const at = Math.min(count - 1, Math.max(0, Math.floor((rent - min) / width)));
    bars[at] = (bars[at] ?? 0) + 1;
  }
  return { min, max, step: PRICE_STEP, bars };
}

/** A price as a handle can hold it: on a step, and on the line. */
export function onTheLine(price: number, chart: Pick<PriceChart, 'min' | 'max' | 'step'>): number {
  const stepped = Math.round(price / chart.step) * chart.step;
  return Math.min(chart.max, Math.max(chart.min, stepped));
}

/**
 * Q85: a price as someone typed it, settled into one a search can hold, as Airbnb settles its
 * own. Only its digits count ("€2,400" is 2400), and a price past either end of what a search
 * can ask is brought to that end: €50 becomes the least a home is let for. Null: nothing typed.
 * Nothing typed here is ever wrong, so the boxes have no message to show.
 */
export function priceTyped(
  text: string,
  bounds: { least: number; most: number } = { least: MIN_SEARCH_RENT, most: MAX_SEARCH_RENT },
): number | null {
  const digits = text.replace(/\D/g, '').slice(0, 9);
  if (!digits) return null;
  return Math.min(bounds.most, Math.max(bounds.least, Number(digits)));
}

/**
 * Q85: the two prices together. Min is never more than Max: the one just typed gives way and
 * takes the other's price, so the box nobody is in never changes under them.
 */
export function settlePrices(
  min: number | null,
  max: number | null,
  edited: 'min' | 'max',
): { min: number | null; max: number | null } {
  if (min === null || max === null || min <= max) return { min, max };
  return edited === 'min' ? { min: max, max } : { min, max: min };
}
