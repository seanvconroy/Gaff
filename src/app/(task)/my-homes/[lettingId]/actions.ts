'use server';

import { redirect } from 'next/navigation';
import { formValues } from '@/lib/forms';
import { requireMember } from '@/server/auth/member';
import { UserFacingError } from '@/server/errors';
import { saveHomeDetails } from '@/server/home-cards/details';

/** "Done": photos were kept as each was added, and this keeps the rest. */
export async function saveDetails(lettingId: string, formData: FormData): Promise<void> {
  const member = await requireMember();
  try {
    await saveHomeDetails(member, lettingId, formValues(formData));
  } catch (error) {
    // The home has gone, or they no longer look after it: their homes show that.
    if (!(error instanceof UserFacingError)) throw error;
  }
  redirect('/my-homes');
}
