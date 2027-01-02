import { firstNameOf } from '@/domain/accounts/first-run';

/**
 * Applying for a home on the new letting side. Whoever came to see it may apply, for everyone
 * moving in with them. One household is offered the home at a time, by a person's choice, and
 * everyone else hears that day and can stay on the list (rule 1).
 */

/** The most a renter can write about why the home suits them. */
export const LONGEST_WORDS = 300;

/** Why a household hears no: someone else has it, or nobody was chosen. */
export const passedOverReasons = ['someone_else', 'none_chosen'] as const;
export type PassedOver = (typeof passedOverReasons)[number];

export interface Applicant {
  status: string;
  passedOver: PassedOver | null;
  staysOnListAt: Date | null;
}

export type ApplyingStanding =
  | { at: 'applied' }
  | { at: 'offered' }
  /** The home is offered to another household. `stays`: they've asked to hear if that changes. */
  | { at: 'someone_else'; stays: boolean }
  /** Nobody who had applied was chosen, and the home is being shown again. */
  | { at: 'none_chosen' }
  | { at: 'withdrawn' };

/**
 * Where someone stands once applying has anything to say. Null while viewings say it all.
 * `isOffered`: the home is offered to somebody now.
 */
export function applyingStanding(person: Applicant, isOffered: boolean): ApplyingStanding | null {
  switch (person.status) {
    case 'offered':
      return { at: 'offered' };
    case 'withdrawn':
    case 'declined':
      return { at: 'withdrawn' };
    case 'not_chosen':
      return person.passedOver === 'none_chosen'
        ? { at: 'none_chosen' }
        : { at: 'someone_else', stays: person.staysOnListAt !== null };
    case 'not_invited':
      return null;
    default:
      if (isOffered) return { at: 'someone_else', stays: false };
      return person.status === 'applied' ? { at: 'applied' } : null;
  }
}

/** "Ana and Luís", "Grace, Femi and Aoibh": a household, by first names. */
export function householdName(fullNames: readonly string[]): string {
  const names = fullNames.map(firstNameOf);
  return names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`;
}

/** Where someone goes back to when the home comes free again. */
export function backTo(person: { hasApplied: boolean; came: boolean }) {
  if (person.hasApplied) return 'applied' as const;
  // Nobody has said yet whether they may view, or the viewings have changed since: asked again.
  return person.came ? ('attended' as const) : ('enquired' as const);
}
