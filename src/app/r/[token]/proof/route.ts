import { NextResponse } from 'next/server';
import { MAX_DOCUMENT_BYTES } from '@/domain/documents/files';
import { env } from '@/lib/env';
import { checksOpen } from '@/server/home-checks/gate';
import { addPaper } from '@/server/home-checks/papers';

export const dynamic = 'force-dynamic';

/**
 * One document for "Show you can pay the rent", sent through Gaff's own server where the store
 * can't sign an upload (development and tests). Elsewhere the browser sends it straight to the
 * private bucket (`startPaperAction`). Not from a link alone.
 */
export async function POST(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
): Promise<Response> {
  const { token } = await params;
  const answer = (problem: string | null) => NextResponse.json({ problem });
  // Only Gaff's own pages send here, as for a server action: never another site's form.
  const origin = request.headers.get('origin');
  if (origin && origin !== new URL(env().APP_URL).origin) {
    return new NextResponse(null, { status: 403 });
  }
  // The form, the file and its boundary: a little over the file's own limit.
  if (Number(request.headers.get('content-length') ?? 0) > MAX_DOCUMENT_BYTES + 64 * 1024) {
    return answer('too_big');
  }
  if (!(await checksOpen(token))) return answer('link');
  let form: FormData;
  try {
    form = await request.formData();
  } catch {
    return answer('failed');
  }
  const file = form.get('file');
  if (!(file instanceof File) || file.size === 0) return answer('empty');
  if (file.size > MAX_DOCUMENT_BYTES) return answer('too_big');
  return answer(
    await addPaper(token, {
      way: String(form.get('way') ?? ''),
      bytes: Buffer.from(await file.arrayBuffer()),
    }),
  );
}
