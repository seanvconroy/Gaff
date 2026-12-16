'use server';

import { revalidatePath } from 'next/cache';
import { savedCopy } from '@/copy/saved';
import { filtersFromParams } from '@/domain/search/filters';
import { formValues, invalid, type FormState } from '@/lib/forms';
import { currentUser } from '@/server/auth/member';
import { removeSavedHome, saveHome } from '@/server/saved/homes';
import { changeSavedSearch, saveSearchByEmail, saveSearchFor } from '@/server/saved/searches';

/**
 * The heart and "Save search" (WP-23; UX-SR-6, UX-SR-9, UX-SR-10, UX-SR-32, UX-SR-36). A search
 * arrives as its address's query (`where=greystones&beds=2`), read back by search's own rule, so
 * only the chips' values can ever reach a saved search: never a sentence.
 */

/** The heart, signed in: saves the home, or takes it off Saved. Returns whether it's saved. */
export async function setHomeSavedAction(ref: string, saved: boolean): Promise<boolean> {
  const user = await currentUser();
  if (!user) return false;
  if (saved) {
    const done = await saveHome(user.id, ref);
    revalidatePath('/saved');
    return done;
  }
  await removeSavedHome(user.id, ref);
  revalidatePath('/saved');
  return false;
}

const searchOf = (query: string) =>
  filtersFromParams(Object.fromEntries(new URLSearchParams(query)));

/** What the "Save search" sheet shows after a send: field errors, or what was done. */
export type SaveSearchState = FormState & {
  /** Signed in: it is saved, it was saved already, or the search they opened took these filters. */
  done?: 'saved' | 'already' | 'updated';
  /** With emails for it, or kept silently. */
  emails?: boolean;
  /** Signed out: the address the one email went to. */
  sentTo?: string;
};

/**
 * UX-SR-32, UX-SR-36: the "Save search" sheet's one action. Signed in, the search is kept on
 * their profile at once, emailing as often as they chose; or, where they opened a saved search
 * and changed it, that search takes the new filters (`replace` is its id). Signed out, an email
 * address and how often, and nothing more (UX-SR-10).
 */
export async function saveSearchAction(
  query: string,
  replace: string | null,
  _state: SaveSearchState,
  formData: FormData,
): Promise<SaveSearchState> {
  const values = formValues(formData);
  const user = await currentUser();
  const at = { attempt: Date.now() };
  if (!user) {
    const result = await saveSearchByEmail(values.email, searchOf(query), {
      frequency: values.frequency,
    });
    if (result.ok) return { sentTo: values.email!.trim(), ...at };
    if (result.reason === 'email') return invalid({ email: savedCopy.alert.emailProblem }, values);
    if (result.reason === 'too_many') return invalid({ email: savedCopy.alert.tooMany }, values);
    return invalid({ email: savedCopy.alert.failed }, values);
  }
  if (replace !== null) {
    const changed = await changeSavedSearch(user.id, replace, searchOf(query));
    revalidatePath('/saved');
    revalidatePath('/profile');
    if (changed.ok) return { done: 'updated', emails: true, ...at };
    if (changed.reason === 'already') return { done: 'already', emails: true, ...at };
    if (changed.reason !== 'not_found') return invalid({ form: savedCopy.alert.failed }, values);
    // The search they opened has been removed since: this one is saved as a new search.
  }
  const result = await saveSearchFor(user.id, searchOf(query), { frequency: values.frequency });
  revalidatePath('/saved');
  revalidatePath('/profile');
  if (result.ok) {
    return {
      done: result.kind === 'already' ? 'already' : 'saved',
      emails: values.frequency !== 'off',
      ...at,
    };
  }
  return invalid(
    { form: result.reason === 'too_many' ? savedCopy.alert.tooManySaved : savedCopy.alert.failed },
    values,
  );
}
