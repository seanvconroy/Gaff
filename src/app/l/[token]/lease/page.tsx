import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { frameFrom } from '@/app/_frame/from';
import { SignLease } from '@/app/_lease/SignLease';
import { TermsList } from '@/app/_lease/TermsList';
import { CodeGate } from '@/app/r/[token]/CodeGate';
import { leaseCopy } from '@/copy/lease';
import { landlordLeaseFor, landlordLeaseOpen } from '@/server/leases/pages';
import { inboxHint } from '@/server/renter/gate';
import { EnquiryFrame } from '@/ui/EnquiryFrame';
import { LinkRows } from '@/ui/Rows';
import { settleAction, signAction } from '../lease-actions';
import { landlordSays } from '../lease-says';

export const metadata: Metadata = { title: 'The lease' };
export const dynamic = 'force-dynamic';

/** A landlord's turn to sign, last of everyone, behind a code sent to their own inbox. */
export default async function LandlordLease({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const page = await landlordLeaseFor(token);
  if (!page) redirect(`/l/${token}`);
  const { home, lease, email } = page;
  const isOpen = await landlordLeaseOpen(token, email);
  return (
    <EnquiryFrame
      from={frameFrom(home.from)}
      photo={null}
      address={home.home.address}
      {...landlordSays(page)}
      action={
        isOpen && lease.isTurn && lease.signAs && !lease.onPaper ? (
          <SignLease
            name={lease.signAs}
            document={lease.document}
            sign={signAction.bind(null, token, lease.id)}
            settle={settleAction.bind(null, token)}
          />
        ) : undefined
      }
    >
      {isOpen ? (
        <>
          <TermsList terms={lease.terms} />
          {lease.hasCopy ? (
            <LinkRows
              label={leaseCopy.terms.label}
              rows={[
                {
                  href: `/l/${token}/lease/papers/signed`,
                  title: leaseCopy.landlord.copy,
                  line: null,
                  newTab: true,
                },
              ]}
            />
          ) : null}
        </>
      ) : (
        <CodeGate token={token} sentTo={inboxHint(email)} />
      )}
    </EnquiryFrame>
  );
}
