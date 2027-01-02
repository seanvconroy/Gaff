'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { makeChoice } from '@/app/_choosing/choice';
import { formValues, invalid, type FormState } from '@/lib/forms';
import { landlordVisitFrom } from '@/server/decisions/landlord-visit';

/** A landlord's own press, on their own link: recorded as theirs (rule 1). */
export async function chooseAsLandlord(
  token: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const visit = await landlordVisitFrom(token);
  if (!visit) return invalid({ form: 'This link has stopped working.' }, formValues(formData));
  const problem = await makeChoice({ visit }, visit.lettingId, formData);
  if (problem) return problem;
  revalidatePath(`/l/${token}`);
  redirect(`/l/${token}`);
}
