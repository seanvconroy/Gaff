'use server';

import { revalidatePath } from 'next/cache';
import { uploaded } from '@/app/_lease/upload';
import { leaseCopy } from '@/copy/lease';
import { requireMember } from '@/server/auth/member';
import { addOwnLease, blanksPlaced, removeOwnLease } from '@/server/leases/own';

export async function addOwnLeaseAction(data: FormData): Promise<string | null> {
  const member = await requireMember();
  const file = data.get('file');
  if (file instanceof File && file.type !== 'application/pdf') return leaseCopy.own.onlyPdf;
  const problem = await uploaded(data, (bytes) => addOwnLease(member, bytes));
  revalidatePath('/settings');
  revalidatePath('/settings/lease');
  return problem;
}

export async function removeOwnLeaseAction(): Promise<void> {
  await removeOwnLease(await requireMember());
  revalidatePath('/settings');
  revalidatePath('/settings/lease');
}

export async function blanksPlacedAction(): Promise<void> {
  await blanksPlaced(await requireMember());
  revalidatePath('/settings/lease');
}
