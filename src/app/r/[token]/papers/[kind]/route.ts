import { paperAt } from '@/domain/home-papers/papers';
import { paperForRenter } from '@/server/home-cards/papers';
import { asFile } from '@/server/home-cards/paper-response';

/** A home's BER certificate or advisory report, opened from a renter's own link. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ token: string; kind: string }> },
) {
  const { token, kind } = await params;
  const paper = paperAt(kind);
  return asFile(paper ? await paperForRenter(token, paper.kind) : null, kind);
}
