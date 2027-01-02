import { describe, expect, it } from 'vitest';
import {
  advertDeadline,
  agentKeepsUntil,
  isTurn,
  jobDue,
  keysDue,
  leaseStanding,
  lengthFor,
  leftToPayCents,
  type Party,
  signsNext,
  toPayCents,
} from './lease';

const terms = {
  rentCents: 215_000,
  depositCents: 215_000,
  startDate: '2027-03-01',
  months: 12,
  bookingCents: 0,
};
const signed = new Date('2027-02-10T10:00:00Z');
const people = (...names: Array<[string, Party, boolean]>) =>
  names.map(([name, party, has]) => ({ id: name, name, party, signedAt: has ? signed : null }));

describe('What a renter pays', () => {
  it('is the first month’s rent and the deposit, less anything paid to hold it', () => {
    expect(toPayCents(terms)).toBe(430_000);
    expect(toPayCents({ ...terms, bookingCents: 50_000 })).toBe(380_000);
    expect(leftToPayCents(terms, 200_000)).toBe(230_000);
    expect(leftToPayCents(terms, 500_000)).toBe(0);
  });
  it('is never more than two months’ rent, whatever a deposit says (rule 4)', () => {
    expect(toPayCents({ ...terms, depositCents: 900_000 })).toBe(430_000);
  });
});

describe('Who signs, and when', () => {
  it('has the renters first, in any order, and both landlords after all of them', () => {
    const all = people(
      ['Ana', 'renter', true],
      ['Luís', 'renter', false],
      ['Declan', 'landlord', false],
      ['Niamh', 'landlord', false],
    );
    expect(signsNext(all).map((each) => each.name)).toEqual(['Luís']);
    expect(isTurn(all[2]!, all)).toBe(false);
    const both = all.map((each) =>
      each.party === 'renter' ? { ...each, signedAt: signed } : each,
    );
    expect(signsNext(both).map((each) => each.name)).toEqual(['Declan', 'Niamh']);
  });
});

describe('Where a renter stands', () => {
  const lease = (over: object = {}) => ({
    receivedAt: null,
    saidPaidAt: null,
    terms,
    signers: people(['Ana', 'renter', true], ['Declan', 'landlord', true]),
    ...over,
  });
  it('goes from signing to waiting to paying to the keys', () => {
    const unsigned = people(['Ana', 'renter', false], ['Declan', 'landlord', false]);
    const half = people(['Ana', 'renter', true], ['Declan', 'landlord', false]);
    expect(leaseStanding(lease({ signers: unsigned }), 'Ana', '2027-02-10')).toEqual({
      at: 'sign',
    });
    expect(leaseStanding(lease({ signers: half }), 'Ana', '2027-02-10')).toEqual({
      at: 'signed',
      next: ['Declan'],
    });
    expect(leaseStanding(lease(), 'Ana', '2027-02-10')).toEqual({ at: 'pay' });
    expect(leaseStanding(lease({ saidPaidAt: signed }), 'Ana', '2027-02-10')).toEqual({
      at: 'said_paid',
    });
    expect(leaseStanding(lease({ receivedAt: signed }), 'Ana', '2027-02-10')).toEqual({
      at: 'keys',
      ready: false,
    });
  });
  it('never has the keys before the money, even once the day has come', () => {
    expect(keysDue({ receivedAt: null, terms }, '2027-03-05')).toBe(false);
    expect(leaseStanding(lease({ saidPaidAt: signed }), 'Ana', '2027-03-05').at).toBe('said_paid');
    expect(keysDue({ receivedAt: signed, terms }, '2027-02-28')).toBe(false);
    expect(keysDue({ receivedAt: signed, terms }, '2027-03-01')).toBe(true);
  });
});

describe('What the law gives days for', () => {
  it('counts ten working days for the advert, and a month to register', () => {
    expect(advertDeadline('2027-03-01')).toBe('2027-03-15');
    expect(advertDeadline('2027-03-06')).toBe('2027-03-19');
    expect(jobDue('register', '2027-03-01')).toBe('2027-04-01');
    expect(jobDue('notice', '2027-03-01')).toBe('2027-03-01');
  });
  it('keeps an agent’s copy for six years', () => {
    expect(agentKeepsUntil('2028-02-29')).toBe('2034-02-28');
  });
  it('starts from how long they said they’d stay', () => {
    expect(lengthFor(undefined)).toBe(12);
    expect(lengthFor(24)).toBe(24);
  });
});
