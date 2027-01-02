import { and, eq } from 'drizzle-orm';
import type { Tx } from '@/db/client';
import { bookings, lettingPhotos, lettings, organisations, users } from '@/db/schema';
import type { DetailsFrom, LetterFrom, LetterHome } from '@/copy/templates/letters';
import { firstNameOf } from '@/domain/accounts/first-run';
import { sizedPhotoKey } from '@/domain/lettings/photos';
import { runsOnCards } from '@/domain/lettings/home';
import {
  listingAddress,
  messageArea,
  renterLine,
  withArea,
} from '@/domain/lettings/location-visibility';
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
   * on Gaff's team first, against the PSRA register. And not for a home Gaff's team has hidden.
   */
  mayWrite: boolean;
  /** It's on Gaff, so its listing says more about it than an enquiry does. */
  isListed: boolean;
  /** Nobody said it was still available, so who asks now waits until somebody does. */
  isStale: boolean;
  from: LetterFrom;
  home: LetterHome;
  /** As it's known before a viewing: a private landlord can keep the street to themselves. */
  asListed: LetterHome;
  /** All of it, with its Eircode, for a lease and the way there. */
  fullAddress: string;
  /** Somebody has been chosen, and it's offered to them. */
  offered: boolean;
  /** Whoever it was offered to has signed and paid: it's theirs. */
  isLet: boolean;
  /** Whoever lets it said they aren't letting it now. */
  isWithdrawn: boolean;
  /** The letting is over, one way or the other. */
  isClosed: boolean;
}

const PHOTO_WIDTH = 1200;

/** Where a browser loads a kept photo from, at the largest size up to a width. */
function photoAt(photo: { storageKey: string; widths: readonly number[] }, most: number): string {
  const width = photo.widths.filter((each) => each <= most).sort((a, b) => b - a)[0];
  return photoHref(width ? sizedPhotoKey(photo.storageKey, width) : photo.storageKey);
}

/** Null for a home whose letting is still run on the old screens, which answer for it. */
export async function answeringHomeIn(tx: Tx, lettingId: string): Promise<AnsweringHome | null> {
  const [row] = await tx
    .select({
      letting: {
        id: lettings.id,
        origin: lettings.origin,
        answering: lettings.answering,
        addressLine1: lettings.addressLine1,
        addressLine2: lettings.addressLine2,
        area: lettings.area,
        county: lettings.county,
        eircode: lettings.eircode,
        moreFacts: lettings.moreFacts,
        hiddenAt: lettings.hiddenAt,
        staleAt: lettings.staleAt,
        monthlyRentCents: lettings.monthlyRentCents,
        berRating: lettings.berRating,
        letAt: lettings.letAt,
        status: lettings.status,
      },
      organisation: organisations,
      lead: users.name,
    })
    .from(lettings)
    .innerJoin(organisations, eq(organisations.id, lettings.organisationId))
    .leftJoin(users, eq(users.id, lettings.leadUserId))
    .where(eq(lettings.id, lettingId));
  if (!row || !runsOnCards(row.letting)) return null;
  const { letting, organisation } = row;
  const isListed = letting.origin === 'added';
  const [cover] = await tx
    .select({ storageKey: lettingPhotos.storageKey, widths: lettingPhotos.widths })
    .from(lettingPhotos)
    .where(and(eq(lettingPhotos.lettingId, lettingId), eq(lettingPhotos.kind, 'photo')))
    .orderBy(...showingOrder)
    .limit(1);
  const owner = organisation.kind === 'private_landlord';
  const lead = row.lead?.trim() || organisation.name;
  // An enquiry gives the whole address in one line; a listing keeps its parts.
  const place = { ...letting, area: letting.area ?? '', county: letting.county ?? undefined };
  const home = {
    address: isListed ? withArea(renterLine(place, true), place.area) : letting.addressLine1,
    monthlyRentCents: letting.monthlyRentCents,
    berRating: letting.berRating,
    photo: cover ? photoAt(cover, PHOTO_WIDTH) : null,
    papers: await papersIn(tx, lettingId),
  };
  return {
    id: letting.id,
    organisationId: organisation.id,
    answering: letting.answering ?? 'waiting',
    mayWrite:
      (organisation.kind !== 'agency' || organisation.confirmedAt !== null) &&
      letting.hiddenAt === null,
    isListed,
    isStale: letting.staleAt !== null,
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
    home,
    asListed: isListed
      ? { ...home, address: withArea(renterLine(place), messageArea(place)) }
      : home,
    fullAddress: isListed
      ? [listingAddress(place, true), letting.eircode].filter(Boolean).join(', ')
      : letting.addressLine1,
    offered: (await offeredIn(tx, lettingId)) !== null,
    isLet: letting.letAt !== null,
    isWithdrawn: letting.status === 'withdrawn',
    isClosed: letting.status === 'withdrawn' || letting.status === 'let',
  };
}

/** The home as one renter knows it: the way there, once they've had a viewing booked. */
export async function shownToIn(
  tx: Tx,
  home: AnsweringHome,
  applicationId: string,
): Promise<LetterHome> {
  if (!home.isListed) return home.home;
  const [booked] = await tx
    .select({ id: bookings.id })
    .from(bookings)
    .where(eq(bookings.applicationId, applicationId))
    .limit(1);
  return booked ? { ...home.home, address: home.fullAddress } : home.asListed;
}

/** How the person letting came by these details: the first place the renter asked. */
export function detailsFrom(sources: readonly string[]): DetailsFrom {
  const [first] = sources;
  return first === 'daft' || first === 'myhome' || first === 'website' ? first : 'gaff';
}
