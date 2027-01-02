import { and, eq, inArray } from 'drizzle-orm';
import {
  addedToPageLetter,
  LEASE_LETTERS_VERSION,
  registerReminderEmail,
  welcomeLetter,
} from '@/copy/templates/lease-letters';
import { type Tx, withOrg } from '@/db/client';
import { leaseFiles, leases, lettings, memberships, users } from '@/db/schema';
import type { FileProblem } from '@/domain/documents/files';
import type { PrintOut } from '@/db/schema/leases';
import { isFree } from '@/domain/leases/rent';
import { keysDue, type LeaseJob, leaseJobs } from '@/domain/leases/lease';
import { rtbDeadline } from '@/domain/tenancy/tenancy';
import { env } from '@/lib/env';
import { formatDate, irishToday } from '@/lib/format';
import { send } from '@/server/accounts/emails';
import { answeringHomeIn } from '@/server/answering/home';
import { sendApplyingLetterIn } from '@/server/applying/letters';
import type { Member } from '@/server/auth/member';
import { dropFiles, keepFile, prepareDocument } from '@/server/documents/files';
import { UserFacingError } from '@/server/errors';
import { closeChecksIn } from '@/server/home-checks/adults';
import { lockHomeIn } from '@/server/home-viewings/state';
import { recordEvent } from '@/server/record/events';
import { assertMayActOn } from '@/server/team/permissions';
import { isId, noHome } from './send';
import { filesIn, hasFile, type Lease, leaseByIdIn, openLeaseIn } from './state';

const LONGEST = 6000;

const doneAt = { notice: 'noticeAt', register: 'registeredAt', advert: 'advertDownAt' } as const;

export const isJobDone = (lease: Lease, job: LeaseJob) =>
  job === 'pack' ? Boolean(lease.contents && lease.runs) : lease[doneAt[job]] !== null;

/** The lease a job is about: out to sign for the two done meanwhile, and paid for the others. */
async function leaseFor(tx: Tx, member: Member, lettingId: string, job: LeaseJob): Promise<Lease> {
  if (!isId(lettingId)) throw noHome();
  await lockHomeIn(tx, lettingId);
  await assertMayActOn(tx, member, lettingId, 'any');
  const open = await openLeaseIn(tx, lettingId);
  if (!open) throw new UserFacingError('There’s no lease for this home now.');
  if ((job === 'register' || job === 'advert') && !open.lease.receivedAt) {
    throw new UserFacingError('That comes once the money is in.');
  }
  return open.lease;
}

async function jobDoneIn(tx: Tx, member: Member, lease: Lease, job: LeaseJob): Promise<void> {
  const { organisationId, lettingId } = lease;
  await recordEvent(tx, {
    organisationId,
    lettingId,
    actor: { type: 'person', userId: member.userId },
    type: 'lease.job_done',
    subject: { type: 'lease', id: lease.id },
    data: { leaseId: lease.id, job },
  });
  // They have the keys, and "Welcome home" went without it.
  if (lease.keysAt && (job === 'notice' || job === 'pack')) {
    const home = (await answeringHomeIn(tx, lettingId))!;
    await sendApplyingLetterIn(tx, {
      home,
      applicationId: lease.applicationId,
      kind: 'page_added',
      version: LEASE_LETTERS_VERSION,
      write: (to) => addedToPageLetter(to, job),
    });
  }
  await finishIn(tx, lease.id);
}

/** One of the two print-outs a rent notice rests on. The notice is made once both are in. */
export async function addPrintOut(
  member: Member,
  lettingId: string,
  kind: PrintOut,
  file: Buffer,
  now = new Date(),
): Promise<FileProblem | null> {
  await withOrg(member.organisationId, (tx) => leaseFor(tx, member, lettingId, 'notice'));
  const prepared = await prepareDocument(file);
  if (!prepared.ok) return prepared.problem;
  const { bytes, type } = prepared.document;
  const storageKey = await keepFile({ bytes, type });
  const old = await withOrg(member.organisationId, async (tx) => {
    const lease = await leaseFor(tx, member, lettingId, 'notice');
    const [before] = await tx
      .delete(leaseFiles)
      .where(and(eq(leaseFiles.leaseId, lease.id), eq(leaseFiles.kind, kind)))
      .returning({ storageKey: leaseFiles.storageKey });
    await tx.insert(leaseFiles).values({
      organisationId: member.organisationId,
      leaseId: lease.id,
      kind,
      storageKey,
      contentType: type,
    });
    await noticeReadyIn(tx, member, lease, now);
    return before?.storageKey ?? null;
  }).catch(async (error: unknown) => {
    await dropFiles([storageKey]);
    throw error;
  });
  await dropFiles([old]);
  return null;
}

/**
 * What a rent notice rests on. A rent that isn't held to the last one relies on an exemption,
 * and the RTB's own form has to say why, to the tenants and to the RTB (2004 Act, section
 * 19(5B)). Any other is worked out on the RTB's calculator.
 */
export const printOutsFor = (lease: Lease): readonly PrintOut[] =>
  lease.lastRentCents === null || isFree(lease.lastEnding)
    ? ['comparables', 'form']
    : ['calculator', 'comparables'];

async function noticeReadyIn(tx: Tx, member: Member, lease: Lease, now: Date): Promise<void> {
  if (lease.noticeAt || !hasFile(await filesIn(tx, lease.id), ...printOutsFor(lease))) return;
  await tx.update(leases).set({ noticeAt: now }).where(eq(leases.id, lease.id));
  await jobDoneIn(tx, member, lease, 'notice');
}

