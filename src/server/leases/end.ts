import { and, eq, isNull, ne } from 'drizzle-orm';
import type { Tx } from '@/db/client';
import { applications, leases, lettings } from '@/db/schema';
import type { AnsweringHome } from '@/server/answering/home';
import type { Member } from '@/server/auth/member';
import { UserFacingError } from '@/server/errors';
import { recordEvent } from '@/server/record/events';
import { closeSoonIn } from './send';
import { mayHavePaid, openLeaseIn } from './state';

/**
 * It has come to nothing before the keys. Nobody can sign the lease any more, and whatever they
 * had paid goes back in full, which is a job on the home's card until it's done. The caller
 * holds the home. True if there's money to send back.
 */
export async function endLeaseIn(
  tx: Tx,
  home: Pick<AnsweringHome, 'id'>,
  by: 'renter' | { member: Member },
  now: Date,
): Promise<boolean> {
  const open = await openLeaseIn(tx, home.id);
  if (!open) return false;
  const { lease } = open;
  if (lease.keysAt) throw new UserFacingError('They have the keys already.');
  const owesRefund = mayHavePaid(lease);
  await tx
    .update(leases)
    .set({ status: 'ended', endedAt: now, deleteAfter: null })
    .where(eq(leases.id, lease.id));
  await closeSoonIn(tx, lease);
  if (lease.receivedAt) {
    // It isn't let after all, so nobody's details are due to go on that account.
    await tx.update(lettings).set({ letAt: null }).where(eq(lettings.id, home.id));
    await tx
      .update(applications)
      .set({ deleteAfter: null })
      .where(
        and(
          eq(applications.lettingId, home.id),
          ne(applications.id, lease.applicationId),
          isNull(applications.personalDataDeletedAt),
        ),
      );
  }
  await recordEvent(tx, {
    organisationId: lease.organisationId,
    lettingId: lease.lettingId,
    actor:
      by === 'renter'
        ? { type: 'renter', applicationId: lease.applicationId }
        : { type: 'person', userId: by.member.userId },
    type: 'lease.ended',
    subject: { type: 'lease', id: lease.id },
    data: { leaseId: lease.id, owesRefund },
  });
  return owesRefund;
}
