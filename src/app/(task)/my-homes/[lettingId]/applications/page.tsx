import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { Choose } from '@/app/_choosing/Choose';
import { choosingCopy } from '@/copy/choosing';
import { teamChecksCopy } from '@/copy/home-checks';
import { applicationsFor } from '@/server/applying/landlord';
import { requireMember } from '@/server/auth/member';
import { homeChecksFor } from '@/server/home-checks/team';
import { settlePersonIdentity } from '@/server/identity/provider-results';
import { teamLeaseFor } from '@/server/leases/view';
import { leaseCopy } from '@/copy/lease';
import { ButtonLink } from '@/ui/Button';
import { FlowShell, FlowTitle } from '@/ui/FlowShell';
import { formClass } from '@/ui/Form';
import { Households } from '@/ui/Households';
import { SubmitButton } from '@/ui/SubmitButton';
import { choose, showWhoYouAre } from './actions';
import { SendToLandlord, WhoOwnsIt } from './SendToLandlord';
import { TakeBack } from './TakeBack';
import { TeamChecks } from './TeamChecks';

export const metadata: Metadata = { title: 'Applications' };

const { list, choose: choosing, offered } = choosingCopy;

/**
 * Who is applying for a home. An owner chooses here; an agent sends them to the landlord, or
 * with `?told` enters whom the landlord chose. Once it's offered, it says to whom.
 */
export default async function ApplicationsPage({
  params,
  searchParams,
}: {
  params: Promise<{ lettingId: string }>;
  searchParams: Promise<{ told?: string; id_problem?: string }>;
}) {
  const { lettingId } = await params;
  const { told, id_problem } = await searchParams;
  const member = await requireMember();
  const view = await applicationsFor(member, lettingId);
  if (!view) notFound();
  const { home, households, landlord } = view;
  const leave = { kind: 'close' as const, href: '/my-homes' };
  const here = `/my-homes/${lettingId}/applications`;

  if (view.offered) {
    // Once a lease is out, where it stands is the page to be on.
    if (await teamLeaseFor(member, lettingId)) redirect(`/my-homes/${lettingId}/lease`);
    let checks = await homeChecksFor(member, lettingId);
    if (checks?.needsOwnId) {
      // Back from the ID service: its result is read now, in case its own word is on the way.
      await settlePersonIdentity(member.userId);
      checks = await homeChecksFor(member, lettingId);
    }
    return (
      <FlowShell
        leave={leave}
        primary={
          checks?.isReady ? (
            <ButtonLink href={`/my-homes/${lettingId}/lease`} variant="primary" fullWidth="phone">
              {leaseCopy.send.button}
            </ButtonLink>
          ) : null
        }
      >
        <FlowTitle
          title={
            checks?.isReady
              ? teamChecksCopy.ready(view.offered.name)
              : offered.title(view.offered.name)
          }
          lead={
            checks ? (checks.isReady ? teamChecksCopy.readyLine : teamChecksCopy.underWay) : null
          }
        />
        {checks?.needsOwnId ? (
          <form action={showWhoYouAre.bind(null, lettingId)} className={formClass}>
            <p>{id_problem ? teamChecksCopy.ownId.none : teamChecksCopy.ownId.line}</p>
            {id_problem ? null : (
              <SubmitButton fullWidth>{teamChecksCopy.ownId.button}</SubmitButton>
            )}
          </form>
        ) : null}
        {checks ? <TeamChecks lettingId={lettingId} checks={checks} /> : null}
        <TakeBack lettingId={lettingId} who={view.offered.name} />
      </FlowShell>
    );
  }
  if (households.length === 0) {
    return (
      <FlowShell leave={leave} primary={null}>
        <FlowTitle title={list.empty} />
      </FlowShell>
    );
  }
  if (home.from.owner || told !== undefined) {
    const title = home.from.owner ? choosing.title(null) : choosing.agentTitle;
    return (
      <FlowShell leave={home.from.owner ? leave : { kind: 'back', href: here }} primary={null}>
        <FlowTitle title={title} />
        <Choose title={title} households={households} choose={choose.bind(null, lettingId)} />
      </FlowShell>
    );
  }
  const who = { lettingId, current: view.landlords, known: view.known };
  const isSent = view.asked && view.fresh === 0;
  return (
    <FlowShell
      leave={leave}
      primary={
        landlord === null ? (
          <WhoOwnsIt {...who} label={list.send(null)} />
        ) : isSent ? null : (
          <SendToLandlord
            lettingId={lettingId}
            label={view.asked ? list.sendFresh(view.fresh) : list.send(landlord)}
          />
        )
      }
    >
      <FlowTitle
        title={list.title(households.length)}
        lead={
          landlord === null
            ? list.line
            : isSent
              ? list.lineSent(landlord)
              : list.lineKnown(landlord)
        }
      />
      <Households label={list.title(households.length)} households={households} />
      <div>
        <ButtonLink href={`${here}?told=1`} variant="quiet" fullWidth>
          {list.told}
        </ButtonLink>
        {landlord === null ? null : <WhoOwnsIt {...who} label={list.change} variant="quiet" />}
      </div>
    </FlowShell>
  );
}
