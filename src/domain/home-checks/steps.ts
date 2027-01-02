import { type CheckStatus } from '@/domain/checks/checks';
import { attemptsLeft } from '@/domain/identity/attempts';

/**
 * The three checks each adult does once their household is chosen, in this order: who they are,
 * that they can pay, and somebody who knows them as a tenant. None of them refuses anybody: a
 * person reads what came back (rule 1).
 */
export const checkSteps = ['identity', 'pay', 'reference'] as const;
export type CheckStep = (typeof checkSteps)[number];

/** `waiting`: they've done their part, and it's with somebody else. */
export type StepState = 'to_do' | 'waiting' | 'done';

export interface CheckFacts {
  identity: {
    status: CheckStatus;
    /** They'd rather show it to whoever lets the home. */
    asksPerson: boolean;
    /** The name on it isn't the one they gave, and they haven't said both are theirs. */
    asksName: boolean;
  };
  pay: { status: CheckStatus };
  reference: { status: CheckStatus };
}

const isIn = (status: CheckStatus) => status === 'answered' || status === 'not_needed';

export const stepStates = ({ identity, pay, reference }: CheckFacts) =>
  ({
    identity:
      identity.status === 'passed'
        ? identity.asksName
          ? 'to_do'
          : 'done'
        : identity.asksPerson
          ? 'waiting'
          : 'to_do',
    pay: isIn(pay.status) ? 'done' : 'to_do',
    // A referee who can't or doesn't answer leaves it with them again, to name somebody else.
    reference: isIn(reference.status)
      ? 'done'
      : reference.status === 'in_progress'
        ? 'waiting'
        : 'to_do',
  }) satisfies Record<CheckStep, StepState>;

/** What an adult has to do next. Null once it's all with other people, or done. */
export function nextStep(facts: CheckFacts): CheckStep | null {
  const states = stepStates(facts);
  return checkSteps.find((step) => states[step] === 'to_do') ?? null;
}

export const isAllBack = (facts: CheckFacts) =>
  Object.values(stepStates(facts)).every((state) => state === 'done');

/** Whether they can scan their ID (again), and why it didn't work the last time. */
export const mayScan = (attempts: number, hasProvider: boolean) =>
  hasProvider && attemptsLeft({ attempts, passed: false }) > 0;

/** Anyone with something still to do is reminded, twice at most, this long after the last. */
export const REMIND_AFTER_DAYS = 2;
export const MOST_REMINDERS = 2;
