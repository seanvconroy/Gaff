import { eq } from 'drizzle-orm';
import { signingProvider } from '@/adapters/signing';
import { type Tx, withOrg } from '@/db/client';
import { homeLandlords, landlords, ownLeases } from '@/db/schema';
import type { FileProblem } from '@/domain/documents/files';
import type { Member } from '@/server/auth/member';
import { dropFiles, keepFile, prepareDocument, readFile } from '@/server/documents/files';
import { UserFacingError } from '@/server/errors';
import { recordEvent } from '@/server/record/events';
import { assertMayActOn } from '@/server/team/permissions';
import { isId, noHome } from './send';
import type { LeaseFile } from './view';

/** Only an admin changes what every one of the agency's renters signs. */
const assertAdmin = (member: Member) => {
  if (member.role !== 'admin') {
    throw new UserFacingError('An admin on your team looks after the lease.');
  }
};

const ownIn = async (tx: Tx) => (await tx.select().from(ownLeases))[0] ?? null;

const changedIn = (tx: Tx, member: Member, step: 'added' | 'ready' | 'removed') =>
  recordEvent(tx, {
    organisationId: member.organisationId,
    actor: { type: 'person', userId: member.userId },
    type: 'settings.own_lease',
    data: { step },
  });

/** Whether the agency has a lease of its own, and whether its blanks are placed. */
export async function ownLeaseFor(member: Member): Promise<{ isReady: boolean } | null> {
  const own = await withOrg(member.organisationId, ownIn);
  return own && { isReady: own.readyAt !== null };
}

/** The agency's own lease, in place of Gaff's. Its blanks are placed next, once. */
export async function addOwnLease(
  member: Member,
  file: Buffer,
  now = new Date(),
): Promise<FileProblem | null> {
  assertAdmin(member);
  const prepared = await prepareDocument(file);
  if (!prepared.ok) return prepared.problem;
  const { bytes, type } = prepared.document;
  if (type !== 'application/pdf') return 'not_a_document';
  const provider = signingProvider();
  const providerRef = await provider.keepTemplate({ name: 'Lease', pdf: bytes });
  const storageKey = await keepFile({ bytes, type });
  const old = await withOrg(member.organisationId, async (tx) => {
    const before = await ownIn(tx);
    await tx.delete(ownLeases).where(eq(ownLeases.organisationId, member.organisationId));
    await tx.insert(ownLeases).values({
      organisationId: member.organisationId,
      storageKey,
      contentType: type,
      provider: provider.name,
      providerRef,
      // Where the service has nowhere to place blanks, it's sent as it is.
      readyAt: provider.placing(providerRef, member) ? null : now,
      createdBy: member.userId,
    });
    await changedIn(tx, member, 'added');
    return before?.storageKey ?? null;
  }).catch(async (error: unknown) => {
    await dropFiles([storageKey]);
    throw error;
  });
  await dropFiles([old]);
  return null;
}

/** Back to Gaff's standard lease. Leases already sent stay as they are. */
export async function removeOwnLease(member: Member): Promise<void> {
  assertAdmin(member);
  const gone = await withOrg(member.organisationId, async (tx) => {
    const [own] = await tx
      .delete(ownLeases)
      .where(eq(ownLeases.organisationId, member.organisationId))
      .returning({ storageKey: ownLeases.storageKey });
    if (own) await changedIn(tx, member, 'removed');
    return own?.storageKey ?? null;
  });
  await dropFiles([gone]);
}

export async function openOwnLease(member: Member): Promise<LeaseFile | null> {
  const own = await withOrg(member.organisationId, ownIn);
  const bytes = own && (await readFile(own.storageKey));
  return bytes ? { bytes, contentType: own.contentType } : null;
}

/** What opens the screen its blanks are placed on. Null where there's nothing to place. */
export async function placingFor(member: Member): Promise<{ token: string } | null> {
  assertAdmin(member);
  const own = await withOrg(member.organisationId, ownIn);
  const provider = signingProvider();
  if (!own?.providerRef || own.provider !== provider.name) return null;
  return provider.placing(own.providerRef, member);
}

/** Saved with its blanks placed: the next lease that's sent is this one. */
export async function blanksPlaced(member: Member, now = new Date()): Promise<void> {
  assertAdmin(member);
  await withOrg(member.organisationId, async (tx) => {
    const own = await ownIn(tx);
    if (!own || own.readyAt) return;
    await tx
      .update(ownLeases)
      .set({ readyAt: now })
      .where(eq(ownLeases.organisationId, member.organisationId));
    await changedIn(tx, member, 'ready');
  });
}

/* ------------------------------------------------- a landlord's letter to their agent ------ */

const landlordIn = async (tx: Tx, member: Member, lettingId: string, landlordId: string) => {
  await assertMayActOn(tx, member, lettingId, 'any');
  const rows = await tx
    .select({ id: landlords.id, authorityKey: landlords.authorityKey })
    .from(homeLandlords)
    .innerJoin(landlords, eq(landlords.id, homeLandlords.landlordId))
    .where(eq(homeLandlords.lettingId, lettingId));
  const found = rows.find((each) => each.id === landlordId);
  if (!found) throw noHome();
  return found;
};

/** The signed letter in which a landlord asks the agent to sign for them. */
export async function addAuthority(
  member: Member,
  lettingId: string,
  landlordId: string,
  file: Buffer,
  now = new Date(),
): Promise<FileProblem | null> {
  if (!isId(lettingId)) throw noHome();
  await withOrg(member.organisationId, (tx) => landlordIn(tx, member, lettingId, landlordId));
  const prepared = await prepareDocument(file);
  if (!prepared.ok) return prepared.problem;
  const { bytes, type } = prepared.document;
  const storageKey = await keepFile({ bytes, type });
  const old = await withOrg(member.organisationId, async (tx) => {
    const before = await landlordIn(tx, member, lettingId, landlordId);
    await tx
      .update(landlords)
      .set({ authorityKey: storageKey, authorityType: type, authorityAt: now })
      .where(eq(landlords.id, landlordId));
    await recordEvent(tx, {
      organisationId: member.organisationId,
      lettingId,
      actor: { type: 'person', userId: member.userId },
      type: 'landlord.authority_added',
      data: { landlordId },
    });
    return before.authorityKey;
  }).catch(async (error: unknown) => {
    await dropFiles([storageKey]);
    throw error;
  });
  await dropFiles([old]);
  return null;
}

/** They sign for themselves from now on. */
export async function removeAuthority(
  member: Member,
  lettingId: string,
  landlordId: string,
): Promise<void> {
  if (!isId(lettingId)) throw noHome();
  const old = await withOrg(member.organisationId, async (tx) => {
    const { authorityKey } = await landlordIn(tx, member, lettingId, landlordId);
    await tx
      .update(landlords)
      .set({ authorityKey: null, authorityType: null, authorityAt: null })
      .where(eq(landlords.id, landlordId));
    return authorityKey;
  });
  await dropFiles([old]);
}

export async function openAuthority(
  member: Member,
  lettingId: string,
  landlordId: string,
): Promise<LeaseFile | null> {
  if (!isId(lettingId) || !isId(landlordId)) return null;
  const [found] = await withOrg(member.organisationId, (tx) =>
    tx
      .select({ key: landlords.authorityKey, type: landlords.authorityType })
      .from(homeLandlords)
      .innerJoin(landlords, eq(landlords.id, homeLandlords.landlordId))
      .where(eq(homeLandlords.landlordId, landlordId))
      .limit(1),
  );
  const bytes = found?.key ? await readFile(found.key) : null;
  return bytes ? { bytes, contentType: found!.type! } : null;
}
