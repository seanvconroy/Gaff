import { and, eq, isNull } from 'drizzle-orm';
import { signingProvider } from '@/adapters/signing';
import {
  LEASE_LETTERS_VERSION,
  leaseReminderLetter,
  leaseSignedLetter,
} from '@/copy/templates/lease-letters';
import { type Tx, withOrg, withSystem } from '@/db/client';
import { leaseFiles, leases, leaseSigners } from '@/db/schema';
import type { PersonDecision } from '@/domain/decisions/person-decision';
import { hasEveryoneSigned, isTurn } from '@/domain/leases/lease';
import { formatDateTime } from '@/lib/format';
import { answeringHomeIn } from '@/server/answering/home';
import { sendApplyingLetterIn } from '@/server/applying/letters';
import { onTheirPage } from '@/server/applying/apply';
import type { Member } from '@/server/auth/member';
import type { LandlordVisit } from '@/server/decisions/landlord-visit';
import { recordDecision, recordLandlordDecision } from '@/server/decisions/record-decision';
import { dropFiles, keepFile, prepareDocument } from '@/server/documents/files';
import type { FileProblem } from '@/domain/documents/files';
import { UserFacingError } from '@/server/errors';
import { lockHomeIn } from '@/server/home-viewings/state';
import { enqueue } from '@/server/jobs/enqueue';
import { recordEvent } from '@/server/record/events';
import { assertMayActOn } from '@/server/team/permissions';
import { sendLandlordLeaseLettersIn } from './letters';
import { closeSoonIn, isId, noHome, remindLaterIn } from './send';
import { leaseByIdIn, type LeaseSigner, openLeaseIn, type OpenLease } from './state';

/** Once the service's form is theirs to open, or Gaff's own button has signed. */
export type Signing = { at: 'signed' } | { at: 'form'; form: string };

const MOST_REMINDERS = 2;

const changed = () => new UserFacingError('The lease has changed since. Read it again.');

/** Pressing "Sign as …": the stand-in signs there and then; DocuSeal's form opens. */
async function pressIn(tx: Tx, open: OpenLease, signer: LeaseSigner, now: Date): Promise<Signing> {
  if (signer.signedAt) return { at: 'signed' };
  if (open.lease.onPaper || !isTurn(signer, open.signers)) throw changed();
  if (signer.form) return { at: 'form', form: signer.form };
  await signedIn(tx, open, signer.id, now);
  return { at: 'signed' };
}

/** A renter, on their own page, past its six-digit code (the route checks that). */
export async function signAsRenter(
  token: string,
  leaseId: string,
  now = new Date(),
): Promise<Signing> {
  const signing = await onTheirPage(token, async (tx, { application, member, home }) => {
    const open = await openLeaseIn(tx, home.id);
    const signer = open?.signers.find(
      (each) => each.party === 'renter' && each.memberId === (member?.id ?? null),
    );
    if (!open || !signer) throw changed();
    if (open.lease.id !== leaseId || open.lease.applicationId !== application.id) throw changed();
    return pressIn(tx, open, signer, now);
  });
  if (!signing) throw new UserFacingError('This link has stopped working.');
  return signing;
}

/**
 * Whoever signs for the home. Their press is the decision to let it (rule 1), recorded as
 * theirs: a landlord on their own link, an owner, or an agent the landlord has authorised.
 */
export async function signForHome(
  by: { visit: LandlordVisit } | { member: Member; lettingId: string },
  leaseId: string,
  now = new Date(),
): Promise<Signing> {
  const [organisationId, lettingId] =
    'visit' in by
      ? [by.visit.organisationId, by.visit.lettingId]
      : [by.member.organisationId, by.lettingId];
  if (!isId(lettingId)) throw noHome();
  return withOrg(organisationId, async (tx) => {
    await lockHomeIn(tx, lettingId);
    if ('member' in by) await assertMayActOn(tx, by.member, lettingId, 'any');
    const open = await openLeaseIn(tx, lettingId);
    const signer = open?.signers.find((each) =>
      'visit' in by
        ? each.party === 'landlord' && each.landlordId === by.visit.landlordId
        : each.party !== 'renter' && each.userId === by.member.userId,
    );
    if (!open || open.lease.id !== leaseId || !signer) throw changed();
    if (!signer.signedAt && !isTurn(signer, open.signers)) throw changed();
    if (!signer.decisionId) {
      const basis = { leaseId, signerId: signer.id };
      const decision: PersonDecision =
        'visit' in by
          ? await recordLandlordDecision(tx, { visit: by.visit, kind: 'sign_agreement', basis })
          : await recordDecision(tx, {
              member: by.member,
              kind: 'sign_agreement',
              lettingId,
              homes: 'any',
              basis,
            });
      await tx
        .update(leaseSigners)
        .set({ decisionId: decision.id })
        .where(eq(leaseSigners.id, signer.id));
      signer.decisionId = decision.id;
    }
    return pressIn(tx, open, signer, now);
  });
}

