import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import { documentStore } from '@/adapters/documents';
import { scopeToApplicant, type Tx } from '@/db/client';
import { checkDocuments, checks, renterDocuments } from '@/db/schema';
import { type CorrectionValues, correctedReading } from '@/domain/documents/correction';
import type { FileProblem } from '@/domain/documents/files';
import type { DocumentFlag } from '@/domain/documents/flags';
import { homeCopyDeleteAfter, unsharedDeleteAfter } from '@/domain/documents/keeping';
import { letterKindOf } from '@/domain/documents/kinds';
import type { DocumentReading } from '@/domain/documents/reading';
import { MAX_DOCUMENTS_PER_CHECK } from '@/domain/documents/requests';
import {
  isEnough,
  keptAs,
  lookAt,
  type PayDocument,
  readingAs,
  type WayToPay,
  waysToPay,
} from '@/domain/home-checks/paying';
import { openJson, sealJson } from '@/lib/crypto';
import { irishToday } from '@/lib/format';
import type { AiProvider } from '@/ports/ai';
import type { DocumentStore } from '@/ports/document-store';
import {
  copyFile,
  dropFiles,
  keepFile,
  prepareDocument,
  startUpload,
  takeUpload,
  type UploadStart,
} from '@/server/documents/files';
import { readDocument } from '@/server/documents/read';
import { recordEvent } from '@/server/record/events';
import { seenIdOf } from './adults';
import { type AtChecks, onTheirChecks } from './renter';

/**
 * Showing they can pay the rent, on the new letting side. Each adult adds their own documents,
 * and the database keeps one adult's from another's as it keeps them all from whoever lets the
 * home (`applicantPolicy`). They're read as they're added, so anything wrong is said at once and
 * to the renter first; whoever lets the home sees them only once they press "Send".
 */
const ownerOf = ({ application, adult }: AtChecks) => adult.memberId ?? application.id;

const papersIn = async (tx: Tx, here: AtChecks) => {
  await scopeToApplicant(tx, ownerOf(here));
  return tx
    .select()
    .from(renterDocuments)
    .where(
      and(
        eq(renterDocuments.applicationId, here.application.id),
        here.adult.memberId
          ? eq(renterDocuments.memberId, here.adult.memberId)
          : isNull(renterDocuments.memberId),
        isNull(renterDocuments.deletedAt),
      ),
    )
    .orderBy(asc(renterDocuments.createdAt));
};

type Row = Awaited<ReturnType<typeof papersIn>>[number];

const paperOf = (row: Row): PayDocument => ({
  id: row.id,
  kind: row.kind,
  reading: row.readingSealed ? openJson<DocumentReading>(row.readingSealed) : null,
  typedIn: row.readBy === 'renter',
});

/** The name on their ID is the one to look for, once it's known. */
const nameOf = ({ own, adult }: AtChecks) => seenIdOf(own.identity)?.verifiedName ?? adult.fullName;

/** What to look at in each, leaving out what they've already said is right. */
function flagsIn(rows: readonly Row[], here: AtChecks, now: Date): Map<string, DocumentFlag[]> {
  const papers = rows.map(paperOf);
  const flags = lookAt(papers, { name: nameOf(here), today: irishToday(now) });
  // A name on their ID that isn't the one they gave can be on their papers too.
  const other = here.adult.fullName;
  if (other !== nameOf(here)) {
    const again = lookAt(papers, { name: other, today: irishToday(now) });
    for (const [id, each] of flags) {
      if (!again.get(id)?.includes('name_differs')) {
        flags.set(
          id,
          each.filter((flag) => flag !== 'name_differs'),
        );
      }
    }
  }
  return flags;
}

export interface Paper extends PayDocument {
  flags: DocumentFlag[];
  /** They've said it's right as it is. */
  stands: boolean;
}

export interface Papers {
  papers: Paper[];
  isEnough: boolean;
  canAdd: boolean;
}

