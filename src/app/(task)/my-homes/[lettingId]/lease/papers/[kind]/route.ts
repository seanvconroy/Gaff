import { requireMember } from '@/server/auth/member';
import { asFile } from '@/server/home-cards/paper-response';
import { type LeasePaper, leasePapers, paperForTeam } from '@/server/leases/view';

export const dynamic = 'force-dynamic';

/** A lease or a paper kept with it, opened by somebody who lets the home. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ lettingId: string; kind: string }> },
) {
  const { lettingId, kind } = await params;
  const member = await requireMember();
  const paper = leasePapers.find((each): each is LeasePaper => each === kind);
  return asFile(paper ? await paperForTeam(member, lettingId, paper) : null, kind);
}
