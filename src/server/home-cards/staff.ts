import { and, asc, eq, inArray, isNotNull } from 'drizzle-orm';
import { z } from 'zod';
import { db, scopeToOrg } from '@/db/client';
import { memberships, organisations, users } from '@/db/schema';
import { normaliseEmail } from '@/domain/enquiries/parse';
import type { Staff } from '@/server/auth/staff';
import { UserFacingError } from '@/server/errors';
import { moveQuietHomesIn } from './listed';
import { recordEvent } from '@/server/record/events';

/** The organisations on the new letting side, for Gaff's team. */
export async function onNewLetting(_staff: Staff) {
  return db()
    .select({
      organisationId: organisations.id,
      name: organisations.name,
      kind: organisations.kind,
      since: organisations.newLettingSince,
    })
    .from(organisations)
    .where(isNotNull(organisations.newLettingSince))
    .orderBy(asc(organisations.newLettingSince));
}

async function setNewLetting(staff: Staff, ids: readonly string[], on: boolean): Promise<void> {
  for (const organisationId of ids) {
    await db().transaction(async (tx) => {
      await scopeToOrg(tx, organisationId);
      const [organisation] = await tx
        .select({ since: organisations.newLettingSince })
        .from(organisations)
        .where(eq(organisations.id, organisationId))
        .for('update');
      if (!organisation || (organisation.since !== null) === on) return;
      await tx
        .update(organisations)
        .set({ newLettingSince: on ? new Date() : null })
        .where(eq(organisations.id, organisationId));
      await recordEvent(tx, {
        organisationId,
        actor: { type: 'staff', userId: staff.userId },
        type: 'organisation.new_letting_set',
        data: { on },
      });
      if (on) await moveQuietHomesIn(tx, { type: 'staff', userId: staff.userId });
    });
  }
}

/** Switches it on for whoever lets with this email: the organisations they're an admin of. */
export async function switchOnNewLetting(staff: Staff, email: string): Promise<void> {
  const parsed = z.email().safeParse(email.trim());
  if (!parsed.success) throw new UserFacingError('Enter an email address.');
  const theirs = await db()
    .select({ organisationId: memberships.organisationId })
    .from(memberships)
    .innerJoin(users, eq(users.id, memberships.userId))
    .where(
      and(
        inArray(users.email, [parsed.data.toLowerCase(), normaliseEmail(parsed.data)]),
        eq(memberships.role, 'admin'),
      ),
    );
  if (theirs.length === 0) throw new UserFacingError('Nobody lets homes with that email.');
  await setNewLetting(
    staff,
    theirs.map((each) => each.organisationId),
    true,
  );
}

/** Switches it off. Homes its enquiries made stay, and show again if it's switched back on. */
export async function switchOffNewLetting(staff: Staff, organisationId: string): Promise<void> {
  await setNewLetting(staff, [z.uuid().parse(organisationId)], false);
}
