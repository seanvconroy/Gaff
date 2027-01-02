import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { SignLease } from '@/app/_lease/SignLease';
import { TermsList } from '@/app/_lease/TermsList';
import { leaseCopy } from '@/copy/lease';
import { requireMember } from '@/server/auth/member';
import { teamLeaseFor } from '@/server/leases/view';
import { FlowShell, FlowTitle } from '@/ui/FlowShell';
import { settleAction, signAction } from '../actions';

export const metadata: Metadata = { title: 'Sign the lease' };

/** An owner signing for their own home, or an agent the landlord has asked to. */
export default async function SignPage({ params }: { params: Promise<{ lettingId: string }> }) {
  const { lettingId } = await params;
  const lease = await teamLeaseFor(await requireMember(), lettingId);
  const me = lease?.signers.find((each) => each.id === lease.mySignerId);
  // Signed, or not theirs to sign: how it stands is on the lease's own page.
  if (!lease?.isMyTurn || !me) redirect(`/my-homes/${lettingId}/lease`);
  return (
    <FlowShell leave={{ kind: 'close', href: '/my-homes' }} primary={null}>
      <FlowTitle title={leaseCopy.sign.landlordTitle} lead={lease.home.home.address} />
      <TermsList terms={lease.terms} />
      <SignLease
        name={me.name}
        document={lease.document}
        sign={signAction.bind(null, lettingId, lease.id)}
        settle={settleAction.bind(null, lease.id)}
      />
    </FlowShell>
  );
}