/** One of them has signed. The next hear, and once everyone has, the renters hear how to pay. */
async function signedIn(tx: Tx, open: OpenLease, signerId: string, at: Date): Promise<void> {
  const { lease, signers } = open;
  const signer = signers.find((each) => each.id === signerId);
  if (!signer || signer.signedAt) return;
  const rentersHad = signers.every((each) => each.party !== 'renter' || each.signedAt);
  signer.signedAt = at;
  await tx.update(leaseSigners).set({ signedAt: at }).where(eq(leaseSigners.id, signer.id));
  await recordEvent(tx, {
    organisationId: lease.organisationId,
    lettingId: lease.lettingId,
    actor:
      signer.party === 'renter'
        ? { type: 'renter', applicationId: lease.applicationId }
        : signer.userId
          ? { type: 'person', userId: signer.userId }
          : { type: 'landlord', landlordId: signer.landlordId! },
    type: 'lease.signed',
    subject: { type: 'lease', id: lease.id },
    data: {
      leaseId: lease.id,
      signerId: signer.id,
      party: signer.party,
      decisionId: signer.decisionId,
    },
  });
  const home = (await answeringHomeIn(tx, lease.lettingId))!;
  if (hasEveryoneSigned(signers)) {
    await completeIn(tx, open, at);
  } else if (!rentersHad && signers.every((each) => each.party !== 'renter' || each.signedAt)) {
    await sendLandlordLeaseLettersIn(tx, home, signers, 'turn');
  }
}

/** Everyone has signed. The sealed copy is fetched and kept by a job of its own. */
async function completeIn(tx: Tx, { lease, signers }: OpenLease, at: Date): Promise<void> {
  const { organisationId, lettingId } = lease;
  await tx.update(leases).set({ status: 'signed', signedAt: at }).where(eq(leases.id, lease.id));
  await recordEvent(tx, {
    organisationId,
    lettingId,
    actor: { type: 'system' },
    type: 'lease.completed',
    subject: { type: 'lease', id: lease.id },
    data: { leaseId: lease.id, onPaper: lease.onPaper },
  });
  if (!lease.onPaper) {
    await enqueue(
      tx,
      'seal_lease',
      { organisationId, leaseId: lease.id },
      { jobKey: `seal_lease:${lease.id}`, maxAttempts: 20 },
    );
  }
  const home = (await answeringHomeIn(tx, lettingId))!;
  await sendApplyingLetterIn(tx, {
    home,
    applicationId: lease.applicationId,
    kind: 'lease_signed',
    version: LEASE_LETTERS_VERSION,
    write: leaseSignedLetter,
  });
  await sendLandlordLeaseLettersIn(tx, home, signers, 'signed');
}

/**
 * What the signing service says has been signed, read from it: after its form says it's done,
 * when its webhook calls, and by a job in case neither does. Nothing else is believed.
 */
export async function settleLease(input: {
  organisationId: string;
  leaseId: string;
}): Promise<void> {
  const found = await withOrg(input.organisationId, (tx) => leaseByIdIn(tx, input.leaseId));
  if (!found || found.lease.status !== 'out' || !found.lease.providerRef) return;
  const provider = signingProvider();
  if (found.lease.provider !== provider.name) return;
  const signed = await provider.read(found.lease.providerRef);
  if (!signed?.length) return;
  await withOrg(input.organisationId, async (tx) => {
    await lockHomeIn(tx, found.lease.lettingId);
    const open = await leaseByIdIn(tx, input.leaseId);
    if (open?.lease.status !== 'out') return;
    for (const { ref, at } of [...signed].sort((a, b) => a.at.getTime() - b.at.getTime())) {
      const signer = open.signers.find((each) => each.providerRef === ref);
      if (signer) await signedIn(tx, open, signer.id, at);
    }
  });
}

/** The service's webhook: which lease it's about, and nothing more. It's read from the service. */
export async function settleByRef(providerRef: string): Promise<void> {
  const [lease] = await withSystem((tx) =>
    tx
      .select({ leaseId: leases.id, organisationId: leases.organisationId })
      .from(leases)
      .where(and(eq(leases.provider, 'docuseal'), eq(leases.providerRef, providerRef))),
  );
  if (lease) await settleLease(lease);
}

