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

export interface PriceChart {
  /** The line's two ends, in whole euro a month, each a multiple of €100. */
  min: number;
  max: number;
  /** What one step of a handle is worth. */
  step: number;
  /** How many homes are in each bar, left to right. The bars share the line equally. */
  bars: number[];
}

/**
 * The chart for these rents (whole euro a month), or null when there are none. The line runs
 * from the cheapest home down to the €100 to the dearest up to the €100.
 */
export function priceChart(rents: readonly number[]): PriceChart | null {
  if (rents.length === 0) return null;
  let lowest = Infinity;
  let highest = -Infinity;
  for (const rent of rents) {
    if (rent < lowest) lowest = rent;
    if (rent > highest) highest = rent;
  }
  let min = Math.floor(lowest / 100) * 100;
  let max = Math.ceil(highest / 100) * 100;
  if (max - min < LEAST_SPAN) {
    // Too narrow to choose on: widened evenly, and never below nothing.
    const spare = LEAST_SPAN - (max - min);
    min = Math.max(0, min - Math.ceil(spare / 200) * 100);
    max = min + Math.max(LEAST_SPAN, max - min);
  }
  const count = Math.min(PRICE_BARS, (max - min) / PRICE_STEP);
  const width = (max - min) / count;
  const bars = new Array<number>(count).fill(0);
  for (const rent of rents) {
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
