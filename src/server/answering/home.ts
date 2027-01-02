import { and, eq } from 'drizzle-orm';
import type { Tx } from '@/db/client';
import { lettingPhotos, lettings, organisations, users } from '@/db/schema';
import type { DetailsFrom, LetterFrom, LetterHome } from '@/copy/templates/letters';
import { firstNameOf } from '@/domain/accounts/first-run';
import { sizedPhotoKey } from '@/domain/lettings/photos';
import { mayHaveLogo } from '@/domain/organisations/logo';
import { licenceToShow } from '@/domain/organisations/go-live-gate';
import { env } from '@/lib/env';
import { photoHref } from '@/ports/photo-store';
import { offeredIn } from '@/server/applying/state';
import { papersIn } from '@/server/home-cards/papers';
import { showingOrder } from '@/server/lettings/queries';

/** A home on the new letting side, with everything a letter or a renter's page says about it. */
export interface AnsweringHome {
  id: string;
  organisationId: string;
  answering: 'waiting' | 'on' | 'off';
  /**
   * Whether Gaff may write to anyone for this organisation: an agency is confirmed by someone
   * on Gaff's team first, against the PSRA register.
   */
  mayWrite: boolean;
  from: LetterFrom;
  home: LetterHome;
  /** Somebody has been chosen, and it's offered to them. */
  offered: boolean;
  /** Whoever it was offered to has signed and paid: it's theirs. */
  isLet: boolean;
}

const PHOTO_WIDTH = 1200;

/** Where a browser loads a kept photo from, at the largest size up to a width. */
function photoAt(photo: { storageKey: string; widths: readonly number[] }, most: number): string {
  const width = photo.widths.filter((each) => each <= most).sort((a, b) => b - a)[0];
  return photoHref(width ? sizedPhotoKey(photo.storageKey, width) : photo.storageKey);
}

/** Null for a home someone added to Gaff: the old letting side answers for those. */
export async function answeringHomeIn(tx: Tx, lettingId: string): Promise<AnsweringHome | null> {
  const [row] = await tx
    .select({
      letting: {
        id: lettings.id,
        origin: lettings.origin,
        answering: lettings.answering,
        addressLine1: lettings.addressLine1,
        monthlyRentCents: lettings.monthlyRentCents,
        berRating: lettings.berRating,
        letAt: lettings.letAt,
      },
      organisation: organisations,
      lead: users.name,
    })
    .from(lettings)
    .innerJoin(organisations, eq(organisations.id, lettings.organisationId))
    .leftJoin(users, eq(users.id, lettings.leadUserId))
    .where(eq(lettings.id, lettingId));
  if (row?.letting.origin !== 'enquiry') return null;
  const { letting, organisation } = row;
  const [cover] = await tx
    .select({ storageKey: lettingPhotos.storageKey, widths: lettingPhotos.widths })
    .from(lettingPhotos)
    .where(and(eq(lettingPhotos.lettingId, lettingId), eq(lettingPhotos.kind, 'photo')))
    .orderBy(...showingOrder)
    .limit(1);
  const owner = organisation.kind === 'private_landlord';
  const lead = row.lead?.trim() || organisation.name;
  return {
    id: letting.id,
    organisationId: organisation.id,
    answering: letting.answering ?? 'waiting',
    mayWrite: organisation.kind !== 'agency' || organisation.confirmedAt !== null,
    from: {
      // A private landlord's organisation has only a first name; renters meet the person.
      name: owner ? lead : organisation.name.trim(),
      logo:
        organisation.logoKey && mayHaveLogo(organisation.kind)
          ? photoHref(organisation.logoKey)
          : null,
      licence: licenceToShow(organisation),
      phone: organisation.phone?.trim() || null,
      person: firstNameOf(lead),
      owner,
      privacyUrl: new URL(`/privacy/${organisation.inboundSlug}`, env().APP_URL).toString(),
    },
    home: {
      address: letting.addressLine1,
      monthlyRentCents: letting.monthlyRentCents,
      berRating: letting.berRating,
      photo: cover ? photoAt(cover, PHOTO_WIDTH) : null,
      papers: await papersIn(tx, lettingId),
    },
    offered: (await offeredIn(tx, lettingId)) !== null,
    isLet: letting.letAt !== null,
  };
}

/** How the person letting came by these details: the first place the renter asked. */
export function detailsFrom(sources: readonly string[]): DetailsFrom {
  const [first] = sources;
  return first === 'daft' || first === 'myhome' || first === 'website' ? first : 'gaff';
}
