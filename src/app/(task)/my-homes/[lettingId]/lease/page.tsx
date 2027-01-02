import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { ReadLease } from '@/app/_lease/ReadLease';
import { TermsList } from '@/app/_lease/TermsList';
import { leaseCopy } from '@/copy/lease';
import { MOST_BYTES } from '@/domain/home-papers/papers';
import { formatEuro, irishToday } from '@/lib/format';
import { hasPasskey } from '@/server/auth/confirm-request';
import { requireMember } from '@/server/auth/member';
import { homeChecksFor } from '@/server/home-checks/team';
import { leaseStartFor } from '@/server/leases/send';
import { type TeamLease, teamLeaseFor } from '@/server/leases/view';
import { ButtonLink, buttonProps } from '@/ui/Button';
import { FileSlot } from '@/ui/FileSlot';
import { FlowShell, FlowTitle } from '@/ui/FlowShell';
import { LinkRows, TickRows } from '@/ui/Rows';
import { TakeBack } from '../applications/TakeBack';
import { TeamChecks } from '../applications/TeamChecks';
import { addSignedAction } from './actions';
import { Part } from './Part';
import { SendLease } from './SendLease';

export const metadata: Metadata = { title: 'The lease' };

const { send, team, card } = leaseCopy;

/**
 * A home's lease: filled in and sent, and after that how it stands, with everything kept with
 * it. `?change` puts one that's out right, and everyone signs the new one.
 */
export default async function LeasePage({
  params,
  searchParams,
}: {
  params: Promise<{ lettingId: string }>;
  searchParams: Promise<{ change?: string; part?: string }>;
}) {
  const { lettingId } = await params;
  const { change, part } = await searchParams;
  const member = await requireMember();
  const lease = await teamLeaseFor(member, lettingId);
  if (lease && (change === undefined || lease.receivedAt)) {
    return <Standing lease={lease} isPart={part !== undefined} />;
  }

  const found = await leaseStartFor(member, lettingId);
  if (!found) notFound();
  const leave = lease
    ? { kind: 'back' as const, href: `/my-homes/${lettingId}/lease` }
    : { kind: 'close' as const, href: '/my-homes' };
  if (!found.ok) {
    return (
      <FlowShell leave={leave} primary={null}>
        <FlowTitle title={send.problems[found.why]} />
      </FlowShell>
    );
  }
  const { start } = found;
  const checks = start.replaces ? null : await homeChecksFor(member, lettingId);
  return (
    <FlowShell leave={leave} primary={null}>
      <FlowTitle
        title={start.replaces ? send.changeTitle : send.title(start.who)}
        lead={start.replaces ? send.changeLead : null}
      />
      {checks ? <TeamChecks lettingId={lettingId} checks={checks} /> : null}
      <SendLease
        lettingId={lettingId}
        start={start}
        today={irishToday()}
        email={member.email}
        hasPasskey={start.needsAccount && (await hasPasskey(member.userId))}
      />
    </FlowShell>
  );
}

function Standing({ lease, isPart }: { lease: TeamLease; isPart: boolean }) {
  const { home, terms, signers, files, receivedAt, signedAt } = lease;
  const here = `/my-homes/${home.id}/lease`;
  const paper = (kind: string) => `${here}/papers/${kind}`;
  const jobs = lease.jobs.filter(({ job }) => receivedAt || job === 'notice' || job === 'pack');
  const isOut = !signedAt;
  const papers = [
    ...(files.includes('signed')
      ? [{ href: paper('signed'), title: team.signedCopy, line: null, newTab: true }]
      : []),
    ...(jobs.some(({ job, isDone }) => job === 'notice' && isDone)
      ? [{ href: paper('notice'), title: team.notice, line: null, newTab: true }]
      : []),
    ...jobs
      .filter(({ job, isDone }) => !isDone || job === 'pack')
      .map(({ job }) => ({
        href: `${here}/${job}`,
        title: leaseCopy.jobs[job].title,
        line: null,
      })),
  ];
  return (
    <FlowShell leave={{ kind: 'close', href: '/my-homes' }} primary={null}>
      <FlowTitle
        title={
          receivedAt ? team.let : signedAt ? team.signed : lease.isMyTurn ? team.yourTurn : team.out
        }
        lead={home.home.address}
      />
      {lease.isMyTurn ? (
        // A plain link: the signing page's own policy comes with its document.
        <a href={`${here}/sign`} {...buttonProps('primary', true)}>
          {card.sign}
        </a>
      ) : null}
      {isOut && lease.onPaper ? (
        <>
          <a
            href={paper('unsigned')}
            target="_blank"
            rel="noopener"
            {...buttonProps('secondary', true)}
          >
            {team.print}
          </a>
          <FileSlot
            name="signed"
            label={team.addCopy}
            hint={team.addCopyHint}
            href={null}
            most={MOST_BYTES}
            tooBig={team.tooBig}
            failed={leaseCopy.failed}
            add={addSignedAction.bind(null, home.id)}
          />
        </>
      ) : null}
      {isOut && !lease.onPaper ? (
        <TickRows
          label={card.signers}
          done={card.hasSigned}
          notYet={card.notSigned}
          rows={signers.map(({ name, signedAt: at }) => ({ name, isDone: at !== null }))}
        />
      ) : null}
      {signedAt && !receivedAt ? (
        <Part
          lettingId={home.id}
          leaseId={lease.id}
          isOpen={isPart}
          arrived={lease.arrivedCents > 0 ? formatEuro(lease.arrivedCents) : null}
        />
      ) : null}
      <TermsList terms={terms} />
      {lease.document && isOut ? <ReadLease document={lease.document} /> : null}
      {papers.length > 0 ? <LinkRows label={leaseCopy.terms.label} rows={papers} /> : null}
      {receivedAt ? null : (
        <div>
          <ButtonLink href={`${here}?change=1`} variant="quiet" fullWidth>
            {team.change}
          </ButtonLink>
          <TakeBack lettingId={home.id} who={lease.who} />
        </div>
      )}
    </FlowShell>
  );
}
