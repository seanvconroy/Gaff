import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { leaseCopy } from '@/copy/lease';
import { formatDate } from '@/lib/format';
import { requireMember } from '@/server/auth/member';
import { teamLeaseFor } from '@/server/leases/view';
import { buttonProps } from '@/ui/Button';
import { FlowShell, FlowTitle } from '@/ui/FlowShell';
import { SubmitButton } from '@/ui/SubmitButton';
import { jobDoneAction } from '../actions';

export const metadata: Metadata = { title: 'Take the advert down' };

const copy = leaseCopy.advert;

/** Ten working days to take it down, wherever it is. Gaff can't do it for them. */
export default async function AdvertPage({ params }: { params: Promise<{ lettingId: string }> }) {
  const { lettingId } = await params;
  const lease = await teamLeaseFor(await requireMember(), lettingId);
  const job = lease?.jobs.find((each) => each.job === 'advert');
  if (!lease?.receivedAt || !job) redirect(`/my-homes/${lettingId}/lease`);
  return (
    <FlowShell
      leave={{ kind: 'close', href: '/my-homes' }}
      form={{ action: jobDoneAction.bind(null, lettingId, 'advert') }}
      primary={job.isDone ? null : <SubmitButton fullWidth="phone">{copy.done}</SubmitButton>}
    >
      <FlowTitle title={copy.title} lead={copy.lead(formatDate(job.due))} />
      {lease.advertUrl ? (
        <a
          href={lease.advertUrl}
          target="_blank"
          rel="noopener noreferrer"
          {...buttonProps('secondary', true)}
        >
          {copy.open}
        </a>
      ) : null}
    </FlowShell>
  );
}
