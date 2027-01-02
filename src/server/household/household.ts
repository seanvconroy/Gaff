import { and, asc, eq, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';
import type { Tx } from '@/db/client';
import { applications, householdMembers } from '@/db/schema';
import { normaliseEmail } from '@/domain/enquiries/parse';
import { UserFacingError } from '@/server/errors';
import { recordEvent } from '@/server/record/events';

/**
 * A household renting one home together. Whoever enquired is the application itself; each other
 * adult is a row of their own, so their checks and their signature are theirs. Nobody is asked
 * how the people in a household are related, and nothing here keeps it (Equal Status Acts).
 *
 * These run in the caller's transaction, for the renter's own pages to call once they hold a
 * valid link (`withOrg` for the link's organisation).
 */
const MOST_ADULTS = 10;

const memberSchema = z.object({
  fullName: z.string().trim().min(1, 'Enter their name.').max(120, 'Enter a shorter name.'),
  email: z
    .string()
    .trim()
    .pipe(z.email({ error: 'Enter their email address.' })),
  phone: z.string().trim().max(40).nullish(),
});

/** Everyone else moving in, in the order they were added. */
export async function householdOf(tx: Tx, applicationId: string) {
  return tx
    .select({
      id: householdMembers.id,
      fullName: householdMembers.fullName,
      email: householdMembers.email,
      phone: householdMembers.phone,
    })
    .from(householdMembers)
    .where(
      and(eq(householdMembers.applicationId, applicationId), isNull(householdMembers.removedAt)),
    )
    .orderBy(asc(householdMembers.createdAt), asc(householdMembers.id));
}

/** The application, held for this transaction, if it still holds anybody's details. */
async function openApplication(tx: Tx, applicationId: string) {
  const [application] = await tx
    .select({
      organisationId: applications.organisationId,
      lettingId: applications.lettingId,
      emailNormalised: applications.emailNormalised,
      deletedAt: applications.personalDataDeletedAt,
    })
    .from(applications)
    .where(eq(applications.id, applicationId))
    .for('update');
  if (!application || application.deletedAt) {
    throw new UserFacingError('We couldn’t find that application.');
  }
  return application;
}

/** Adds another adult. Adding someone who's there already changes nothing. */
export async function addHouseholdMemberIn(
  tx: Tx,
  applicationId: string,
  values: { fullName: string; email: string; phone?: string | null },
): Promise<{ memberId: string }> {
  const parsed = memberSchema.safeParse(values);
  if (!parsed.success) {
    const [issue] = parsed.error.issues;
    throw new UserFacingError(issue!.message, String(issue!.path[0]));
  }
  const application = await openApplication(tx, applicationId);
  const emailNormalised = normaliseEmail(parsed.data.email);
  if (emailNormalised === application.emailNormalised) {
    throw new UserFacingError('That’s your own email. Each adult needs one of their own.', 'email');
  }
  const now = await tx
    .select({ id: householdMembers.id, emailNormalised: householdMembers.emailNormalised })
    .from(householdMembers)
    .where(
      and(eq(householdMembers.applicationId, applicationId), isNull(householdMembers.removedAt)),
    );
  const already = now.find((each) => each.emailNormalised === emailNormalised);
  if (already) return { memberId: already.id };
  if (now.length + 2 > MOST_ADULTS) {
    throw new UserFacingError(`A household can have up to ${MOST_ADULTS} adults.`);
  }
  const [member] = await tx
    .insert(householdMembers)
    .values({
      organisationId: application.organisationId,
      applicationId,
      fullName: parsed.data.fullName,
      email: parsed.data.email,
      emailNormalised,
      phone: parsed.data.phone || null,
      // Several are added in one transaction, and keep the order they were given in.
      createdAt: sql`clock_timestamp()`,
    })
    .returning({ id: householdMembers.id });
  await recordEvent(tx, {
    organisationId: application.organisationId,
    lettingId: application.lettingId,
    actor: { type: 'renter', applicationId },
    type: 'household.member_added',
    subject: { type: 'household_member', id: member!.id },
    data: { applicationId, memberId: member!.id },
  });
  return { memberId: member!.id };
}

/** Someone isn't moving in after all. */
export async function removeHouseholdMemberIn(
  tx: Tx,
  applicationId: string,
  memberId: string,
): Promise<void> {
  const application = await openApplication(tx, applicationId);
  const removed = await tx
    .update(householdMembers)
    .set({ removedAt: new Date() })
    .where(
      and(
        eq(householdMembers.id, memberId),
        eq(householdMembers.applicationId, applicationId),
        isNull(householdMembers.removedAt),
      ),
    )
    .returning({ id: householdMembers.id });
  if (removed.length === 0) return;
  await recordEvent(tx, {
    organisationId: application.organisationId,
    lettingId: application.lettingId,
    actor: { type: 'renter', applicationId },
    type: 'household.member_removed',
    subject: { type: 'household_member', id: memberId },
    data: { applicationId, memberId },
  });
}
