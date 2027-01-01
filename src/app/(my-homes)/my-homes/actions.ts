'use server';

import { revalidatePath } from 'next/cache';
import { requireMember } from '@/server/auth/member';
import { UserFacingError } from '@/server/errors';
import { setAnswering } from '@/server/home-cards/cards';

/** "Switch on", "Switch off" or "Not now" on a home's card. */
export async function answer(lettingId: string, formData: FormData): Promise<void> {
  const member = await requireMember();
  try {
    await setAnswering(member, lettingId, formData.get('answering') === 'on' ? 'on' : 'off');
  } catch (error) {
    // The home has gone, or they no longer look after it: the screen, read again, shows that.
    if (!(error instanceof UserFacingError)) throw error;
  }
  revalidatePath('/my-homes');
}
