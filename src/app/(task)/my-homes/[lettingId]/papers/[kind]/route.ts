import { paperAt } from '@/domain/home-papers/papers';
import { requireMember } from '@/server/auth/member';
import { asFile } from '@/server/home-cards/paper-response';
import { paperForMember } from '@/server/home-cards/papers';

/** A home's BER certificate or advisory report, for its own team to check or print. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ lettingId: string; kind: string }> },
) {
  const { lettingId, kind } = await params;
  const member = await requireMember();
  const paper = paperAt(kind);
  return asFile(paper ? await paperForMember(member, lettingId, paper.kind) : null, kind);
}
