import { inflateSync } from 'node:zlib';
import sharp from 'sharp';
import { z } from 'zod';
import { documentStore } from '@/adapters/documents';
import {
  documentTypes,
  fileProblem,
  MAX_DOCUMENT_BYTES,
  pdfPagesIn,
  savedByEditor,
  sniffDocumentType,
  type DocumentType,
  type FileProblem,
} from '@/domain/documents/files';
import { openBytes, sealBytes } from '@/lib/crypto';
import type { DocumentStore, DocumentUploadTarget } from '@/ports/document-store';

/**
 * P36, P53 (BA-16): a renter's document as Gaff keeps it. What it is is read from its bytes; a
 * PDF's pages are counted; a photo is made again from its pixels the right way up, so nothing
 * that says where, when or with what it was taken survives (as the photo pipeline does,
 * ADR-0023). It is then encrypted with Gaff's own key and kept under a key that names nobody.
 * This is the only code that uses the document store.
 */
export interface PreparedDocument {
  type: DocumentType;
  pages: number;
  /** The file as it is read and kept: a PDF as sent, a photo upright with no metadata. */
  bytes: Buffer;
  /** It was last saved by a program for changing pictures or PDFs. */
  edited: boolean;
}

/** Page objects are small. A longer stream is a picture, or a small file made to unpack huge. */
const MOST_OF_A_STREAM = 4 * 1024 * 1024;
const MOST_OF_A_FILE = 48 * 1024 * 1024;

/** A PDF's text, with each compressed stream inflated, so pages in object streams count. */
export function pdfText(bytes: Buffer): string {
  const raw = bytes.toString('latin1');
  const parts = [raw];
  let left = MOST_OF_A_FILE;
  let at = 0;
  while (left > 0) {
    const filter = raw.indexOf('/FlateDecode', at);
    const opens = filter < 0 ? -1 : raw.indexOf('stream', filter);
    const end = opens < 0 ? -1 : raw.indexOf('endstream', opens + 6);
    if (end < 0) break;
    at = end + 'endstream'.length;
    const start = opens + 6 + (raw.startsWith('\r\n', opens + 6) ? 2 : 1);
    const most = Math.min(MOST_OF_A_STREAM, left);
    try {
      const inflated = inflateSync(bytes.subarray(start, end), { maxOutputLength: most });
      left -= inflated.length;
      parts.push(inflated.toString('latin1'));
    } catch (error) {
      // Too long to be pages, or not deflated (or damaged): nothing in it we can count.
      if ((error as NodeJS.ErrnoException).code === 'ERR_BUFFER_TOO_LARGE') left -= most;
    }
  }
  return parts.join('\n');
}

const reading = { limitInputPixels: 80_000_000, failOn: 'error' as const };

export async function prepareDocument(
  input: Buffer,
): Promise<{ ok: true; document: PreparedDocument } | { ok: false; problem: FileProblem }> {
  const type = sniffDocumentType(input);
  const text = type === 'application/pdf' ? pdfText(input) : '';
  const pages = type === 'application/pdf' ? pdfPagesIn(text) : type ? 1 : 0;
  const problem = fileProblem({ bytes: input.length, type, pages });
  if (problem || !type) return { ok: false, problem: problem ?? 'not_a_document' };
  if (type === 'application/pdf') {
    return { ok: true, document: { type, pages, bytes: input, edited: savedByEditor({ text }) } };
  }
  try {
    const { exif, xmp } = await sharp(input, reading).metadata();
    const edited = savedByEditor({
      text: xmp?.toString('latin1') ?? '',
      exif: exif?.toString('latin1'),
    });
    const upright = sharp(input, reading).rotate();
    const bytes =
      type === 'image/png'
        ? await upright.png().toBuffer()
        : await upright.jpeg({ quality: 88, mozjpeg: true }).toBuffer();
    return { ok: true, document: { type, pages: 1, bytes, edited } };
  } catch {
    return { ok: false, problem: 'not_a_document' };
  }
}

/** Encrypts the file and keeps it under a new key. Returns the key. */
export async function keepFile(
  document: { bytes: Buffer; type: string },
  store: DocumentStore = documentStore(),
): Promise<string> {
  const key = `documents/${crypto.randomUUID()}`;
  await store.put(key, {
    bytes: sealBytes(document.bytes),
    contentType: 'application/octet-stream',
  });
  return key;
}

/** The file under this key, decrypted, or null if it's gone. */
export async function readFile(
  key: string,
  store: DocumentStore = documentStore(),
): Promise<Buffer | null> {
  const found = await store.get(key);
  return found ? openBytes(found.bytes) : null;
}

/** P41: a second, separate object for the letter, so deleting one never touches the other. */
export async function copyFile(
  key: string,
  store: DocumentStore = documentStore(),
): Promise<string | null> {
  const found = await store.get(key);
  if (!found) return null;
  const copy = `documents/${crypto.randomUUID()}`;
  await store.put(copy, found);
  return copy;
}

export async function dropFiles(
  keys: ReadonlyArray<string | null>,
  store: DocumentStore = documentStore(),
): Promise<void> {
  const present = keys.filter((key): key is string => key !== null);
  if (present.length > 0) await store.remove(present);
}

/** P36: where the browser sends a 10 MB document itself, where the store can sign one. */
export function uploadKey(uploadId: string): string {
  return `uploads/${uploadId}`;
}

/** Where the browser sends a file, or why it shouldn't. */
export type UploadStart =
  | { via: 'server' }
  | { via: 'store'; uploadId: string; target: DocumentUploadTarget }
  | { via: 'none'; problem: FileProblem };

/**
 * P36: a file goes straight to the store where the store can sign an upload (Supabase), so
 * 10 MB never passes through a function's request limit. Elsewhere it comes through Gaff's own
 * route. The caller has checked that the link stands.
 */
export async function startUpload(
  file: { contentType: string; bytes: number },
  store: DocumentStore = documentStore(),
): Promise<UploadStart> {
  if (!store.signedUpload) return { via: 'server' };
  if (!(documentTypes as readonly string[]).includes(file.contentType)) {
    return { via: 'none', problem: 'not_a_document' };
  }
  if (file.bytes <= 0) return { via: 'none', problem: 'empty' };
  if (file.bytes > MAX_DOCUMENT_BYTES) return { via: 'none', problem: 'too_big' };
  const uploadId = crypto.randomUUID();
  return {
    via: 'store',
    uploadId,
    target: await store.signedUpload(uploadKey(uploadId), file.contentType),
  };
}

/** What the browser sent to the store, taken out of it: Gaff keeps a copy of its own. */
export async function takeUpload(
  uploadId: string,
  store: DocumentStore = documentStore(),
): Promise<{ bytes: Buffer } | { problem: FileProblem }> {
  const key = uploadKey(z.uuid().parse(uploadId));
  try {
    const sent = await store.get(key);
    if (!sent) return { problem: 'empty' };
    if (sent.bytes.length > MAX_DOCUMENT_BYTES) return { problem: 'too_big' };
    return { bytes: Buffer.from(sent.bytes) };
  } finally {
    await store.remove([key]);
  }
}
