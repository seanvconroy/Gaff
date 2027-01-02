'use server';

import { revalidatePath } from 'next/cache';
import type { Signed } from '@/app/_lease/SignLease';
import { signedOr } from '@/app/_lease/signed';
import { checksOpen } from '@/server/home-checks/gate';
import { sayPaid, sayRang } from '@/server/leases/money';
import { renterLeaseFor } from '@/server/leases/pages';
import { settleLease, signAsRenter } from '@/server/leases/sign';
import { toRenterPage } from './back';

/**
 * What a renter does about their lease. As with their checks, a link alone does nothing: the
 * code from their own inbox, or being signed in with it, comes first.
 */
async function onlyOpen(token: string): Promise<void> {
  if (!(await checksOpen(token))) toRenterPage(token, '/lease');
}

export async function signAction(token: string, leaseId: string): Promise<Signed> {
  await onlyOpen(token);
  const signed = await signedOr(() => signAsRenter(token, leaseId));
  revalidatePath(`/r/${token}`);
  return signed;
}

/** Their form says it's done: who has signed is read from the signing service itself. */
export async function settleAction(token: string): Promise<void> {
  await onlyOpen(token);
  const page = await renterLeaseFor(token);
  if (page) {
    await settleLease({ organisationId: page.home.organisationId, leaseId: page.lease.id });
  }
  revalidatePath(`/r/${token}`);
}

export async function paidAction(token: string, leaseId: string): Promise<void> {
  await onlyOpen(token);
  await sayPaid(token, leaseId);
  toRenterPage(token, '/lease');
}

export async function rangAction(token: string, leaseId: string): Promise<void> {
  await onlyOpen(token);
  await sayRang(token, leaseId);
  toRenterPage(token, '/lease');
}
