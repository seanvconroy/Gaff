import { describe, expect, it } from 'vitest';
import { amountTyped, readLeaseForm } from './form';

const context = { today: '2027-01-02', advertCents: 215_000, needsAccount: false };
const typed = {
  rent: '2,150',
  deposit: '€2,150',
  booking: '',
  start: '2027-03-01',
  months: '12',
  lastRent: '2,050',
  lastSetOn: '2024-03-01',
};
const wrong = (over: Record<string, string>, also: Partial<typeof context> = {}) => {
  const read = readLeaseForm({ ...typed, ...over }, { ...context, ...also });
  return read.ok ? {} : read.errors;
};

describe('Sending a lease', () => {
  it('reads amounts as people type them', () => {
    expect(amountTyped(' €2,150.50 ')).toBe(215_050);
    expect(amountTyped('about 2000')).toBeNull();
    expect(amountTyped('-5')).toBeNull();
  });

  it('takes what’s filled in as it is', () => {
    const read = readLeaseForm(typed, context);
    expect(read).toMatchObject({
      ok: true,
      form: {
        terms: { rentCents: 215_000, depositCents: 215_000, months: 12, bookingCents: 0 },
        last: { rentCents: 205_000, setOn: '2024-03-01' },
        account: null,
      },
    });
  });

  it('never takes more than the advert asked, or more than a month’s rent as a deposit', () => {
    expect(Object.keys(wrong({ rent: '2,200' }))).toEqual(['rent']);
    expect(Object.keys(wrong({ deposit: '2,151' }))).toEqual(['deposit']);
    expect(Object.keys(wrong({ booking: '9,000' }))).toEqual(['booking']);
  });

  it('asks nothing about the last rent of a home nobody had rented', () => {
    expect(wrong({ notLet: 'yes', lastRent: '', lastSetOn: '' })).toEqual({});
    expect(Object.keys(wrong({ lastRent: '', lastSetOn: '2027-02-01' }))).toEqual([
      'lastRent',
      'lastSetOn',
    ]);
  });

  it('asks where the rent goes once, and catches a mistyped IBAN', () => {
    expect(Object.keys(wrong({}, { needsAccount: true }))).toEqual(['accountName', 'iban']);
    expect(
      Object.keys(
        wrong(
          { accountName: 'Harbour Lettings', iban: 'IE29AIBK93115212345679' },
          { needsAccount: true },
        ),
      ),
    ).toEqual(['iban']);
  });

  it('won’t start one in the past', () => {
    expect(Object.keys(wrong({ start: '2027-01-01' }))).toEqual(['start']);
  });
});
