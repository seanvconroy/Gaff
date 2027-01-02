import { asFile } from '@/server/home-cards/paper-response';
import { landlordLeaseFor, landlordLeaseOpen } from '@/server/leases/pages';
import { type LeasePaper, leasePaperForLandlord, leasePapers } from '@/server/leases/view';

export const dynamic = 'force-dynamic';

/** A landlord's copy of their lease, past the code from their own inbox. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ token: string; kind: string }> },
) {
  const { token, kind } = await params;
  const page = await landlordLeaseFor(token);
  if (!page || !(await landlordLeaseOpen(token, page.email))) {
    return Response.redirect(new URL(`/l/${token}/lease`, request.url), 303);
  }
  const paper = leasePapers.find((each): each is LeasePaper => each === kind);
  return asFile(paper ? await leasePaperForLandlord(token, paper) : null, kind);
}
