import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { requireMember } from '@/server/auth/member';
import { teamLeaseFor } from '@/server/leases/view';
import { Pack } from './Pack';

export const metadata: Metadata = { title: 'How the home runs' };

/** What comes with the home and how it runs, written once and given with the keys. */
export default async function PackPage({ params }: { params: Promise<{ lettingId: string }> }) {
  const { lettingId } = await params;
  const lease = await teamLeaseFor(await requireMember(), lettingId);
  if (!lease) redirect(`/my-homes/${lettingId}/lease`);
  return <Pack lettingId={lettingId} contents={lease.contents} runs={lease.runs} />;
}
