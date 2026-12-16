import { describe, expect, it } from 'vitest';
import { onTheLine, PRICE_BARS, PRICE_STEP, priceChart, priceTyped, settlePrices } from './prices';

describe('UX-SR-41, Q77: the chart of rents a price is chosen on', () => {
  it('UX-SR-41: no homes, no chart', () => {
    expect(priceChart([])).toBeNull();
  });

  it('UX-SR-41: the line runs from the cheapest home down to the €100 to the dearest up to the €100', () => {
    const chart = priceChart([1350, 1800, 1950, 2600, 2950])!;
    expect(chart).toMatchObject({ min: 1300, max: 3000, step: PRICE_STEP });
    // €1,700 in bars of €50.
    expect(chart.bars).toHaveLength(34);
    expect(chart.bars[1]).toBe(1); // €1,350 to €1,400
    expect(chart.bars[10]).toBe(1); // €1,800 to €1,850
    expect(chart.bars[33]).toBe(1); // €2,950 to €3,000
    expect(chart.bars.reduce((sum, bar) => sum + bar, 0)).toBe(5);
  });

  it('UX-SR-41: one home still gives a line to choose on, widened evenly and never below nothing', () => {
    expect(priceChart([1500])).toMatchObject({ min: 1000, max: 2000 });
    expect(priceChart([1300, 1500, 1800, 2200])).toMatchObject({ min: 1200, max: 2200 });
    expect(priceChart([150])).toMatchObject({ min: 0, max: 1000 });
  });

  it('UX-SR-41: a wide market has wider bars, each a whole number of steps, and never more than forty', () => {
    const chart = priceChart([800, 9000])!;
    expect(chart.bars.length).toBeLessThanOrEqual(PRICE_BARS);
    const width = (chart.max - chart.min) / chart.bars.length;
    expect(width % PRICE_STEP).toBe(0);
    expect(chart.max).toBeGreaterThanOrEqual(9000);
  });

  it('UX-SR-41: among many homes, one very dear home doesn’t stretch the line; it is counted in the last bar', () => {
    const many = Array.from({ length: 60 }, (_, at) => 1500 + (at % 20) * 50);
    const chart = priceChart([...many, 14_000])!;
    expect(chart).toMatchObject({ min: 1500, max: 2500 });
    expect(chart.bars.reduce((sum, bar) => sum + bar, 0)).toBe(61);
    // The three homes at €2,450, and the dear one.
    expect(chart.bars.at(-1)).toBe(4);
  });

  it('UX-SR-41: among a few homes, the line reaches the dearest', () => {
    expect(priceChart([1500, 1600, 1700, 6000])).toMatchObject({ min: 1500, max: 6000 });
  });

  it('UX-SR-41: every home is in one bar, whatever the rents', () => {
    // Made-up rents from a fixed seed, so a failure can be run again.
    let seed = 20261216;
    const next = (below: number) => {
      seed = (seed * 1103515245 + 12345) % 2147483648;
      return seed % below;
    };
    for (let run = 0; run < 300; run++) {
      const rents = Array.from({ length: 1 + next(200) }, () => 100 + next(29_900));
      const chart = priceChart(rents)!;
      const width = (chart.max - chart.min) / chart.bars.length;
      expect(chart.bars.reduce((sum, bar) => sum + bar, 0)).toBe(rents.length);
      expect(chart.bars.length).toBeLessThanOrEqual(PRICE_BARS);
      expect(Number.isInteger(width / PRICE_STEP)).toBe(true);
      expect(chart.min % 100).toBe(0);
      expect(chart.max - chart.min).toBeGreaterThanOrEqual(1000);
      expect(chart.min).toBeLessThanOrEqual(Math.min(...rents));
    }
  });

  it('UX-SR-41: a typed price is put on a step, and on the line', () => {
    const line = { min: 1300, max: 3000, step: 50 };
    expect(onTheLine(1620, line)).toBe(1600);
    expect(onTheLine(1625, line)).toBe(1650);
    expect(onTheLine(900, line)).toBe(1300);
    expect(onTheLine(4000, line)).toBe(3000);
  });
});

describe('Q85: a typed price is settled, never refused', () => {
  const bounds = { least: 100, most: 20_000 };

  it('only its digits count, and nothing typed is no price', () => {
    expect(priceTyped('2400', bounds)).toBe(2400);
    expect(priceTyped('€2,400', bounds)).toBe(2400);
    expect(priceTyped(' 2 400 ', bounds)).toBe(2400);
    expect(priceTyped('', bounds)).toBeNull();
    expect(priceTyped('abc', bounds)).toBeNull();
  });

  it('a price past either end is brought to that end', () => {
    // The ends are a search's own, unless others are given.
    expect(priceTyped('50')).toBe(100);
    expect(priceTyped('50', bounds)).toBe(100);
    expect(priceTyped('1', bounds)).toBe(100);
    expect(priceTyped('0', bounds)).toBe(100);
    expect(priceTyped('25000', bounds)).toBe(20_000);
    expect(priceTyped('999999999999', bounds)).toBe(20_000);
  });

  it('Min is never more than Max: the one just typed gives way', () => {
    expect(settlePrices(1500, 1000, 'max')).toEqual({ min: 1500, max: 1500 });
    expect(settlePrices(3000, 2400, 'min')).toEqual({ min: 2400, max: 2400 });
    // The right way round, or with one of them empty, they are left as typed.
    expect(settlePrices(1500, 2400, 'min')).toEqual({ min: 1500, max: 2400 });
    expect(settlePrices(1500, 1500, 'max')).toEqual({ min: 1500, max: 1500 });
    expect(settlePrices(null, 1000, 'max')).toEqual({ min: null, max: 1000 });
    expect(settlePrices(1500, null, 'min')).toEqual({ min: 1500, max: null });
  });
});
