import type { Tx } from '@/db/client';
import { cardListerName } from '@/domain/homes/home-page';
import { CARD_PHOTOS } from '@/domain/lettings/photo-files';
import type { SearchFilters, SearchOrder } from '@/domain/search/filters';
import type { SearchCount } from '@/domain/search/count';
import { nearestHomes, searchCentre } from '@/domain/search/nearest';
import { type Gazetteer, searchPlaces } from '@/domain/search/places';
import { type SearchableHome, type SearchResults, searchFactsOf } from '@/domain/search/match';
import {
  type PlacedHome,
  publicHomesForSearch,
  publicHomesForSearchIn,
} from '@/server/homes/public-homes';
import type { CoverPhoto } from '@/server/lettings/cover-photo';
import { countOnGaff, searchOnGaff } from './query';

/**
 * The homes search reads (UX-SR-2, UX-SR-6, UX-SR-7): every home that has a public page, across
 * every lister. Which homes those are is decided in one place, the public query for homes on
 * Gaff (src/server/homes/public-homes.ts), so search and a home's page can never disagree. It
 * reads the home's own facts and its letting's fixed terms, and nothing about any person.
 *
 * A home is known here by its public reference, never its internal ID (`id` is the reference).
 *
 * BA-14: a search is answered by the database (`searchOnGaff`, src/server/search/query.ts),
 * by the same rules as the in-memory matcher (src/domain/search/match.ts), which stays as the
 * spec a test holds it to. The whole list (`liveHomesOnGaff`) is read only by that test and by
 * the saved-search job, which matches new homes against every saved search.
 */
export interface HomeOnGaff extends SearchableHome {
  cover: CoverPhoto | null;
  /**
   * UX-SR-6: its first photos at a card's size, the cover first, to look through on its card
   * without opening it (`CARD_PHOTOS` at most). Never a floor plan (M44).
   */
  photos: Array<{ src: string }>;
  /**
   * BA-15 (M75): homes alike in one development share this key (their type's public
   * reference), so search can show them as one card (`groupAlike`). Null: a home on its own.
   */
  alikeKey: string | null;
  alike: { developmentRef: string; developmentName: string; typeName: string } | null;
  /**
   * UX-SR-6, Q85: who lists it, as its card names them: an agency or a landlord's team. Null: a
   * private landlord, who is one person and isn't named on a card (`cardListerName`).
   */
  listerName: string | null;
}

export async function liveHomesOnGaff(): Promise<HomeOnGaff[]> {
  return (await publicHomesForSearch()).map(homeOnGaffOf);
}

/** The same, in a transaction the caller holds. */
export async function liveHomesOnGaffIn(tx: Tx): Promise<HomeOnGaff[]> {
  return (await publicHomesForSearchIn(tx)).map(homeOnGaffOf);
}

function homeOnGaffOf({ home, addressLine2, eircode, point }: PlacedHome): HomeOnGaff {
  return {
    id: home.ref,
    addressLine1: home.home.addressLine1,
    addressLine2,
    area: home.home.area,
    county: home.home.county,
    eircode,
    point,
    rentCents: home.home.monthlyRentCents,
    availableFrom: home.home.availableFrom,
    propertyType: home.home.propertyType,
    bedrooms: home.home.bedrooms,
    bathrooms: home.home.bathrooms,
    furnished: home.home.furnished,
    parking: home.home.parking,
    berRating: home.home.berRating,
    facts: searchFactsOf(home.home.more ?? {}),
    criteria: home.home.criteria,
    description: home.home.description,
    liveAt: home.liveAt,
    listerName: cardListerName(home.lister),
    // The address is beside it on the card, so the picture adds no words.
    cover: home.photos[0] ? { src: home.photos[0].small, alt: '' } : null,
    photos: home.photos.slice(0, CARD_PHOTOS).map((photo) => ({ src: photo.small })),
    alikeKey: home.unit?.typeRef ?? null,
    alike: home.unit
      ? {
          developmentRef: home.unit.developmentRef,
          developmentName: home.unit.developmentName,
          typeName: home.unit.typeName,
        }
      : null,
  };
}

/**
 * UX-SR-7: the homes for a search, fits first and then those close to it. `g` holds its place
 * (`resolveSearch` in ./where.ts). The search itself is
 * used and let go: it isn't stored, logged or tied to anyone (UX-SR-11).
 */
export async function findHomes(
  filters: SearchFilters,
  g: Gazetteer,
  order: SearchOrder = 'newest',
): Promise<SearchResults<HomeOnGaff>> {
  return searchOnGaff(filters, g, { order });
}

/**
 * UX-SR-19, UX-SR-20: how many homes a search would show, and how many miss on each one point,
 * for the Filters sheet's button. Counted and let go, like the search itself (UX-SR-11).
 */
export async function countHomes(filters: SearchFilters, g: Gazetteer): Promise<SearchCount> {
  return countOnGaff(filters, g);
}

/**
 * UX-SR-15: when no home is where the renter searched, the nearest homes that fit the rest of
 * what they asked, nearest first (src/domain/search/nearest.ts). Through search's own query, so
 * only homes search could show are ever here.
 */
export async function nearestHomesTo(
  filters: SearchFilters,
  g: Gazetteer,
): Promise<Array<{ home: HomeOnGaff; metres: number }>> {
  // UX-SR-29: with several places, the nearest homes are measured from the first one named.
  const [where] = filters.where ? searchPlaces(filters.where, g, filters.within) : [];
  const centre = searchCentre(filters, where ?? null);
  if (!centre) return [];
  const { where: _where, within: _within, box: _box, shapes: _shapes, ...rest } = filters;
  const { fits } = await searchOnGaff(rest, g, { fitsOnly: true });
  return nearestHomes(centre, fits);
}
