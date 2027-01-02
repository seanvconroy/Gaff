'use server';

import { revalidatePath } from 'next/cache';
import type { Signed } from '@/app/_lease/SignLease';
import { signedOr } from '@/app/_lease/signed';
import { leaseCopy } from '@/copy/lease';
import { landlordLeaseFor, landlordLeaseOpen } from '@/server/leases/pages';
import { settleLease, signForHome } from '@/server/leases/sign';

/** A landlord's own press, past the code from their own inbox: recorded as theirs (rule 1). */
export async function signAction(token: string, leaseId: string): Promise<Signed> {
  const page = await landlordLeaseFor(token);
  if (!page || !(await landlordLeaseOpen(token, page.email))) {
    return { problem: leaseCopy.sign.codeAgain };
  }
  const signed = await signedOr(() => signForHome({ visit: page.visit }, leaseId));
  revalidatePath(`/l/${token}`);
  return signed;
}

export async function settleAction(token: string): Promise<void> {
  const page = await landlordLeaseFor(token);
  if (!page || !(await landlordLeaseOpen(token, page.email))) return;
  await settleLease({ organisationId: page.home.organisationId, leaseId: page.lease.id });
  revalidatePath(`/l/${token}`);
}