/** The last tenancy's number with the RTB, which the notice and the registration both ask for. */
export async function setLastRegistration(
  member: Member,
  lettingId: string,
  number: string,
): Promise<void> {
  await withOrg(member.organisationId, async (tx) => {
    const lease = await leaseFor(tx, member, lettingId, 'notice');
    await tx
      .update(leases)
      .set({ lastRegistration: number.trim().slice(0, 40) || null })
      .where(eq(leases.id, lease.id));
  });
}

/** What comes with the home, and how it runs. Returns what to put right, by field. */
export async function savePack(
  member: Member,
  lettingId: string,
  typed: { contents: string; runs: string },
): Promise<Record<string, string> | null> {
  const contents = typed.contents.trim();
  const runs = typed.runs.trim();
  const errors: Record<string, string> = {};
  if (!contents) errors.contents = 'Say what comes with the home.';
  if (!runs) errors.runs = 'Say how it runs.';
  if (contents.length > LONGEST) errors.contents = 'Shorten this a little.';
  if (runs.length > LONGEST) errors.runs = 'Shorten this a little.';
  if (Object.keys(errors).length > 0) return errors;
  await withOrg(member.organisationId, async (tx) => {
    const lease = await leaseFor(tx, member, lettingId, 'pack');
    const isFirst = !isJobDone(lease, 'pack');
    await tx.update(leases).set({ contents, runs }).where(eq(leases.id, lease.id));
    if (isFirst) await jobDoneIn(tx, member, lease, 'pack');
  });
  return null;
}

/** "It's registered", and "It's down". */
export async function jobIsDone(
  member: Member,
  lettingId: string,
  job: 'register' | 'advert',
  now = new Date(),
): Promise<void> {
  await withOrg(member.organisationId, async (tx) => {
    const lease = await leaseFor(tx, member, lettingId, job);
    if (isJobDone(lease, job)) return;
    await tx
      .update(leases)
      .set(job === 'register' ? { registeredAt: now } : { advertDownAt: now })
      .where(eq(leases.id, lease.id));
    await jobDoneIn(tx, member, lease, job);
  });
}

/**
 * The day the tenancy starts, and only once the money is in: the renters have their keys. What
 * they shared for their checks has done its job, and goes that night.
 */
export async function handOverKeys(
  input: { organisationId: string; leaseId: string },
  now = new Date(),
): Promise<void> {
  await withOrg(input.organisationId, async (tx) => {
    const found = await leaseByIdIn(tx, input.leaseId);
    if (!found) return;
    await lockHomeIn(tx, found.lease.lettingId);
    const { lease } = (await leaseByIdIn(tx, input.leaseId))!;
    if (lease.status !== 'signed' || lease.keysAt || !keysDue(lease, irishToday(now))) return;
    await tx.update(leases).set({ keysAt: now }).where(eq(leases.id, lease.id));
    await closeChecksIn(tx, { id: lease.applicationId }, 'everyone', now);
    await recordEvent(tx, {
      organisationId: lease.organisationId,
      lettingId: lease.lettingId,
      actor: { type: 'system' },
      type: 'lease.keys',
      subject: { type: 'lease', id: lease.id },
      data: { leaseId: lease.id },
    });
    const home = (await answeringHomeIn(tx, lease.lettingId))!;
    await sendApplyingLetterIn(tx, {
      home,
      applicationId: lease.applicationId,
      kind: 'welcome',
      version: LEASE_LETTERS_VERSION,
      write: welcomeLetter,
    });
    await finishIn(tx, lease.id);
  });
}

/** The keys are theirs and nothing is left to do: the home leaves the list, and the lease stays. */
async function finishIn(tx: Tx, leaseId: string): Promise<void> {
  const { lease } = (await leaseByIdIn(tx, leaseId))!;
  if (!lease.keysAt || !leaseJobs.every((job) => isJobDone(lease, job))) return;
  const [closed] = await tx
    .update(lettings)
    .set({ status: 'let', stage: 'close', closedAt: new Date() })
    .where(and(eq(lettings.id, lease.lettingId), inArray(lettings.status, ['draft', 'live'])))
    .returning({ id: lettings.id });
  if (!closed) return;
  await recordEvent(tx, {
    organisationId: lease.organisationId,
    lettingId: lease.lettingId,
    actor: { type: 'system' },
    type: 'lease.finished',
    subject: { type: 'lease', id: lease.id },
    data: { leaseId: lease.id },
  });
}

/** A week before it has to be registered: to whoever leads the home, or the admins. */
export async function remindRegister(input: {
  organisationId: string;
  leaseId: string;
}): Promise<void> {
  const found = await withOrg(input.organisationId, async (tx) => {
    const open = await leaseByIdIn(tx, input.leaseId);
    if (open?.lease.status !== 'signed' || open.lease.registeredAt) return null;
    const { lettingId } = open.lease;
    const [home] = await tx
      .select({ lead: lettings.leadUserId })
      .from(lettings)
      .where(eq(lettings.id, lettingId));
    const team = await tx
      .select({ id: users.id, email: users.email, role: memberships.role })
      .from(memberships)
      .innerJoin(users, eq(users.id, memberships.userId))
      .where(eq(memberships.organisationId, input.organisationId));
    const lead = team.filter((each) => each.id === home?.lead);
    return {
      lease: open.lease,
      address: (await answeringHomeIn(tx, lettingId))!.home.address,
      to: lead.length > 0 ? lead : team.filter((each) => each.role === 'admin'),
    };
  });
  if (!found) return;
  const { lease, address, to } = found;
  const email = registerReminderEmail({
    address,
    by: formatDate(rtbDeadline(lease.terms.startDate)),
    pageUrl: `${env().APP_URL}/my-homes/${lease.lettingId}/lease/register`,
  });
  for (const each of to) {
    await send(each.email, email, `register-${lease.id}-${each.id}`);
  }
}
