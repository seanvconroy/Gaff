'use server';

import { formValues, invalid, type FormState } from '@/lib/forms';
import { applyForHome, sayTogether, stayOnList, withdraw } from '@/server/applying/apply';
import { UserFacingError } from '@/server/errors';
import { toRenterPage } from './back';

/** "Apply", with everyone moving in and a few words. */
export async function applyAction(
  token: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const emails = formData.getAll('email').map(String);
  const others = formData
    .getAll('fullName')
    .map((fullName, i) => ({ fullName: String(fullName), email: emails[i] ?? '' }));
  try {
    await applyForHome(token, { others, words: String(formData.get('words') ?? '') });
  } catch (error) {
    if (!(error instanceof UserFacingError)) throw error;
    return invalid({ form: error.message }, formValues(formData));
  }
  return toRenterPage(token);
}

export async function stayAction(token: string): Promise<void> {
  await stayOnList(token);
  toRenterPage(token);
}

export async function withdrawAction(token: string): Promise<void> {
  await withdraw(token);
  toRenterPage(token);
}

/** "Are you moving in with Ana?" */
export async function togetherAction(token: string, isTogether: boolean): Promise<void> {
  toRenterPage(await sayTogether(token, isTogether));
}
