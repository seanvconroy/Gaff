import { and, eq, isNotNull, isNull, ne } from 'drizzle-orm';
import {
  accountChangedLetter,
  LEASE_LETTERS_VERSION,
  letToAnotherLetter,
  moneyInLetter,
} from '@/copy/templates/lease-letters';
import { type Tx, withOrg } from '@/db/client';
import { applications, leases, lettings } from '@/db/schema';
import { agentKeepsUntil, keysDue, pageKeptUntil, toPayCents } from '@/domain/leases/lease';
import { deletionDateAfterClosing } from '@/domain/retention/retention';
import { rtbDeadline } from '@/domain/tenancy/tenancy';
import { env } from '@/lib/env';
import { irishInstant, irishToday } from '@/lib/format';
import { type AnsweringHome, answeringHomeIn } from '@/server/answering/home';
import { onTheirPage } from '@/server/applying/apply';
import { sendApplyingLetterIn } from '@/server/applying/letters';
import type { Member } from '@/server/auth/member';
import { UserFacingError } from '@/server/errors';
import { lockHomeIn } from '@/server/home-viewings/state';
import { enqueue } from '@/server/jobs/enqueue';
import { recordEvent } from '@/server/record/events';
import { assertMayActOn } from '@/server/team/permissions';
import { isId, noHome } from './send';
import { type Lease, leaseByIdIn, openLeaseIn, owedBackIn } from './state';

type Step = 'said_paid' | 'not_yet' | 'part' | 'received' | 'refunded' | 'account_checked';

const logStep = (tx: Tx, lease: Lease, step: Step, member: Member | null) =>
  recordEvent(tx, {
    organisationId: lease.organisationId,
    lettingId: lease.lettingId,
    actor: member
      ? { type: 'person', userId: member.userId }
      : { type: 'renter', applicationId: lease.applicationId },
    type: 'lease.payment',
    subject: { type: 'lease', id: lease.id },
    data: { leaseId: lease.id, step },
  });

/** A renter on their own page, once everyone has signed and until the money is in. */
async function whilePaying(
  token: string,
  leaseId: string,
  act: (tx: Tx, lease: Lease) => Promise<void>,
): Promise<void> {
  await onTheirPage(token, async (tx, { application, home }) => {
    const open = await openLeaseIn(tx, home.id);
    if (open?.lease.id !== leaseId || open.lease.applicationId !== application.id) return;
    if (open.lease.status === 'signed' && !open.lease.receivedAt) await act(tx, open.lease);
  });
}

/** "I've paid". It opens nothing by itself: whoever lets the home looks for the money. */
export const sayPaid = (token: string, leaseId: string, now = new Date()): Promise<void> =>
  whilePaying(token, leaseId, async (tx, lease) => {
    if (lease.saidPaidAt) return;
    await tx
      .update(leases)
      .set({ saidPaidAt: now, askAgainOn: null })
      .where(eq(leases.id, lease.id));
    await logStep(tx, lease, 'said_paid', null);
  });

/** They've rung about an account that changed, so it's shown to them again. */
export const sayRang = (token: string, leaseId: string, now = new Date()): Promise<void> =>
  whilePaying(token, leaseId, async (tx, lease) => {
    await tx.update(leases).set({ accountCheckedAt: now }).where(eq(leases.id, lease.id));
    await logStep(tx, lease, 'account_checked', null);
  });

async function leaseToSettle(tx: Tx, member: Member, lettingId: string, leaseId: string) {
  if (!isId(lettingId) || !isId(leaseId)) throw noHome();
  await lockHomeIn(tx, lettingId);
  await assertMayActOn(tx, member, lettingId, 'any');
  const found = await leaseByIdIn(tx, leaseId);
  if (found?.lease.lettingId !== lettingId) throw noHome();
  return found.lease;
}

/** "Yes, it's in": the home is theirs. Nothing but this opens the keys. */
export async function confirmMoney(
  member: Member,
  lettingId: string,
  leaseId: string,
  now = new Date(),
): Promise<void> {
  await withOrg(member.organisationId, async (tx) => {
    const lease = await leaseToSettle(tx, member, lettingId, leaseId);
    if (lease.receivedAt) return;
    if (lease.status !== 'signed') {
      throw new UserFacingError('Everyone has to sign the lease first.');
    }
    await moneyIsInIn(tx, member, lease, now);
  });
}

/** "Not yet", with what has arrived so far if some of it has. Asked again tomorrow. */
export async function moneyNotYet(
  member: Member,
  lettingId: string,
  leaseId: string,
  arrivedCents: number | null,
  now = new Date(),
): Promise<void> {
  await withOrg(member.organisationId, async (tx) => {
    const lease = await leaseToSettle(tx, member, lettingId, leaseId);
    if (lease.receivedAt || lease.status !== 'signed') return;
    if (arrivedCents !== null && arrivedCents >= toPayCents(lease.terms)) {
      await moneyIsInIn(tx, member, lease, now);
      return;
    }
    const tomorrow = irishToday(new Date(now.getTime() + 86_400_000));
    await tx
      .update(leases)
      .set({ askAgainOn: tomorrow, ...(arrivedCents !== null ? { arrivedCents } : {}) })
      .where(eq(leases.id, lease.id));
    await logStep(tx, lease, arrivedCents === null ? 'not_yet' : 'part', member);
  });
}

