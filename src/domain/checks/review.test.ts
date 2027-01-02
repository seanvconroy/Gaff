import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { allChecksBack, checkLine, inCheckOrder, waitingTooLong, type CheckView } from './review';

const check = (overrides: Partial<CheckView>): CheckView => ({
  id: 'c1',
  kind: 'identity',
  status: 'to_do',
  reason: null,
  refereeName: null,
  requestedAt: null,
  createdAt: null,
  ...overrides,
});
const now = new Date('2026-11-17T12:00:00Z');
const daysAgo = (days: number) => new Date(now.getTime() - days * 86_400_000);

// A date in another year is written with its year, so these hold the clock in theirs.
beforeAll(() => {
  vi.useFakeTimers({ toFake: ['Date'], now });
});
afterAll(() => {
  vi.useRealTimers();
});

describe('UX-DC-10: each check in words', () => {
  it('says what was found, never a verdict', () => {
    expect(checkLine(check({ status: 'passed', verifiedName: 'Aoife Byrne' }))).toEqual({
      label: 'ID',
      text: 'Verified: Aoife Byrne.',
      tone: 'success',
      needsALook: false,
    });
    // BA-16 (P44): work and income are documents shared, never a figure against the rule.
    const shared = check({
      kind: 'income',
      status: 'answered',
      documentsSharedAt: new Date('2026-11-06T12:00:00Z'),
      documentsToLookAt: 0,
    });
    expect(checkLine(shared)).toMatchObject({
      label: 'Work and income',
      text: 'Documents shared on Friday 6 November.',
      tone: 'success',
    });
    expect(checkLine(shared).text).not.toMatch(/times the rent|rule|pass/);
    expect(
      checkLine(
        check({
          kind: 'landlord_reference',
          status: 'answered',
          refereeName: 'Mary Kelly',
          summary: 'Rented from them. Rent always on time.',
        }),
      ),
    ).toMatchObject({
      label: 'Previous landlord',
      text: 'Mary Kelly answered. Rented from them. Rent always on time.',
    });
  });

  it('UX-DC-12: a check that didn’t pass is a warning with a plain reason, never danger', () => {
    for (const view of [
      check({ status: 'not_passed', reason: 'face_mismatch' }),
      check({
        kind: 'income',
        status: 'answered',
        documentsSharedAt: new Date('2026-11-06T12:00:00Z'),
        documentsToLookAt: 2,
      }),
      check({ kind: 'landlord_reference', status: 'no_answer', refereeName: 'Mary Kelly' }),
      check({ kind: 'landlord_reference', status: 'no_answer', reason: 'cant_give' }),
    ]) {
      const line = checkLine(view);
      expect(line.tone).toBe('warning');
      expect(line.needsALook).toBe(true);
    }
    expect(checkLine(check({ status: 'not_passed', reason: 'face_mismatch' })).text).toBe(
      'Not confirmed: the selfie didn’t match the ID.',
    );
  });

  it('puts ID first, then income, then the references', () => {
    expect(
      inCheckOrder([
        check({ kind: 'employer_reference' }),
        check({ kind: 'income' }),
        check({ kind: 'identity' }),
        check({ kind: 'landlord_reference' }),
      ]).map((c) => c.kind),
    ).toEqual(['identity', 'income', 'landlord_reference', 'employer_reference']);
  });
});

describe('UX-DC-13: a check waiting more than three days', () => {
  it('says who it waits on: the renter, to start or finish it', () => {
    expect(waitingTooLong(check({ status: 'to_do', createdAt: daysAgo(4) }), now)).toEqual({
      who: 'renter',
    });
    expect(
      waitingTooLong(
        check({ kind: 'income', status: 'in_progress', requestedAt: daysAgo(5) }),
        now,
      ),
    ).toEqual({ who: 'renter' });
  });

  it('or the referee, by name', () => {
    expect(
      waitingTooLong(
        check({
          kind: 'landlord_reference',
          status: 'in_progress',
          refereeName: 'Mary Kelly',
          requestedAt: daysAgo(3.5),
        }),
        now,
      ),
    ).toEqual({ who: 'referee', name: 'Mary Kelly' });
  });

  it('offers nothing for three days, nor for a check that is back', () => {
    expect(waitingTooLong(check({ status: 'to_do', createdAt: daysAgo(3) }), now)).toBeNull();
    expect(waitingTooLong(check({ status: 'passed', createdAt: daysAgo(9) }), now)).toBeNull();
  });
});

describe('UX-DC-11: the checks are back', () => {
  it('once every check has ended, whatever it found', () => {
    expect(allChecksBack([{ status: 'passed' }, { status: 'no_answer' }])).toBe(true);
    expect(allChecksBack([{ status: 'passed' }, { status: 'in_progress' }])).toBe(false);
    expect(allChecksBack([])).toBe(false);
  });
});
