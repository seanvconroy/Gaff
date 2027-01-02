import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { withOrg } from '@/db/client';
import { lettings, organisations } from '@/db/schema';
import type { HomePaperKind } from '@/domain/home-papers/papers';
import { berRatings } from '@/domain/lettings/new-letting';
import type { Member } from '@/server/auth/member';
import { UserFacingError } from '@/server/errors';
import { type HomePhoto, photosIn } from '@/server/lettings/queries';
import { setListerPhoneIn } from '@/server/organisations/phone';
import { papersIn } from './papers';
import { recordEvent } from '@/server/record/events';
import { assertMayActOn } from '@/server/team/permissions';

/** The little a home from an enquiry can have added: nothing waits for any of it. */
export interface HomeDetails {
  address: string;
  berRating: string | null;
  photos: HomePhoto[];
  papers: HomePaperKind[];
  /** Asked for only while there's no number on any email, of someone who may set it. */
  asksForPhone: boolean;
}

const notFound = () => new UserFacingError('We couldn’t find that home.');

export async function homeDetails(member: Member, lettingId: string): Promise<HomeDetails | null> {
  if (!z.uuid().safeParse(lettingId).success) return null;
  return withOrg(member.organisationId, async (tx) => {
    const [home] = await tx
      .select({
        origin: lettings.origin,
        address: lettings.addressLine1,
        berRating: lettings.berRating,
        phone: organisations.phone,
      })
      .from(lettings)
      .innerJoin(organisations, eq(organisations.id, lettings.organisationId))
      .where(eq(lettings.id, lettingId));
    if (home?.origin !== 'enquiry') return null;
    return {
      address: home.address,
      berRating: home.berRating,
      photos: await photosIn(tx, { lettingId }),
      papers: await papersIn(tx, lettingId),
      asksForPhone: home.phone === null && member.role === 'admin',
    };
  });
}

const detailsSchema = z.object({
  ber: z.enum(['', ...berRatings]).catch(''),
  phone: z.string().trim().max(40).optional(),
});

export async function saveHomeDetails(
  member: Member,
  lettingId: string,
  values: Record<string, string>,
): Promise<void> {
  if (!z.uuid().safeParse(lettingId).success) throw notFound();
  const { ber, phone } = detailsSchema.parse(values);
  await withOrg(member.organisationId, async (tx) => {
    const [home] = await tx
      .select({ origin: lettings.origin, berRating: lettings.berRating })
      .from(lettings)
      .where(eq(lettings.id, lettingId))
      .for('update');
    if (home?.origin !== 'enquiry') throw notFound();
    await assertMayActOn(tx, member, lettingId, 'any');
    if (phone && member.role === 'admin') await setListerPhoneIn(tx, member, phone);
    const berRating = ber === '' ? null : ber;
    if (berRating === home.berRating) return;
    await tx.update(lettings).set({ berRating }).where(eq(lettings.id, lettingId));
    await recordEvent(tx, {
      organisationId: member.organisationId,
      lettingId,
      actor: { type: 'person', userId: member.userId },
      type: 'letting.details_changed',
      subject: { type: 'letting', id: lettingId },
      data: { step: 'ber' },
    });
  });
}
