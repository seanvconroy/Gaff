import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import type { Tx } from '@/db/client';
import { leaseFiles, leases, leaseSigners } from '@/db/schema';
import type { LeaseFileKind } from '@/db/schema/leases';
import { toPayCents } from '@/domain/leases/lease';

export type Lease = typeof leases.$inferSelect;
export type LeaseSigner = typeof leaseSigners.$inferSelect;

export interface OpenLease {
  lease: Lease;
  /** In the order they're on it: the renters, then whoever signs for the home. */
  signers: LeaseSigner[];
}

const signersIn = (tx: Tx, leaseId: string) =>
  tx
    .select()
    .from(leaseSigners)
    .where(eq(leaseSigners.leaseId, leaseId))
    .orderBy(asc(leaseSigners.position));

/** The lease a home has now: out to sign, or signed. */
export async function openLeaseIn(tx: Tx, lettingId: string): Promise<OpenLease | null> {
  const [lease] = await tx
    .select()
    .from(leases)
    .where(and(eq(leases.lettingId, lettingId), inArray(leases.status, ['out', 'signed'])));
  return lease ? { lease, signers: await signersIn(tx, lease.id) } : null;
}

export async function leaseByIdIn(tx: Tx, leaseId: string): Promise<OpenLease | null> {
  const [lease] = await tx.select().from(leases).where(eq(leases.id, leaseId));
  return lease ? { lease, signers: await signersIn(tx, lease.id) } : null;
}

/** One that came to nothing with money still to go back. */
export async function owedBackIn(tx: Tx, lettingId: string): Promise<Lease | null> {
  const ended = await tx
    .select()
    .from(leases)
    .where(and(eq(leases.lettingId, lettingId), eq(leases.status, 'ended')))
    .orderBy(desc(leases.endedAt));
  return ended.find((lease) => lease.refundedAt === null && mayHavePaid(lease)) ?? null;
}

/** What they've paid, as far as anyone knows, with what they paid to hold it. */
export const paidCents = (lease: Lease) =>
  (lease.receivedAt ? toPayCents(lease.terms) : lease.arrivedCents) + lease.terms.bookingCents;

export const mayHavePaid = (lease: Lease) => paidCents(lease) > 0 || lease.saidPaidAt !== null;

export async function filesIn(tx: Tx, leaseId: string) {
  return tx.select().from(leaseFiles).where(eq(leaseFiles.leaseId, leaseId));
}

export const hasFile = (files: ReadonlyArray<{ kind: LeaseFileKind }>, ...kinds: LeaseFileKind[]) =>
  kinds.every((kind) => files.some((file) => file.kind === kind));