/** What they've added so far. Null once it's sent, or before they're chosen. */
export async function papersFor(token: string, now = new Date()): Promise<Papers | null> {
  return onTheirChecks(token, async (tx, here) => {
    if (here.own.pay.status !== 'to_do' && here.own.pay.status !== 'in_progress') return null;
    const rows = await papersIn(tx, here);
    const flags = flagsIn(rows, here, now);
    return {
      papers: rows.map((row) => {
        const paper = paperOf(row);
        return {
          ...paper,
          flags: flags.get(row.id) ?? [],
          stands: paper.reading?.stands ?? false,
        };
      }),
      isEnough: isEnough(rows.map((row) => row.kind)),
      canAdd: rows.length < MAX_DOCUMENTS_PER_CHECK,
    };
  });
}

export type PaperProblem = FileProblem | 'link' | 'full';

const roomIn = async (tx: Tx, here: AtChecks): Promise<PaperProblem | null> => {
  const { status } = here.own.pay;
  if (status !== 'to_do' && status !== 'in_progress') return 'link';
  return (await papersIn(tx, here)).length >= MAX_DOCUMENTS_PER_CHECK ? 'full' : null;
};

const record = (
  { application }: AtChecks,
  documentId: string,
  type: 'document.added' | 'document.corrected' | 'document.removed',
) =>
  ({
    organisationId: application.organisationId,
    lettingId: application.lettingId,
    actor: { type: 'renter', applicationId: application.id },
    type,
    subject: { type: 'document', id: documentId },
    data: { documentId },
  }) as const;

/** One document: kept encrypted, and read straight away. Null once it's in. */
export async function addPaper(
  token: string,
  input: { way: string; bytes: Buffer },
  options: { now?: Date; ai?: AiProvider; store?: DocumentStore } = {},
): Promise<PaperProblem | null> {
  const now = options.now ?? new Date();
  const store = options.store ?? documentStore();
  const way: WayToPay = z.enum(waysToPay).catch('payslips').parse(input.way);
  const before = await onTheirChecks(token, async (tx, here) => ({
    problem: await roomIn(tx, here),
    organisationId: here.home.organisationId,
  }));
  if (!before || before.problem) return before?.problem ?? 'link';
  const prepared = await prepareDocument(input.bytes);
  if (!prepared.ok) return prepared.problem;
  const { document } = prepared;
  const read = await readDocument({
    document,
    saidKind: keptAs(way, null),
    today: irishToday(now),
    organisationId: before.organisationId,
    ai: options.ai,
  });
  const kind = keptAs(way, read);
  const kept = read ? readingAs(kind, read) : null;
  const reading = kept && document.edited ? { ...kept, edited: true as const } : kept;
  const key = await keepFile(document, store);
  const drop = async () => dropFiles([key], store);
  try {
    const problem = await onTheirChecks(
      token,
      async (tx, here): Promise<PaperProblem | 'added'> => {
        const full = await roomIn(tx, here);
        if (full) return full;
        const [row] = await tx
          .insert(renterDocuments)
          .values({
            applicationId: here.application.id,
            memberId: here.adult.memberId,
            kind,
            storageKey: key,
            contentType: document.type,
            bytes: document.bytes.length,
            pages: document.pages,
            readingSealed: reading ? sealJson(reading) : null,
            readBy: reading ? 'gaff' : 'nobody',
            documentDate: reading?.date ?? null,
            deleteAfter: unsharedDeleteAfter(now),
          })
          .returning({ id: renterDocuments.id });
        await tx
          .update(checks)
          .set({ status: 'in_progress', requestedAt: here.own.pay.requestedAt ?? now })
          .where(eq(checks.id, here.own.pay.id));
        await recordEvent(tx, record(here, row!.id, 'document.added'));
        await recordEvent(tx, {
          ...record(here, row!.id, 'document.added'),
          actor: reading ? { type: 'ai' } : { type: 'system' },
          type: 'document.read',
          data: { documentId: row!.id, by: reading ? 'gaff' : 'nobody' },
        });
        return 'added';
      },
    );
    if (problem === 'added') return null;
    await drop();
    return problem ?? 'link';
  } catch (error) {
    await drop();
    throw error;
  }
}