/** The signed lease, sealed by the service, kept with Gaff. Tried again until it's ready. */
export async function sealLease(input: { organisationId: string; leaseId: string }): Promise<void> {
  const found = await withOrg(input.organisationId, (tx) => leaseByIdIn(tx, input.leaseId));
  if (!found?.lease.signedAt || !found.lease.providerRef) return;
  const { lease, signers } = found;
  const provider = signingProvider();
  if (lease.provider !== provider.name) return;
  const pdf = await provider.sealed({
    ref: lease.providerRef!,
    title: lease.document?.title ?? 'Lease',
    sections: lease.document?.sections ?? [],
    signatures: signers.map((each) => `${each.name} signed on ${formatDateTime(each.signedAt!)}`),
  });
  if (!pdf) throw new Error('The signed lease isn’t ready yet');
  const storageKey = await keepFile({ bytes: pdf, type: 'application/pdf' });
  const isKept = await withOrg(input.organisationId, async (tx) => {
    const kept = await tx
      .insert(leaseFiles)
      .values({
        organisationId: input.organisationId,
        leaseId: lease.id,
        kind: 'signed',
        storageKey,
        contentType: 'application/pdf',
      })
      .onConflictDoNothing()
      .returning({ id: leaseFiles.id });
    // Gaff keeps the one signed copy, and the signing service lets go of its own.
    await closeSoonIn(tx, lease);
    return kept.length > 0;
  }).catch(async (error: unknown) => {
    await dropFiles([storageKey]);
    throw error;
  });
  if (!isKept) await dropFiles([storageKey]);
}

/** Nobody can sign a lease that was replaced or came to nothing. */
export async function closeLease(input: { provider: string; ref: string }): Promise<void> {
  const provider = signingProvider();
  if (provider.name === input.provider) await provider.close(input.ref);
}

/** Two days on, and two after that: only whoever it's waiting for. */
export async function remindLease(
  input: { organisationId: string; leaseId: string; round: number },
  now = new Date(),
): Promise<void> {
  await settleLease(input);
  await withOrg(input.organisationId, async (tx) => {
    const open = await leaseByIdIn(tx, input.leaseId);
    if (open?.lease.status !== 'out' || open.lease.onPaper) return;
    const { lease, signers } = open;
    const home = await answeringHomeIn(tx, lease.lettingId);
    if (!home || home.answering !== 'on' || !home.mayWrite) return;
    const waiting = signers.filter((each) => isTurn(each, signers));
    for (const signer of waiting) {
      if (signer.party !== 'renter') continue;
      await sendApplyingLetterIn(tx, {
        home,
        applicationId: lease.applicationId,
        kind: 'lease_reminder',
        version: LEASE_LETTERS_VERSION,
        to: signer.memberId ? { memberId: signer.memberId } : 'applicant',
        write: leaseReminderLetter,
      });
    }
    if (waiting.some((each) => each.party === 'landlord')) {
      await sendLandlordLeaseLettersIn(tx, home, signers, 'reminder');
    }
    if (input.round < MOST_REMINDERS) {
      await remindLaterIn(
        tx,
        { organisationId: lease.organisationId, leaseId: lease.id },
        input.round + 1,
        now,
      );
    }
  });
}

/**
 * Signed by hand: whoever lets the home adds the signed copy, and says with it that everyone
 * has signed. Null, or why the file can't be taken.
 */
export async function addSignedCopy(
  member: Member,
  lettingId: string,
  file: Buffer,
  now = new Date(),
): Promise<FileProblem | null> {
  if (!isId(lettingId)) throw noHome();
  const prepared = await prepareDocument(file);
  if (!prepared.ok) return prepared.problem;
  const { bytes, type } = prepared.document;
  const storageKey = await keepFile({ bytes, type });
  await withOrg(member.organisationId, async (tx) => {
    await lockHomeIn(tx, lettingId);
    const open = await openLeaseIn(tx, lettingId);
    if (!open?.lease.onPaper || open.lease.status !== 'out') throw changed();
    const decision = await recordDecision(tx, {
      member,
      kind: 'sign_agreement',
      lettingId,
      homes: 'any',
      basis: { leaseId: open.lease.id, onPaper: true },
    });
    await tx.insert(leaseFiles).values({
      organisationId: member.organisationId,
      leaseId: open.lease.id,
      kind: 'signed',
      storageKey,
      contentType: type,
    });
    await tx
      .update(leaseSigners)
      .set({ signedAt: now })
      .where(and(eq(leaseSigners.leaseId, open.lease.id), isNull(leaseSigners.signedAt)));
    await tx
      .update(leaseSigners)
      .set({ decisionId: decision.id })
      .where(and(eq(leaseSigners.leaseId, open.lease.id), eq(leaseSigners.party, 'landlord')));
    for (const signer of open.signers) signer.signedAt ??= now;
    await completeIn(tx, open, now);
  }).catch(async (error: unknown) => {
    await dropFiles([storageKey]);
    throw error;
  });
  return null;
}
