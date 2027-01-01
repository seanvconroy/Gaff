import { and, count, desc, eq, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { withOrg } from '@/db/client';
import { applications, inboundEmails, lettings } from '@/db/schema';
import { firstNameOf } from '@/domain/accounts/first-run';
import { cardFor, type HomeCard } from '@/domain/home-cards/card';
import type { Member } from '@/server/auth/member';
import { UserFacingError } from '@/server/errors';
import { recordEvent } from '@/server/record/events';
import { assertMayActOn } from '@/server/team/permissions';

export interface HomeCardOnScreen extends HomeCard {
  id: string;
  address: string;
  /** Whether they may press its button: they lead it, help with it, or are an admin. */
  mayAct: boolean;
}

export interface MyHomes {
  cards: HomeCardOnScreen[];
  /** Emails nobody could place, which wait in Inbox. */
  unplaced: number;
  /** Homes added to Gaff the old way, still on their own screens. */
  addedHomes: number;
}

/** The new letting side's one screen: a card for each home, what needs someone first. */
export async function myHomes(member: Member): Promise<MyHomes> {
  return withOrg(member.organisationId, async (tx) => {
    const open = await tx
      .select({
        id: lettings.id,
        origin: lettings.origin,
        address: lettings.addressLine1,
        answering: lettings.answering,
        leadUserId: lettings.leadUserId,
      })
      .from(lettings)
      .where(inArray(lettings.status, ['draft', 'live']))
      .orderBy(desc(lettings.createdAt));
    const homes = open.filter((home) => home.origin === 'enquiry');
    const people =
      homes.length === 0
        ? []
        : await tx
            .select({ lettingId: applications.lettingId, name: applications.fullName })
            .from(applications)
            .where(
              and(
                inArray(
                  applications.lettingId,
                  homes.map((home) => home.id),
                ),
                isNull(applications.personalDataDeletedAt),
              ),
            )
            .orderBy(desc(applications.firstEnquiredAt));
    const [unplaced] = await tx
      .select({ n: count() })
      .from(inboundEmails)
      .where(eq(inboundEmails.status, 'needs_attention'));
    const cards = homes.map((home) => ({
      id: home.id,
      address: home.address,
      mayAct: member.role === 'admin' || home.leadUserId === member.userId,
      ...cardFor({
        answering: home.answering ?? 'waiting',
        asked: people
          .filter((person) => person.lettingId === home.id)
          .map((person) => firstNameOf(person.name)),
      }),
    }));
    return {
      // What needs someone first; the sort keeps the newest first within each.
      cards: cards.sort((a, b) => Number(b.needsYou) - Number(a.needsYou)),
      unplaced: unplaced?.n ?? 0,
      addedHomes: open.length - homes.length,
    };
  });
}

/** "Gaff answers", switched on or off for one home by someone who may act on it. */
export async function setAnswering(
  member: Member,
  lettingId: string,
  answering: 'on' | 'off',
): Promise<void> {
  if (!z.uuid().safeParse(lettingId).success) {
    throw new UserFacingError('We couldn’t find that home.');
  }
  await withOrg(member.organisationId, async (tx) => {
    const [home] = await tx
      .select({ origin: lettings.origin, answering: lettings.answering })
      .from(lettings)
      .where(eq(lettings.id, lettingId))
      .for('update');
    if (home?.origin !== 'enquiry') throw new UserFacingError('We couldn’t find that home.');
    await assertMayActOn(tx, member, lettingId, 'any');
    // Pressed twice, or by two people at once: once is enough.
    if (home.answering === answering) return;
    await tx
      .update(lettings)
      .set({ answering, answeringChangedAt: new Date() })
      .where(eq(lettings.id, lettingId));
    await recordEvent(tx, {
      organisationId: member.organisationId,
      lettingId,
      actor: { type: 'person', userId: member.userId },
      type: 'letting.answering_changed',
      subject: { type: 'letting', id: lettingId },
      data: { answering },
    });
  });
}
