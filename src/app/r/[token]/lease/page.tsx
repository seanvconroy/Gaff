import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { frameFrom } from '@/app/_frame/from';
import styles from '@/app/_lease/lease.module.css';
import { SignLease } from '@/app/_lease/SignLease';
import { TermsList } from '@/app/_lease/TermsList';
import { enquiryPageCopy } from '@/copy/enquiry-page';
import { leaseCopy } from '@/copy/lease';
import { emailBehind } from '@/server/home-checks/renter';
import { checksOpen } from '@/server/home-checks/gate';
import { type RenterLeasePage, renterLeaseFor } from '@/server/leases/pages';
import { inboxHint } from '@/server/renter/gate';
import { EnquiryFrame, Told } from '@/ui/EnquiryFrame';
import { CopyRows, LinkRows } from '@/ui/Rows';
import { SubmitButton } from '@/ui/SubmitButton';
import { leaseSays } from '../_enquiry/LeaseSays';
import { toRenterPage } from '../back';
import { CodeGate } from '../CodeGate';
import { paidAction, rangAction, settleAction, signAction } from '../lease-actions';

export const metadata: Metadata = { title: 'Your lease' };
export const dynamic = 'force-dynamic';

const { renter: copy } = leaseCopy;
const STEPS = 5;

/**
 * A renter's lease, from signing to the keys, behind the six-digit code: what they sign, where
 * the money goes, and their papers afterwards. Where the money goes is shown here and never
 * written in an email or a text.
 */
export default async function RenterLease({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const page = await renterLeaseFor(token);
  if (!page) toRenterPage(token);
  const { home, lease } = page;
  const { at } = lease.standing;
  const isOpen = await checksOpen(token);
  const step = at === 'sign' || at === 'signed' ? 4 : at === 'keys' ? undefined : 5;
  return (
    <EnquiryFrame
      from={frameFrom(home.from)}
      photo={at === 'keys' ? home.home.photo : null}
      progress={step ? { step, of: STEPS, name: enquiryPageCopy.progress(step, STEPS) } : undefined}
      address={home.home.address}
      {...saysNow(page, isOpen)}
      action={isOpen ? <Act token={token} page={page} /> : undefined}
    >
      {isOpen ? (
        <Inside token={token} page={page} />
      ) : (
        <CodeGate token={token} sentTo={inboxHint((await emailBehind(token)) ?? '')} />
      )}
    </EnquiryFrame>
  );
}

const isRinging = ({ lease, payInto }: RenterLeasePage) =>
  lease.standing.at === 'pay' && payInto?.ok === false;

/** An account that changed comes first: nothing is paid until they've rung. */
function saysNow(page: RenterLeasePage, isOpen: boolean) {
  const { payInto, home } = page;
  return isOpen && isRinging(page) && payInto?.ok === false
    ? { title: copy.ringTitle, line: copy.ring(payInto.ring, home.from.person) }
    : leaseSays(page);
}

function Act({ token, page }: { token: string; page: RenterLeasePage }): ReactNode {
  const { lease, payInto } = page;
  const { at } = lease.standing;
  if (at === 'sign' && !lease.onPaper) {
    return (
      <SignLease
        name={lease.signAs}
        document={lease.document}
        sign={signAction.bind(null, token, lease.id)}
        settle={settleAction.bind(null, token)}
      />
    );
  }
  if (at !== 'pay' || !payInto) return null;
  return payInto.ok ? (
    <>
      <form action={paidAction.bind(null, token, lease.id)}>
        <SubmitButton fullWidth>{copy.paid}</SubmitButton>
      </form>
      <p className={styles.foot}>{copy.never}</p>
    </>
  ) : (
    <form action={rangAction.bind(null, token, lease.id)}>
      <SubmitButton fullWidth>{copy.rang}</SubmitButton>
    </form>
  );
}

function Inside({ token, page }: { token: string; page: RenterLeasePage }): ReactNode {
  const { lease, payInto, home } = page;
  const { at } = lease.standing;
  if (at === 'sign' || at === 'signed') return <TermsList terms={lease.terms} />;
  const papers =
    lease.papers.length > 0 ? (
      <LinkRows
        label={copy.yourPapers}
        rows={lease.papers.map((kind) => ({
          href: `/r/${token}/lease/papers/${kind}`,
          title: copy.papers[kind],
          line: null,
          newTab: true,
        }))}
      />
    ) : null;
  if (at !== 'keys') {
    return (
      <>
        {payInto?.ok ? (
          <div className={styles.section}>
            <CopyRows
              label={copy.account}
              rows={[
                { name: copy.name, value: payInto.name },
                { name: copy.iban, value: payInto.iban },
                { name: copy.reference, value: lease.reference },
              ]}
            />
            {payInto.phone ? <p>{copy.check(payInto.phone)}</p> : null}
          </div>
        ) : null}
        {papers}
      </>
    );
  }
  return (
    <>
      {papers}
      {lease.contents ? <Told question={copy.contents} answer={lease.contents} /> : null}
      {lease.runs ? <Told question={copy.runs} answer={lease.runs} /> : null}
      {home.from.phone ? <Told question={copy.contact} answer={home.from.phone} /> : null}
    </>
  );
}
