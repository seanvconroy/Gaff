import type { FileProblem } from '@/domain/documents/files';
import { MOST_BYTES } from '@/domain/home-papers/papers';
import { leaseCopy } from '@/copy/lease';

const problems: Record<FileProblem, string> = {
  not_a_document: 'We couldn’t open that file. Use a PDF or a photo.',
  too_big: leaseCopy.team.tooBig,
  too_many_pages: 'That file has too many pages.',
  empty: 'That file is empty. Choose another.',
};

/** A file from a `FileSlot`, handed on as bytes. Null, or what was wrong with it. */
export async function uploaded(
  data: FormData,
  keep: (bytes: Buffer) => Promise<FileProblem | null>,
): Promise<string | null> {
  const file = data.get('file');
  if (!(file instanceof File)) return problems.empty;
  if (file.size > MOST_BYTES) return problems.too_big;
  const problem = await keep(Buffer.from(await file.arrayBuffer()));
  return problem && problems[problem];
}
