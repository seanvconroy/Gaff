'use server';

import { redirect } from 'next/navigation';
import { makeChoice } from '@/app/_choosing/choice';
import { formValues, invalid, type FormState } from '@/lib/forms';
import { sendToLandlord } from '@/server/applying/landlord';
import { takeBackOffer } from '@/server/applying/offer';
import { requireMember } from '@/server/auth/member';
import { UserFacingError } from '@/server/errors';

export async function choose(
  lettingId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const problem = await makeChoice({ member: await requireMember() }, lettingId, formData);
  return problem ?? redirect('/my-homes');
}

/** "Send to Declan", with who that is where it's asked. */
export async function send(
  lettingId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const member = await requireMember();
  const values = formValues(formData);
  const typed = formData.has('name')
    ? [
        { name: values.name ?? '', email: values.email ?? '' },
        ...(formData.has('name2')
          ? [{ name: values.name2 ?? '', email: values.email2 ?? '' }]
          : []),
      ]
    : null;
  try {
    await sendToLandlord(member, lettingId, typed);
  } catch (error) {
    if (!(error instanceof UserFacingError)) throw error;
    return invalid({ [error.field ?? 'form']: error.message }, values);
  }
  redirect('/my-homes');
}

export async function takeBack(
  lettingId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const member = await requireMember();
  try {
    await takeBackOffer(member, lettingId);
  } catch (error) {
    if (!(error instanceof UserFacingError)) throw error;
    return invalid({ form: error.message }, formValues(formData));
  }
  redirect('/my-homes');
}