async function moneyIsInIn(tx: Tx, member: Member, lease: Lease, now: Date): Promise<void> {
  const { organisationId, lettingId, applicationId, terms } = lease;
  const today = irishToday(now);
  const from = terms.startDate > today ? terms.startDate : today;
  const home = (await answeringHomeIn(tx, lettingId))!;
  const received = { ...lease, receivedAt: now };
  await tx
    .update(leases)
    .set({
      receivedAt: now,
      receivedBy: member.userId,
      arrivedCents: toPayCents(terms),
      askAgainOn: null,
      deleteAfter: home.from.owner ? null : agentKeepsUntil(from),
    })
    .where(eq(leases.id, lease.id));
  await logStep(tx, lease, 'received', member);
  await tx.update(lettings).set({ letAt: now }).where(eq(lettings.id, lettingId));
  await tx
    .update(applications)
    .set({ deleteAfter: pageKeptUntil(from) })
    .where(eq(applications.id, applicationId));
  await tellTheRestIn(tx, home, applicationId, today);
  const isDue = keysDue(received, today);
  // The day it starts has come already: "Welcome home" says it all.
  if (!isDue) {
    await sendApplyingLetterIn(tx, {
      home,
      applicationId,
      kind: 'money_in',
      version: LEASE_LETTERS_VERSION,
      write: (to) => moneyInLetter(to, terms.startDate),
    });
  }
  const job = { organisationId, leaseId: lease.id };
  await enqueue(tx, 'hand_over_keys', job, {
    runAt: isDue ? now : irishInstant(terms.startDate, '08:00'),
    jobKey: `hand_over_keys:${lease.id}`,
  });
  const remindAt = irishInstant(rtbDeadline(terms.startDate), '09:00');
  remindAt.setUTCDate(remindAt.getUTCDate() - 7);
  await enqueue(tx, 'remind_register', job, {
    runAt: remindAt > now ? remindAt : new Date(now.getTime() + 3_600_000),
    jobKey: `remind_register:${lease.id}`,
  });
}

/** Everyone who stayed on the list hears it's gone. Everybody's details get their date. */
async function tellTheRestIn(
  tx: Tx,
  home: AnsweringHome,
  applicationId: string,
  today: string,
): Promise<void> {
  const rest = await tx
    .update(applications)
    .set({ deleteAfter: deletionDateAfterClosing(today, env().RETENTION_PERSONAL_DAYS) })
    .where(
      and(
        eq(applications.lettingId, home.id),
        ne(applications.id, applicationId),
        isNull(applications.personalDataDeletedAt),
      ),
    )
    .returning({
      id: applications.id,
      status: applications.status,
      staysAt: applications.staysOnListAt,
    });
  for (const { id, status, staysAt } of rest) {
    if (status !== 'not_chosen' || !staysAt) continue;
    await sendApplyingLetterIn(tx, {
      home,
      applicationId: id,
      kind: 'home_let',
      version: LEASE_LETTERS_VERSION,
      write: letToAnotherLetter,
    });
  }
}

/** It came to nothing, and everything they'd paid has gone back (rule 4). */
export async function moneyWentBack(
  member: Member,
  lettingId: string,
  now = new Date(),
): Promise<void> {
  await withOrg(member.organisationId, async (tx) => {
    if (!isId(lettingId)) throw noHome();
    await lockHomeIn(tx, lettingId);
    await assertMayActOn(tx, member, lettingId, 'any');
    const lease = await owedBackIn(tx, lettingId);
    if (!lease) return;
    await tx.update(leases).set({ refundedAt: now }).where(eq(leases.id, lease.id));
    await logStep(tx, lease, 'refunded', member);
  });
}

/**
 * The account tenants pay into has changed. Anyone part of the way through paying is told to
 * ring first, and their page stops showing it; everyone at the agency is told who changed it.
 */
export async function accountChangedIn(tx: Tx, member: Member): Promise<void> {
  const paying = await tx
    .select()
    .from(leases)
    .where(and(eq(leases.status, 'signed'), isNull(leases.receivedAt), isNotNull(leases.signedAt)));
  for (const lease of paying) {
    const home = await answeringHomeIn(tx, lease.lettingId);
    if (!home) continue;
    await sendApplyingLetterIn(tx, {
      home,
      applicationId: lease.applicationId,
      kind: 'account_changed',
      version: LEASE_LETTERS_VERSION,
      write: accountChangedLetter,
    });
  }
  await enqueue(tx, 'send_account_email', {
    kind: 'payment_account_changed',
    organisationId: member.organisationId,
    userId: member.userId,
  });
}
