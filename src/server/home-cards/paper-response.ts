import type { PaperFile } from './papers';

const endings: Record<string, string> = { 'image/jpeg': 'jpg', 'image/png': 'png' };

/** A paper, opened in the browser. Its type was read from its bytes: a PDF, a JPG or a PNG. */
export function asFile(paper: PaperFile | null, name: string): Response {
  if (!paper) return new Response('Not found', { status: 404 });
  return new Response(new Uint8Array(paper.bytes), {
    headers: {
      'Content-Type': paper.contentType,
      'Content-Disposition': `inline; filename="${name}.${endings[paper.contentType] ?? 'pdf'}"`,
      'Cache-Control': 'private, no-store',
      'X-Content-Type-Options': 'nosniff',
    },
  });
}
