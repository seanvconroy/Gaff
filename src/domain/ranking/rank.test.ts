import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { rank, reasonFor, type Candidate } from './rank';

const now = new Date('2026-11-05T12:00:00Z');
const criteria = { moveInBy: '2026-12-01', maxOccupants: 3, noPets: true };
const at = (iso: string) => new Date(iso);

function candidate(id: string, enquiredAt: string, answers: Candidate['answers']): Candidate {
  return { id, enquiredAt: at(enquiredAt), answers, answered: answers !== null };
}

// A date in another year is written with its year, so these hold the clock in theirs.
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'], now });
});
afterAll(() => {
  vi.useRealTimers();
});

describe('R10: ranking against the criteria, then by enquiry time (ADR-0008)', () => {
  const people = [
    candidate('late-all-met', '2026-11-04T10:00:00Z', {
      moveInDate: '2026-11-20',
      occupants: 2,
      hasPets: false,
    }),
    candidate('early-all-met', '2026-11-04T09:12:00Z', {
      moveInDate: '2026-12-01',
      occupants: 3,
      hasPets: false,
    }),
    candidate('pets', '2026-11-04T08:00:00Z', {
      moveInDate: '2026-11-15',
      occupants: 1,
      hasPets: true,
    }),
    candidate('not-answered', '2026-11-04T07:00:00Z', null),
    candidate('two-misses', '2026-11-04T06:00:00Z', {
      moveInDate: '2027-01-10',
      occupants: 5,
      hasPets: false,
    }),
  ];

  it('puts those meeting most criteria first, earliest enquiry first among equals', () => {
    expect(rank(criteria, people).map((r) => r.id)).toEqual([
      'early-all-met',
      'late-all-met',
      'pets',
      'two-misses',
      'not-answered',
    ]);
  });

  it('puts people who haven’t answered after everyone who has, in enquiry order (Q10)', () => {
    const ranked = rank(criteria, [
      candidate('b', '2026-11-04T09:00:00Z', null),
      candidate('a', '2026-11-04T08:00:00Z', null),
      candidate('answered-badly', '2026-11-04T10:00:00Z', {
        moveInDate: '2027-02-01',
        occupants: 9,
        hasPets: true,
      }),
    ]);
    expect(ranked.map((r) => r.id)).toEqual(['answered-badly', 'a', 'b']);
  });

  it('ranks only by enquiry time when there are no criteria', () => {
    const ranked = rank({ noPets: false }, [
      candidate('second', '2026-11-04T09:00:00Z', null),
      candidate('first', '2026-11-04T08:00:00Z', null),
    ]);
    expect(ranked.map((r) => [r.id, r.position])).toEqual([
      ['first', 1],
      ['second', 2],
    ]);
  });

  it('gives the same result whatever order people arrive in', () => {
    const forwards = rank(criteria, people).map((r) => r.id);
    const backwards = rank(criteria, [...people].reverse()).map((r) => r.id);
    expect(backwards).toEqual(forwards);
  });

  it('explains every position in plain words', () => {
    const ranked = rank(criteria, people);
    expect(ranked.map((r) => reasonFor(r, criteria, now))).toEqual([
      'Meets all 3 criteria. Enquired Wednesday 4 November, 9:12am.',
      'Meets all 3 criteria. Enquired Wednesday 4 November, 10am.',
      'Meets 2 of 3 criteria (has pets). Enquired Wednesday 4 November, 8am.',
      'Meets 1 of 3 criteria (can’t move in by Tuesday 1 December, more than 3 people). Enquired Wednesday 4 November, 6am.',
      'Hasn’t answered the questions yet. Enquired Wednesday 4 November, 7am.',
    ]);
  });
});

describe('Q84: a shortest stay of 3 or 9 months', () => {
  const [under, year] = [
    candidate('a', '2026-11-01T10:00:00Z', { stayMonths: 9 }),
    candidate('b', '2026-11-01T11:00:00Z', { stayMonths: 12 }),
  ];
  // "Under a year", as it was kept before a lister could ask for 9 months.
  const older = candidate('c', '2026-11-01T12:00:00Z', { stayMonths: 6 });
  const stayOf = (minStayMonths: 3 | 9 | 12) =>
    rank({ noPets: false, minStayMonths }, [under, year, older]).map((each) => [
      each.id,
      each.notMet.includes('stay') ? 'not_met' : 'met',
    ]);

  it('Q84: "Under a year" is never counted against someone who might stay 9 months', () => {
    expect(stayOf(3)).toEqual([
      ['a', 'met'],
      ['b', 'met'],
      ['c', 'met'],
    ]);
    expect(stayOf(9)).toEqual([
      ['a', 'met'],
      ['b', 'met'],
      ['c', 'met'],
    ]);
  });

  it('Q84: and still doesn’t meet a year', () => {
    expect(stayOf(12)).toEqual([
      ['b', 'met'],
      ['a', 'not_met'],
      ['c', 'not_met'],
    ]);
  });
});
