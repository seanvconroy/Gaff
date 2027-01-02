'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import type { FileProblem } from '@/domain/documents/files';
import {
  type HomePaperKind,
  homePapers,
  MOST_BYTES,
  PAPER_TOO_BIG,
} from '@/domain/home-papers/papers';
import { formValues } from '@/lib/forms';
import { requireMember } from '@/server/auth/member';
import { UserFacingError } from '@/server/errors';
import { saveHomeDetails } from '@/server/home-cards/details';
import { addPaper, removePaper } from '@/server/home-cards/papers';

const problems: Record<FileProblem, string> = {
  not_a_document: 'We couldn’t open that file. Use a PDF or a photo.',
  too_big: PAPER_TOO_BIG,
  too_many_pages: 'That file has too many pages. Use one of 10 pages or fewer.',
  empty: 'That file is empty. Choose another.',
};

/** A BER certificate or advisory report. Null, or what was wrong with the file. */
export async function addPaperAction(
  lettingId: string,
  kind: HomePaperKind,
  data: FormData,
): Promise<string | null> {
  const member = await requireMember();
  const file = data.get('file');
  const paper = homePapers.find((each) => each.kind === kind);
  if (!(file instanceof File) || !paper) return problems.empty;
  if (file.size > MOST_BYTES) return problems.too_big;
  const problem = await addPaper(
    member,
    lettingId,
    paper.kind,
    Buffer.from(await file.arrayBuffer()),
  );
  revalidatePath(`/my-homes/${lettingId}`);
  return problem && problems[problem];
}

export async function removePaperAction(lettingId: string, kind: HomePaperKind): Promise<void> {
  const member = await requireMember();
  const paper = homePapers.find((each) => each.kind === kind);
  if (paper) await removePaper(member, lettingId, paper.kind);
  revalidatePath(`/my-homes/${lettingId}`);
}

/** "Done": photos were kept as each was added, and this keeps the rest. */
export async function saveDetails(lettingId: string, formData: FormData): Promise<void> {
  const member = await requireMember();
  try {
    await saveHomeDetails(member, lettingId, formValues(formData));
  } catch (error) {
    // The home has gone, or they no longer look after it: their homes show that.
    if (!(error instanceof UserFacingError)) throw error;
  }
  redirect('/my-homes');
}
