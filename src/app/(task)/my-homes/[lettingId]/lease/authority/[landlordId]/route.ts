import { requireMember } from '@/server/auth/member';
import { asFile } from '@/server/home-cards/paper-response';
import { openAuthority } from '@/server/leases/own';

export const dynamic = 'force-dynamic';

/** The letter in which a landlord asked their agent to sign for them. */
export async function GET(
  _request: Request,
  { params }: { params: Promise<{ lettingId: string; landlordId: string }> },
) {
  const { lettingId, landlordId } = await params;
  return asFile(await openAuthority(await requireMember(), lettingId, landlordId), 'authority');
}
