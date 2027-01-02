import { and, eq, isNull, notExists, sql } from 'drizzle-orm';
import type { Tx } from '@/db/client';
import { isOnOldSide } from '@/db/added-homes';
import { applications, lettings } from '@/db/schema';
import { recordEvent } from '@/server/record/events';

type Actor =
  { type: 'person'; userId: string } | { type: 'staff'; userId: string } | { type: 'system' };

/**
 * A home listed on Gaff gets a card, and "Gaff answers" is on for it: publishing it is saying
 * yes. Whoever lets it can switch that off at any time, and it stays listed.
 */
export async function putOnCardsIn(tx: Tx, lettingId: string, actor: Actor): Promise<void> {
  const [home] = await tx
    .update(lettings)
    .set({ answering: 'on', answeringChangedAt: new Date() })
    .where(and(eq(lettings.id, lettingId), isOnOldSide))
    .returning({ organisationId: lettings.organisationId });
  if (!home) return;
  await recordEvent(tx, {
    organisationId: home.organisationId,
    lettingId,
    actor,
    type: 'letting.answering_changed',
    subject: { type: 'letting', id: lettingId },
    data: { answering: 'on' },
  });
}

/**
 * The new letting side has just been switched on for an organisation: its live homes nobody has
 * asked about yet come too. One with renters in it finishes where it started.
 */
export async function moveQuietHomesIn(tx: Tx, actor: Actor): Promise<void> {
  const quiet = await tx
    .select({ id: lettings.id })
    .from(lettings)
    .where(
      and(
        eq(lettings.status, 'live'),
        isOnOldSide,
        isNull(lettings.letAt),
        notExists(
          tx
            .select({ one: sql`1` })
            .from(applications)
            .where(eq(applications.lettingId, lettings.id)),
        ),
      ),
    );
  for (const { id } of quiet) await putOnCardsIn(tx, id, actor);
}