/** Where the browser sends a file itself, so a big one never passes through Gaff's servers. */
export async function startPaper(
  token: string,
  file: { contentType: string; bytes: number },
  store: DocumentStore = documentStore(),
): Promise<UploadStart | { via: 'none'; problem: PaperProblem }> {
  const open = await onTheirChecks(token, (_tx, here) => Promise.resolve(here.own.pay.status));
  return open ? startUpload(file, store) : { via: 'none', problem: 'link' };
}

export async function finishPaper(
  token: string,
  input: { uploadId: string; way: string },
  options: { now?: Date; ai?: AiProvider; store?: DocumentStore } = {},
): Promise<PaperProblem | null> {
  const sent = await takeUpload(input.uploadId, options.store);
  return 'problem' in sent
    ? sent.problem
    : addPaper(token, { way: input.way, bytes: sent.bytes }, options);
}

/** One of their own, while it can still be changed. */
async function onPaper<T>(
  token: string,
  paperId: string,
  act: (tx: Tx, here: AtChecks, row: Row) => Promise<T>,
): Promise<T | null> {
  if (!z.uuid().safeParse(paperId).success) return null;
  return onTheirChecks(token, async (tx, here) => {
    const row = (await papersIn(tx, here)).find((each) => each.id === paperId);
    return row ? act(tx, here, row) : null;
  });
}

export async function removePaper(
  token: string,
  paperId: string,
  store: DocumentStore = documentStore(),
): Promise<void> {
  const key = await onPaper(token, paperId, async (tx, here, row) => {
    await tx.delete(renterDocuments).where(eq(renterDocuments.id, row.id));
    await recordEvent(tx, record(here, row.id, 'document.removed'));
    return row.storageKey;
  });
  await dropFiles([key], store);
}

/**
 * Everything another adult added and never sent, where their email is being put right: it isn't
 * for whoever has the new one. Returns the files to drop once it's done.
 */
export async function forgetPapersIn(
  tx: Tx,
  application: { organisationId: string; lettingId: string },
  memberId: string,
): Promise<Array<string | null>> {
  await scopeToApplicant(tx, memberId);
  const added = await tx
    .delete(renterDocuments)
    .where(and(eq(renterDocuments.memberId, memberId), isNull(renterDocuments.userId)))
    .returning({ id: renterDocuments.id, storageKey: renterDocuments.storageKey });
  for (const { id } of added) {
    await recordEvent(tx, {
      organisationId: application.organisationId,
      lettingId: application.lettingId,
      actor: { type: 'system' },
      type: 'document.deleted',
      subject: { type: 'document', id },
      data: { documentId: id, copy: 'renter' },
    });
  }
  return added.map((each) => each.storageKey);
}

/** "It's right": what Gaff asked about is as it should be. Nobody is asked why. */
export async function paperStands(token: string, paperId: string): Promise<void> {
  await onPaper(token, paperId, async (tx, _here, row) => {
    const { reading } = paperOf(row);
    if (!reading) return;
    await tx
      .update(renterDocuments)
      .set({ readingSealed: sealJson({ ...reading, stands: true } satisfies DocumentReading) })
      .where(eq(renterDocuments.id, row.id));
  });
}

/** What a document says, typed in because Gaff couldn't read it. */
export async function typeInPaper(
  token: string,
  paperId: string,
  values: CorrectionValues,
  now = new Date(),
): Promise<Partial<Record<keyof CorrectionValues, string>>> {
  const errors = await onPaper(token, paperId, async (tx, here, row) => {
    const typed = correctedReading(
      row.kind,
      { ...values, name: here.adult.fullName },
      irishToday(now),
    );
    if (!typed.ok) return typed.errors;
    await tx
      .update(renterDocuments)
      .set({
        readingSealed: sealJson(typed.reading),
        readBy: 'renter',
        correctedByRenter: true,
        documentDate: typed.reading.date,
      })
      .where(eq(renterDocuments.id, row.id));
    await recordEvent(tx, record(here, row.id, 'document.corrected'));
    return null;
  });
  return errors ?? {};
}

