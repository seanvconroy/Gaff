import { and, eq } from 'drizzle-orm';
import { z } from 'zod';
import { type Tx, withOrg } from '@/db/client';
import { homePapers as table, lettings } from '@/db/schema';
import { type HomePaperKind, homePapers } from '@/domain/home-papers/papers';
import type { FileProblem } from '@/domain/documents/files';
import { resolveAccessLink } from '@/server/access/links';
import { applicationIn } from '@/server/answering/letters';
import type { Member } from '@/server/auth/member';
import { dropFiles, keepFile, prepareDocument, readFile } from '@/server/documents/files';
import { UserFacingError } from '@/server/errors';
import { recordEvent } from '@/server/record/events';
import { assertMayActOn } from '@/server/team/permissions';

/** Which of a home's papers have been added, in the order they're listed. */
export async function papersIn(tx: Tx, lettingId: string): Promise<HomePaperKind[]> {
  const rows = await tx
    .select({ kind: table.kind })
    .from(table)
    .where(eq(table.lettingId, lettingId));
  return homePapers.map(({ kind }) => kind).filter((kind) => rows.some((row) => row.kind === kind));
}

const isId = (id: string) => z.uuid().safeParse(id).success;

/** The home, locked, once they may change it. */
async function homeToChange(tx: Tx, member: Member, lettingId: string): Promise<void> {
  const [home] = await tx
    .select({ origin: lettings.origin })
    .from(lettings)
    .where(eq(lettings.id, lettingId))
    .for('update');
  if (home?.origin !== 'enquiry') throw new UserFacingError('We couldn’t find that home.');
  await assertMayActOn(tx, member, lettingId, 'any');
}

/** Adds a paper, or puts a newer one in its place. Null, or why the file can't be taken. */
export async function addPaper(
  member: Member,
  lettingId: string,
  kind: HomePaperKind,
  file: Buffer,
): Promise<FileProblem | null> {
  if (!isId(lettingId)) throw new UserFacingError('We couldn’t find that home.');
  await withOrg(member.organisationId, (tx) => homeToChange(tx, member, lettingId));
  const prepared = await prepareDocument(file);
  if (!prepared.ok) return prepared.problem;
  const { type, bytes } = prepared.document;
  const storageKey = await keepFile({ bytes, type });
  const old = await withOrg(member.organisationId, async (tx) => {
    await homeToChange(tx, member, lettingId);
    const [before] = await tx
      .delete(table)
      .where(and(eq(table.lettingId, lettingId), eq(table.kind, kind)))
      .returning({ storageKey: table.storageKey });
    await tx.insert(table).values({
      organisationId: member.organisationId,
      lettingId,
      kind,
      storageKey,
      contentType: type,
      createdBy: member.userId,
    });
    await recordEvent(tx, {
      organisationId: member.organisationId,
      lettingId,
      actor: { type: 'person', userId: member.userId },
      type: 'letting.paper_changed',
      subject: { type: 'letting', id: lettingId },
      data: { kind, added: true },
    });
    return before?.storageKey ?? null;
  }).catch(async (error: unknown) => {
    await dropFiles([storageKey]);
    throw error;
  });
  await dropFiles([old]);
  return null;
}

export async function removePaper(
  member: Member,
  lettingId: string,
  kind: HomePaperKind,
): Promise<void> {
  if (!isId(lettingId)) return;
  const old = await withOrg(member.organisationId, async (tx) => {
    await homeToChange(tx, member, lettingId);
    const [gone] = await tx
      .delete(table)
      .where(and(eq(table.lettingId, lettingId), eq(table.kind, kind)))
      .returning({ storageKey: table.storageKey });
    if (!gone) return null;
    await recordEvent(tx, {
      organisationId: member.organisationId,
      lettingId,
      actor: { type: 'person', userId: member.userId },
      type: 'letting.paper_changed',
      subject: { type: 'letting', id: lettingId },
      data: { kind, added: false },
    });
    return gone.storageKey;
  });
  await dropFiles([old]);
}

export interface PaperFile {
  bytes: Buffer;
  contentType: string;
}

async function paperFile(
  organisationId: string,
  lettingIdIn: (tx: Tx) => Promise<string | null>,
  kind: HomePaperKind,
): Promise<PaperFile | null> {
  const paper = await withOrg(organisationId, async (tx) => {
    const lettingId = await lettingIdIn(tx);
    if (!lettingId) return null;
    const [row] = await tx
      .select({ storageKey: table.storageKey, contentType: table.contentType })
      .from(table)
      .where(and(eq(table.lettingId, lettingId), eq(table.kind, kind)));
    return row ?? null;
  });
  const bytes = paper ? await readFile(paper.storageKey) : null;
  return paper && bytes ? { bytes, contentType: paper.contentType } : null;
}

/** The paper as anyone on the home's team opens it, to check it or print it. */
export async function paperForMember(
  member: Member,
  lettingId: string,
  kind: HomePaperKind,
): Promise<PaperFile | null> {
  if (!isId(lettingId)) return null;
  return paperFile(member.organisationId, async () => lettingId, kind);
}

/** The paper as a renter opens it, from their own link. */
export async function paperForRenter(
  token: string,
  kind: HomePaperKind,
): Promise<PaperFile | null> {
  const link = await resolveAccessLink(token, 'renter');
  if (!link) return null;
  return paperFile(
    link.organisationId,
    async (tx) => (await applicationIn(tx, link.subjectId))?.lettingId ?? null,
    kind,
  );
}
