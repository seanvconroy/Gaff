import { requireMember } from '@/server/auth/member';
import { asFile } from '@/server/home-cards/paper-response';
import { openOwnLease } from '@/server/leases/own';

export const dynamic = 'force-dynamic';

/** The agency's own lease, as it was uploaded. */
export async function GET() {
  return asFile(await openOwnLease(await requireMember()), 'lease');
}
