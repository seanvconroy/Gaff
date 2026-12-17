import { videoTour } from '@/domain/lettings/video-tour';
import { and, desc, eq, isNotNull } from 'drizzle-orm';
import { withOrg } from '@/db/client';
import { lettingDrafts, lettings, organisations } from '@/db/schema';
import { draftAnswersSchema } from '@/domain/lettings/add-letting';
import {
  deposit,
  firstProblem,
  privateSchema,
  rooms,
  type Listing,
} from '@/domain/lettings/private-listing';
import { confirmAddress } from '@/domain/lettings/irish-address';
import { parseEuroToCents } from '@/domain/lettings/new-letting';
import { tidyPhone } from '@/domain/organisations/phone';
import type { Member } from '@/server/auth/member';
import { UserFacingError } from '@/server/errors';
import { startDraftIn, becomeLettingIn } from './drafts';
import { isGaffsDraft } from './drafted-description';
import { photosIn } from './queries';
import { publishPrivateIn } from './go-live';

export function privateAnswers(v: Listing, id: string | null) {
  const f = v.facilities;
  const studio = v.type === 'studio';
  return draftAnswersSchema.parse({
    privateListing: v,
    tourUrl: videoTour(v.tourUrl),
    ...v.address,
    propertyType: v.type,
    point: v.point,
    bedrooms: Math.min(10, rooms(v)),
    bathrooms: v.bathrooms,
    furnished: v.furnishing,
    parking: f.includes('parking') ? 'space' : undefined,
    broadband: f.includes('broadband') ? 'other' : undefined,
    lift: f.includes('lift') || undefined,
    appliances: f.filter((a) => a === 'washing_machine' || a === 'dishwasher' || a === 'dryer'),
    berRating: v.scale && v.rating ? v.rating : undefined,
    berNumber: v.rating !== 'exempt' && v.berNumber.match(/^\d{9}$/) ? v.berNumber : undefined,
    description: v.description.trim() || undefined,
    descriptionByAi: id && isGaffsDraft(id, v.description, v.mark) ? true : undefined,
    criteria: { noPets: v.pets === false, minStayMonths: v.lease || undefined },
    noSmokingIndoors: v.smoking === false,
    rentCents: parseEuroToCents(v.rent) || undefined,
    availableFrom: v.available || undefined,
    listing: {
      street: v.street,
      exactPin: !!(v.street && v.locationConfirmed && v.point),
      showPhone: v.showPhone,
      pets: !!v.pets,
      depositCents: deposit(v) ?? 0,
      single: studio ? 0 : v.single,
      double: studio ? 0 : v.double,
      twin: studio ? 0 : v.twin,
      bikeStorage: f.includes('bikeStorage'),
      stepFree: f.includes('stepFree'),
      gardenPatio: f.includes('garden'),
      balcony: f.includes('balcony'),
      smoking: v.smoking,
    },
  });
}
/** A QR code identifies a draft. Only its creator can use it to pick up the photos. */
export async function privateDraftMedia(member: Member, id: string) {
  if (
    member.organisationKind !== 'private_landlord' ||
    !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(id)
  )
    return null;
  return withOrg(member.organisationId, async (tx) => {
    const [row] = await tx
      .select({ answers: lettingDrafts.answers })
      .from(lettingDrafts)
      .where(and(eq(lettingDrafts.id, id), eq(lettingDrafts.createdBy, member.userId)));
    if (!row?.answers.privateListing) return null;
    return {
      address: row.answers.privateListing.address?.addressLine1,
      photos: await photosIn(tx, { draftId: id }),
    };
  });
}

/** Only suggest a number the landlord has used for listings. Never use a sign-in mobile. */
export async function privatePhone(member: Member) {
  return withOrg(member.organisationId, async (tx) => {
    const [last] = await tx
      .select({ phone: lettings.listingPhone })
      .from(lettings)
      .where(
        and(
          eq(lettings.organisationId, member.organisationId),
          isNotNull(lettings.listingPhone),
          isNotNull(lettings.liveAt),
        ),
      )
      .orderBy(desc(lettings.liveAt))
      .limit(1);
    if (last?.phone) return last.phone;
    const [org] = await tx
      .select({ phone: organisations.phone })
      .from(organisations)
      .where(eq(organisations.id, member.organisationId));
    return org?.phone ?? '';
  });
}
export async function persistPrivate(
  member: Member,
  id: string | null,
  values: Listing,
  publish = false,
) {
  if (member.organisationKind !== 'private_landlord')
    throw new UserFacingError('Switch to your own homes to continue.');
  const v = privateSchema.parse(values);
  if ((!id && v.step !== 2) || !v.address || !confirmAddress(v.address).success)
    throw new UserFacingError('Confirm your address before saving.');
  return withOrg(member.organisationId, async (tx) => {
    if (id) {
      const [row] = await tx
        .select()
        .from(lettingDrafts)
        .where(and(eq(lettingDrafts.id, id), eq(lettingDrafts.createdBy, member.userId)))
        .for('update');
      if (!row?.answers.privateListing)
        throw new UserFacingError('This draft is no longer available.');
    }
    const answers = privateAnswers(v, id);
    if (!id) {
      if (publish) throw new UserFacingError('Save your listing first.');
      return startDraftIn(tx, member, { origin: 'manual', answers });
    }
    const [draft] = await tx
      .update(lettingDrafts)
      .set({ answers, updatedAt: new Date() })
      .where(eq(lettingDrafts.id, id))
      .returning();
    if (!draft) throw new UserFacingError('This draft is no longer available.');
    if (!publish) return { id };
    const photos = await photosIn(tx, { draftId: id });
    if (firstProblem(v, photos.length) !== -1)
      throw new UserFacingError('Check the missing details before publishing.');
    await becomeLettingIn(tx, member, draft, answers, 'go_live');
    return publishPrivateIn(tx, member, id, v.showPhone ? tidyPhone(v.phone) : null);
  });
}
