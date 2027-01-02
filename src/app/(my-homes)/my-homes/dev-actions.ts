'use server';

import { revalidatePath } from 'next/cache';
import { env } from '@/lib/env';
import { requireMember } from '@/server/auth/member';
import { startViewingsNow } from '@/server/dev/time';

/** Testing only (DEV_TOOLS=1): a home's viewings have just finished. */
export async function finishViewings(lettingId: string): Promise<void> {
  if (!env().DEV_TOOLS) throw new Error('Dev tools are off');
  await startViewingsNow(await requireMember(), lettingId);
  revalidatePath('/my-homes');
}
