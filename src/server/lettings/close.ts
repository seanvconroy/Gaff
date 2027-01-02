import { messageArea, renterLine } from '@/domain/lettings/location-visibility';
import { and, eq, gt, inArray, isNotNull, isNull, ne, notInArray, or } from 'drizzle-orm';
import { withOrg } from '@/db/client';
import { addedHomes as lettings } from '@/db/added-homes';
import {
  applications,
  bookings,
  messages,
  offers,
  organisations,
  viewingSlots,
  waitlistOffers,
} from '@/db/schema';
import { LETTING_CLOSED_TEMPLATE, lettingClosedEmail } from '@/copy/templates/closing';
import { deletionDateAfterClosing } from '@/domain/retention/retention';
import { env } from '@/lib/env';
import { irishToday } from '@/lib/format';
import type { Member } from '@/server/auth/member';
import { answeringHomeIn } from '@/server/answering/home';
import { openLeaseIn } from '@/server/leases/state';
import { recordDecision } from '@/server/decisions/record-decision';
import { UserFacingError } from '@/server/errors';
import { queueMessage } from '@/server/messages/outbox';
import { recordEvent } from '@/server/record/events';
import { assertMayActOn } from '@/server/team/permissions';

/**
 * R26 (basic): a person closes a letting as let or withdrawn. It ends everyone's chances, so
 * it's their decision (ADR-0007). Everyone who enquired hears back, future viewings and
 * reminders are cancelled, and every application gets its deletion date (Q3).
 */
export async function closeLetting(
  member: Member,
  lettingId: string,
  outcome: 'let' | 'withdrawn',
): Promise<{ told: number; deleteAfter: string; onCards: boolean }> {
  return withOrg(member.organisationId, async (tx) => {
    await assertMayActOn(tx, member, lettingId, 'listing');
    const [letting] = await tx
      .select()
      .from(lettings)
      .where(eq(lettings.id, lettingId))
      .for('update');
    if (!letting) throw new UserFacingError('We couldn’t find that letting.');
    if (letting.status !== 'live') {
      throw new UserFacingError('Only a letting that’s taking enquiries can be closed.');
    }
    // On the new letting side, a home somebody has been chosen for ends from its card.
    const home = await answeringHomeIn(tx, lettingId);
    if (home && (home.offered || home.isLet || (await openLeaseIn(tx, lettingId)))) {
      throw new UserFacingError(
        'Somebody has been chosen for this home. Its card says what’s next.',
      );
    }
    const [organisation] = await tx
      .select({ name: organisations.name })
      .from(organisations)
      .where(eq(organisations.id, member.organisationId));
    const deleteAfter = deletionDateAfterClosing(irishToday(), env().RETENTION_PERSONAL_DAYS);
    const people = await tx
      .select()
      .from(applications)
      .where(
        and(
          eq(applications.lettingId, lettingId),
          isNull(applications.personalDataDeletedAt),
          ne(applications.status, 'withdrawn'),
          // Somebody already told no has heard, unless they asked to stay on the list.
          home
            ? or(
                notInArray(applications.status, ['not_invited', 'not_chosen', 'declined']),
                isNotNull(applications.staysOnListAt),
              )
            : undefined,
        ),
      );

    const decision = await recordDecision(tx, {
      member,
      kind: 'close_letting',
      lettingId,
      homes: 'listing',
      basis: { outcome, applications: people.length, deleteAfter },
    });
    await tx
      .update(lettings)
      .set({
        status: outcome,
        stage: 'close',
        closedAt: new Date(),
        // Nothing more goes to anyone about it, and its landlord can't choose from it.
        ...(home ? { answering: 'off' as const } : {}),
        // UX-LS-10: a home's page says it has been let, for 30 days from now.
        ...(outcome === 'let' ? { letAt: new Date() } : {}),
      })
      .where(eq(lettings.id, lettingId));
    await tx
      .update(applications)
      .set({ deleteAfter })
      .where(and(eq(applications.lettingId, lettingId), isNull(applications.deleteAfter)));

    // Nothing more goes out about viewings: future bookings, reminders and offers end here.
    const future = await tx
      .select({ id: bookings.id })
      .from(bookings)
      .innerJoin(viewingSlots, eq(viewingSlots.id, bookings.slotId))
      .where(
        and(
          eq(bookings.lettingId, lettingId),
          eq(bookings.status, 'booked'),
          gt(viewingSlots.startsAt, new Date()),
        ),
      );
    if (future.length > 0) {
      await tx
        .update(bookings)
        .set({ status: 'cancelled', cancelledAt: new Date() })
        .where(
          inArray(
            bookings.id,
            future.map((b) => b.id),
          ),
        );
    }
    await tx
      .update(messages)
      .set({ status: 'cancelled' })
      .where(
        and(
          eq(messages.lettingId, lettingId),
          inArray(messages.status, ['scheduled', 'awaiting_approval']),
        ),
      );
    await tx
      .update(waitlistOffers)
      .set({ status: 'closed' })
      .where(and(eq(waitlistOffers.lettingId, lettingId), eq(waitlistOffers.status, 'open')));
    // An offer still open closes with the letting: it can't be accepted any more.
    await tx
      .update(offers)
      .set({ status: 'expired' })
      .where(and(eq(offers.lettingId, lettingId), eq(offers.status, 'open')));

    for (const person of people) {
      await queueMessage(tx, {
        organisationId: member.organisationId,
        lettingId,
        applicationId: person.id,
        kind: 'letting_closed',
        author: 'template',
        templateKey: LETTING_CLOSED_TEMPLATE,
        toAddress: person.email,
        ...lettingClosedEmail({
          renterName: person.fullName,
          operatorName: organisation!.name,
          address: renterLine(letting),
          area: messageArea(letting),
          outcome,
          deleteOn: deleteAfter,
        }),
      });
    }
    await recordEvent(tx, {
      organisationId: member.organisationId,
      lettingId,
      actor: { type: 'person', userId: member.userId },
      type: 'letting.closed',
      subject: { type: 'decision', id: decision.id },
      data: { decisionId: decision.id, outcome, told: people.length, deleteAfter },
    });
    return { told: people.length, deleteAfter, onCards: home !== null };
  });
}
