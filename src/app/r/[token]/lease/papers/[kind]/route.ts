import { asFile } from '@/server/home-cards/paper-response';
import { checksOpen } from '@/server/home-checks/gate';
import { type LeasePaper, leasePaperForRenter, leasePapers } from '@/server/leases/view';

export const dynamic = 'force-dynamic';

/** A renter's lease, or a paper with it, past their six-digit code. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ token: string; kind: string }> },
) {
  const { token, kind } = await params;
  if (!(await checksOpen(token))) {
    return Response.redirect(new URL(`/r/${token}/lease`, request.url), 303);
  }
  const paper = leasePapers.find((each): each is LeasePaper => each === kind);
  return asFile(paper ? await leasePaperForRenter(token, paper) : null, kind);
}
