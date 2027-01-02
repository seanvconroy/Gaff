import { describe, expect, it } from 'vitest';
import { isEnough, keptAs, readingAs } from './paying';
import { askReferee, doubtsAbout, isInHousehold, readAnswers, whatTheySaid } from './references';
import { type CheckFacts, isAllBack, mayScan, nextStep, stepStates } from './steps';
import { isWorthChecking } from './worth';

const fresh: CheckFacts = {
  identity: { status: 'to_do', asksPerson: false, asksName: false },
  pay: { status: 'to_do' },
  reference: { status: 'to_do' },
};
const passed = { status: 'passed' as const, asksPerson: false, asksName: false };

describe('the three checks', () => {
  it('asks for one at a time, in order', () => {
    expect(nextStep(fresh)).toBe('identity');
    expect(nextStep({ ...fresh, identity: passed })).toBe('pay');
    const paid = { ...fresh, identity: passed, pay: { status: 'answered' as const } };
    expect(nextStep(paid)).toBe('reference');
    const asked = { ...paid, reference: { status: 'in_progress' as const } };
    expect(nextStep(asked)).toBeNull();
    expect(stepStates(asked).reference).toBe('waiting');
    expect(isAllBack(asked)).toBe(false);
    expect(isAllBack({ ...asked, reference: { status: 'answered' } })).toBe(true);
  });

  it('moves on while somebody waits to show their ID, and comes back for a name', () => {
    expect(nextStep({ ...fresh, identity: { ...fresh.identity, asksPerson: true } })).toBe('pay');
    expect(nextStep({ ...fresh, identity: { ...passed, asksName: true } })).toBe('identity');
  });

  it('gives a reference back to the renter when a referee can’t or doesn’t answer', () => {
    expect(stepStates({ ...fresh, reference: { status: 'no_answer' } }).reference).toBe('to_do');
    expect(stepStates({ ...fresh, reference: { status: 'not_needed' } }).reference).toBe('done');
  });

  it('counts somebody else paying as done', () => {
    expect(stepStates({ ...fresh, pay: { status: 'not_needed' } }).pay).toBe('done');
  });

  it('allows three scans, and none without an ID service', () => {
    expect([mayScan(0, true), mayScan(2, true), mayScan(3, true), mayScan(0, false)]).toEqual([
      true,
      true,
      false,
      false,
    ]);
  });
});

describe('showing they can pay', () => {
  const reading = {
    kind: 'other_income' as const,
    name: 'Ana Silva',
    date: '2026-12-01',
    employer: 'Anyone',
    amountCents: 28_900,
    period: 'weekly' as const,
    taxYear: null,
  };

  it('keeps support as support, wherever it was dropped, and never who pays it', () => {
    expect(keptAs('payslips', reading)).toBe('other_income');
    expect(keptAs('support', { ...reading, kind: 'payslip' })).toBe('other_income');
    expect(readingAs('other_income', reading)).toMatchObject({ employer: null });
    expect(readingAs('other_income', { ...reading, amountCents: null })).toBeNull();
    expect(readingAs('payslip', { ...reading, kind: 'payslip' })?.employer).toBe('Anyone');
  });

  it('asks for three payslips, or one of anything else', () => {
    expect(isEnough(['payslip', 'payslip'])).toBe(false);
    expect(isEnough(['payslip', 'payslip', 'payslip'])).toBe(true);
    expect(isEnough(['contract'])).toBe(true);
    expect(isEnough([])).toBe(false);
  });
});

describe('a reference', () => {
  it('asks a landlord facts, with one question they can leave', () => {
    const asked = askReferee('landlord', 'Ana');
    expect(asked.map((each) => each.name)).toEqual([
      'knows',
      'howLong',
      'paidOnTime',
      'problems',
      'ended',
      'again',
    ]);
    const answers = {
      knows: 'yes',
      howLong: '1_to_3',
      paidOnTime: 'always',
      problems: 'none',
      ended: 'they_left',
    };
    expect(readAnswers('landlord', answers)).toEqual({ ok: true, answers });
    expect(readAnswers('landlord', { knows: 'yes', paidOnTime: 'sometimes' })).toEqual({
      ok: false,
      missing: ['howLong', 'paidOnTime', 'problems', 'ended'],
    });
    expect(whatTheySaid('landlord', { ...answers, again: 'yes' })).toEqual({
      short: 'Always paid on time',
      rest: 'For 1 to 3 years. No problems. They gave notice. Would let to them again.',
      denies: false,
    });
  });

  it('ends at a no, and drops anything that wasn’t asked', () => {
    expect(readAnswers('employer', { knows: 'no', howLong: 'over_3', note: 'x' })).toEqual({
      ok: true,
      answers: { knows: 'no' },
    });
    expect(whatTheySaid('employer', { knows: 'no' })).toMatchObject({ denies: true, rest: '' });
  });

  it('notices a referee who looks like the renter', () => {
    const household = ['Ana Silva', 'Luís Costa'];
    const about = (is: 'landlord' | 'employer', name: string, email: string) =>
      doubtsAbout({ is, name, email }, household);
    expect(about('landlord', 'Orla Brennan', 'orla.brennan@gmail.com')).toEqual([]);
    expect(about('landlord', 'A. Silva', 'rentals@example.ie')).toEqual(['same_name']);
    expect(about('landlord', 'Orla Brennan', 'luis.costa84@gmail.com')).toEqual(['like_theirs']);
    expect(about('employer', 'Orla Brennan', 'orla@gmail.com')).toEqual(['personal_address']);
    expect(isInHousehold(' Ana@Example.ie', ['ana@example.ie'])).toBe(true);
  });
});

it('marks only what a person should look at twice', () => {
  const clean = {
    identity: { differs: false },
    pay: { papers: [{ flags: [], typedIn: false }] },
    reference: { said: { denies: false }, doubts: [] },
  };
  expect(Object.values(isWorthChecking).map((isWorth) => isWorth(clean))).toEqual([
    false,
    false,
    false,
  ]);
  expect(isWorthChecking.pay({ ...clean, pay: { papers: [{ flags: [], typedIn: true }] } })).toBe(
    true,
  );
  // Nobody has answered yet, so there is nothing to weigh up.
  expect(
    isWorthChecking.reference({ ...clean, reference: { said: null, doubts: ['same_name'] } }),
  ).toBe(false);
  expect(
    isWorthChecking.reference({ ...clean, reference: { said: { denies: true }, doubts: [] } }),
  ).toBe(true);
});