/**
 * "Send": whoever lets the home sees them from now. They get their own copy of a work document.
 * Of anything else, a pension or HAP included, they get the amount and how often, as regular
 * income: never the statement, or who pays it (rule 3). The renter's own copies go at once.
 * False where there's nothing to send.
 */
export async function sendPapers(
  token: string,
  options: { now?: Date; store?: DocumentStore } = {},
): Promise<boolean> {
  const now = options.now ?? new Date();
  const store = options.store ?? documentStore();
  // Regular income is seen only as an amount, so one without an amount says nothing.
  const canSend = (row: Row) =>
    row.kind !== 'other_income' || (paperOf(row).reading?.amountCents ?? null) !== null;
  const found = await onTheirChecks(token, async (tx, here) =>
    here.own.pay.status === 'in_progress' ? papersIn(tx, here) : [],
  );
  const copies = new Map<string, string>();
  for (const row of found ?? []) {
    if (row.kind === 'other_income' || !row.storageKey) continue;
    const copy = await copyFile(row.storageKey, store);
    if (copy) copies.set(row.id, copy);
  }
  const sent = new Set<string>();
  let old: Array<string | null> = [];
  try {
    const done = await onTheirChecks(token, async (tx, here) => {
      const { pay } = here.own;
      if (pay.status !== 'in_progress') return false;
      const rows = (await papersIn(tx, here)).filter(canSend);
      if (rows.length === 0) return false;
      const { organisationId, lettingId, id: applicationId } = here.application;
      const flags = flagsIn(rows, here, now);
      for (const row of rows) {
        const isRegular = row.kind === 'other_income';
        const copy = isRegular ? null : (copies.get(row.id) ?? null);
        await tx.insert(checkDocuments).values({
          organisationId,
          lettingId,
          applicationId,
          checkId: pay.id,
          kind: letterKindOf(row.kind),
          storageKey: copy,
          contentType: isRegular ? null : row.contentType,
          readingSealed: row.readingSealed,
          readBy: row.readBy,
          flags: flags.get(row.id) ?? [],
          documentDate: row.documentDate,
          correctedByRenter: row.correctedByRenter,
          sharedAt: now,
          deleteAfter: homeCopyDeleteAfter(now),
          // They go in together, and are shown in the order they were added.
          createdAt: sql`clock_timestamp()`,
        });
        if (copy) sent.add(copy);
        await tx.delete(renterDocuments).where(eq(renterDocuments.id, row.id));
        await recordEvent(tx, {
          organisationId,
          lettingId,
          actor: { type: 'system' },
          type: 'document.deleted',
          subject: { type: 'document', id: row.id },
          data: { documentId: row.id, copy: 'renter' },
        });
      }
      old = rows.map((row) => row.storageKey);
      const toLookAt = [...flags.values()].filter((each) => each.length > 0).length;
      await tx
        .update(checks)
        .set({
          status: 'answered',
          completedAt: now,
          resultSealed: sealJson({ sharedAt: now.toISOString(), toLookAt }),
        })
        .where(eq(checks.id, pay.id));
      const shared = {
        organisationId,
        lettingId,
        actor: { type: 'renter', applicationId },
        subject: { type: 'check', id: pay.id },
      } as const;
      await recordEvent(tx, {
        ...shared,
        type: 'documents.shared',
        data: { checkId: pay.id, documents: rows.length, toLookAt, kept: 0, referees: 0 },
      });
      await recordEvent(tx, {
        ...shared,
        type: 'check.completed',
        data: { checkId: pay.id, kind: 'income', outcome: 'answered' },
      });
      return true;
    });
    return done ?? false;
  } catch (error) {
    sent.clear();
    old = [];
    throw error;
  } finally {
    await dropFiles([...old, ...[...copies.values()].filter((copy) => !sent.has(copy))], store);
  }
}
