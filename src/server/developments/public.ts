import { and, asc, eq, inArray, or } from 'drizzle-orm';
import { cache } from 'react';
import { withSystem } from '@/db/client';
import { developments, lettingPhotos, unitTypes } from '@/db/schema';
import {
  berEnds,
  typesOnPage,
  type FreeHome,
  type TypeOnPage,
} from '@/domain/developments/development';
import { isPublicRef, placeOf, type PublicLister } from '@/domain/homes/home-page';
import type { Point } from '@/domain/places/geo';
import {
  type ListerLogo,
  type PublicHome,
  type PublicPhoto,
  publicHomes,
  publicPhotoOf,
} from '@/server/homes/public-homes';

/**
 * M75 (BA-15): a development's public page, at `/developments/<publicRef>`. It is made only from
 * its homes that have pages of their own (the public query for homes, so the two can never
 * disagree), its shared photos, and facts about the scheme. A development none of whose homes
 * is public has no page. Nothing about any person, and no internal ID.
 */

export interface PublicDevelopmentHome extends FreeHome {
  href: string;
}

/** A type on the development's page, with the first of its own photos for its card. */
export type PublicDevelopmentType = TypeOnPage<PublicDevelopmentHome> & {
  photo: PublicPhoto | null;
};

export interface PublicDevelopment {
  ref: string;
  name: string;
  /** "Sandyford, Dublin 18": the area and county, as a home's page says them. */
  area: string;
  county: string;
  place: string;
  description: string | null;
  parking: string | null;
  /** The best and the worst BER across the free homes, for the badge. */
  ber: { from: string; to: string } | null;
  /** The development's own photos, then each type's: what the page's gallery shows. */
  photos: PublicPhoto[];
  types: PublicDevelopmentType[];
  /** How many homes are free, across the types. */
  free: number;
  /** The lowest rent among them, in cents. */
  fromRentCents: number;
  /** The earliest date one is available. */
  availableFrom: string;
  lister: PublicLister;
  logo: ListerLogo | null;
  /** Q43: the lister's number for "Call". */
  phone: string | null;
  /** Q89: where the page's map shows it: the lister's pin. Null: none placed. */
  point: Point | null;
}

export const publicDevelopmentPage = cache(
  async (ref: string): Promise<PublicDevelopment | null> => {
    if (!isPublicRef(ref)) return null;
    const homes = await publicHomes({ developmentRef: ref });
    if (homes.length === 0) return null;
    const read = await withSystem(async (tx) => {
      const [development] = await tx
        .select({
          id: developments.id,
          name: developments.name,
          area: developments.area,
          county: developments.county,
          description: developments.description,
          parking: developments.parking,
          latitude: developments.latitude,
          longitude: developments.longitude,
        })
        .from(developments)
        .where(eq(developments.publicRef, ref));
      if (!development) return null;
      const types = await tx
        .select({
          id: unitTypes.id,
          ref: unitTypes.publicRef,
          name: unitTypes.name,
          propertyType: unitTypes.propertyType,
          bedrooms: unitTypes.bedrooms,
          bathrooms: unitTypes.bathrooms,
          floorAreaSqm: unitTypes.floorAreaSqm,
          berRating: unitTypes.berRating,
        })
        .from(unitTypes)
        .where(eq(unitTypes.developmentId, development.id));
      // The development's own photos, and each type's: never a home's copy of either.
      const photos = await tx
        .select({
          unitTypeId: lettingPhotos.unitTypeId,
          storageKey: lettingPhotos.storageKey,
          widths: lettingPhotos.widths,
          kind: lettingPhotos.kind,
        })
        .from(lettingPhotos)
        .where(
          and(
            eq(lettingPhotos.kind, 'photo'),
            or(
              eq(lettingPhotos.developmentId, development.id),
              types.length > 0
                ? inArray(
                    lettingPhotos.unitTypeId,
                    types.map((type) => type.id),
                  )
                : undefined,
            ),
          ),
        )
        .orderBy(asc(lettingPhotos.position));
      return { development, types, photos };
    });
    if (!read) return null;
    const free = homes.filter(
      (home): home is PublicHome & { unit: NonNullable<PublicHome['unit']> } => Boolean(home.unit),
    );
    const area = read.development.area ?? free[0]!.home.area;
    const shown = typesOnPage(
      read.types.map(({ id: _id, ...type }) => type),
      free.map((home) => ({
        typeRef: home.unit.typeRef,
        ref: home.ref,
        href: home.href,
        unitLabel: home.unit.unitLabel,
        floor: home.unit.floor,
        rentCents: home.home.monthlyRentCents,
        availableFrom: home.home.availableFrom,
      })),
    );
    const photosOf = (typeId: string | null) =>
      read.photos.filter((photo) => photo.unitTypeId === typeId).map(publicPhotoOf);
    const idOf = new Map(read.types.map((type) => [type.ref, type.id]));
    const { latitude, longitude } = read.development;
    return {
      ref,
      name: read.development.name,
      area,
      county: read.development.county ?? free[0]!.home.county,
      place: placeOf(area),
      description: read.development.description,
      parking: read.development.parking,
      ber: berEnds(free.map((home) => home.home.berRating)),
      photos: [...photosOf(null), ...shown.flatMap((type) => photosOf(idOf.get(type.ref) ?? null))],
      types: shown.map((type) => ({
        ...type,
        photo: photosOf(idOf.get(type.ref) ?? null)[0] ?? null,
      })),
      free: free.length,
      fromRentCents: Math.min(...free.map((home) => home.home.monthlyRentCents)),
      availableFrom: free.map((home) => home.home.availableFrom).sort()[0]!,
      lister: free[0]!.lister,
      logo: free[0]!.logo,
      phone: free[0]!.phone,
      // Only an agency or a landlord's team has developments, so the pin is shown as placed.
      point: latitude !== null && longitude !== null ? { lat: latitude, lng: longitude } : null,
    };
  },
);
