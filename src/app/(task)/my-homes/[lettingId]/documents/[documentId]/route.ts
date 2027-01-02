import { notFound } from 'next/navigation';
import { requireMember } from '@/server/auth/member';
import { openSharedDocument } from '@/server/documents/letter';

export const dynamic = 'force-dynamic';

/**
 * A work document from whoever the home is offered to, opened by somebody who lets it. It's
 * decrypted here and never cached, and each opening is recorded: who, which, and when.
 */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ lettingId: string; documentId: string }> },
): Promise<Response> {
  const { lettingId, documentId } = await params;
  const opened = await openSharedDocument(await requireMember(), lettingId, documentId);
  if (!opened) notFound();
  return new Response(new Uint8Array(opened.bytes), {
    headers: {
      'content-type': opened.contentType,
      'content-disposition': 'inline',
      'cache-control': 'no-store, private',
      'x-content-type-options': 'nosniff',
    },
  });
}
