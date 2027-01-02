import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import { setViewingCopy as copy } from '@/copy/set-viewing';
import { daysOffered, suggestedTime } from '@/domain/viewings/times';
import { formatDate, formatShortDay, formatTimeRange, irishToday } from '@/lib/format';
import { requireMember } from '@/server/auth/member';
import { viewingToSet } from '@/server/home-viewings/arrange';
import { ActionList, ActionRow } from '@/ui/ActionList';
import { FlowShell, FlowTitle } from '@/ui/FlowShell';
import { InviteMore } from './InviteMore';
import { SetViewing } from './SetViewing';

export const metadata: Metadata = { title: 'Viewings' };

/**
 * A home's viewings: when suits, and who is invited. `?more` is for people who asked since the
 * times were set; `?change` moves a viewing or calls it off.
 */
export default async function ViewingPage({
  params,
  searchParams,
}: {
  params: Promise<{ lettingId: string }>;
  searchParams: Promise<{ more?: string; change?: string }>;
}) {
  const { lettingId } = await params;
  const { more, change } = await searchParams;
  const now = new Date();
  const home = await viewingToSet(await requireMember(), lettingId, now);
  if (!home) notFound();
  const leave = { kind: 'close' as const, href: '/my-homes' };

  if (change !== undefined) {
    const [only] = home.coming;
    const which =
      home.coming.length === 1 ? only : home.coming.find((viewing) => viewing.id === change);
    if (home.coming.length === 0) redirect('/my-homes');
    if (!which) {
      return (
        <FlowShell leave={leave} primary={null}>
          <FlowTitle title={copy.move.which} />
          <ActionList bare>
            {home.coming.map((viewing) => (
              <ActionRow
                key={viewing.id}
                id={`viewing-${viewing.id}`}
                href={`/my-homes/${lettingId}/viewing?change=${viewing.id}`}
                title={formatDate(viewing.startsAt, now)}
                meta={formatTimeRange(viewing.startsAt, viewing.endsAt)}
              />
            ))}
          </ActionList>
        </FlowShell>
      );
    }
    return (
      <SetViewing
        lettingId={lettingId}
        days={dayChoices(now)}
        suggested={suggestedTime(now)}
        today={irishToday(now)}
        people={[]}
        moving={{ id: which.id, day: formatDate(which.startsAt, now), booked: which.booked }}
      />
    );
  }
  if (more !== undefined && home.newcomers.length > 0 && home.coming.length > 0) {
    return <InviteMore lettingId={lettingId} people={home.newcomers} free={home.free} />;
  }
  return (
    <SetViewing
      lettingId={lettingId}
      days={dayChoices(now)}
      suggested={suggestedTime(now)}
      today={irishToday(now)}
      people={home.people}
      moving={null}
    />
  );
}

const dayChoices = (now: Date) =>
  daysOffered(now).map((day) => ({ value: day, label: formatShortDay(day) }));
