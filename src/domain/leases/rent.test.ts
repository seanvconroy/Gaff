import { describe, expect, it } from 'vitest';
import { mostRentCents, priceIndex, rentAsked } from './rent';

const index = priceIndex();
const today = '2027-01-02';

describe('The most a new rent can be', () => {
  it('is 2% of the last rent for each year, and not 2% on top of 2%', () => {
    // Prices rose by more than this, so 2% is the lower.
    expect(mostRentCents({ rentCents: 200_000, setOn: '2022-01-02' }, today, index)).toBe(220_000);
  });

  it('counts part of a year in proportion', () => {
    const flat = priceIndex(new Map([['2026-07', 100]]));
    const most = mostRentCents({ rentCents: 200_000, setOn: '2026-07-04' }, today, (month) =>
      month === '2026-06' ? 100 : month === '2026-12' ? 200 : flat(month),
    );
    // 182 days of 365.
    expect(most).toBe(200_000 + Math.floor((4000 * 182) / 365));
  });

  it('is what prices have risen by, where that’s lower', () => {
    const most = mostRentCents({ rentCents: 200_000, setOn: '2026-01-02' }, today, (month) =>
      month === '2026-01' ? 100 : 101,
    );
    expect(most).toBe(202_000);
  });

  it('is the last rent where prices have fallen', () => {
    const most = mostRentCents({ rentCents: 200_000, setOn: '2026-01-02' }, today, (month) =>
      month === '2026-01' ? 100 : 99,
    );
    expect(most).toBe(200_000);
  });

  it('reads the month before, and the one before that until it’s published', () => {
    const asked: string[] = [];
    mostRentCents({ rentCents: 200_000, setOn: '2026-04-10' }, today, (month) => {
      asked.push(month);
      return month === '2026-12' ? null : 100;
    });
    expect(asked).toEqual(['2026-12', '2026-11', '2026-03']);
  });

  it('is 2% a year alone for a rent set before the numbers begin', () => {
    expect(mostRentCents({ rentCents: 100_000, setOn: '2007-01-02' }, today, index)).toBe(140_000);
  });

  it('allows nothing more for a rent set today', () => {
    expect(mostRentCents({ rentCents: 200_000, setOn: today }, today, index)).toBe(200_000);
  });
});

describe('Whether a rent can be asked', () => {
  const last = { rentCents: 200_000, setOn: '2024-01-02' };
  it('asks nothing more of one within the cap, or of a home nobody has rented', () => {
    expect(rentAsked(205_000, last, null, today, index)).toEqual({ ok: true, basis: 'within' });
    expect(rentAsked(900_000, null, null, today, index)).toEqual({ ok: true, basis: 'not_let' });
  });
  it('asks how the last tenancy ended only where it’s over', () => {
    expect(rentAsked(250_000, last, null, today, index)).toMatchObject({ ok: false, ask: true });
    expect(rentAsked(250_000, last, 'left', today, index)).toEqual({ ok: true, basis: 'free' });
    expect(rentAsked(250_000, last, 'other', today, index)).toMatchObject({
      ok: false,
      ask: false,
    });
  });
});
