import type { County, Place } from './gazetteer';
import { distanceMetres, type Point } from './geo';

/**
 * Q85: what the search box offers before anything is typed, after the renter's own recent
 * searches. Two things, each chosen on purpose and the same whether Gaff has ten homes or ten
 * thousand:
 *
 * - "Near you": the county the renter's connection is in, near enough (`countyNear`);
 * - "Popular": Dublin and the four other cities, in the order of their size.
 *
 * A place is offered only while it has a home on Gaff, so a suggestion never opens on nothing.
 * Before this the list was the places with the most homes, which with few homes is every place
 * that has one, in the order of the alphabet.
 *
 * Facts about places and homes only: nothing here is about a person, and nobody can pay to be
 * suggested.
 */
export const POPULAR_SLUGS = [
  'dublin',
  'cork-city',
  'galway-city',
  'limerick-city',
  'waterford-city',
] as const;

/** The popular places that have a home on Gaff, in their own order. */
export function popularPlaces<P extends Pick<Place, 'slug' | 'liveHomes'>>(
  places: readonly P[],
): P[] {
  return POPULAR_SLUGS.flatMap((slug) => {
    const place = places.find((each) => each.slug === slug);
    return place && (place.liveHomes ?? 0) > 0 ? [place] : [];
  });
}

/** Past this from every town, a point is at sea or over the border. */
const NEAR_A_TOWN_METRES = 30_000;

/**
 * The county a rough point is in, as near as its towns can tell: the county of the nearest
 * city, town, village, Dublin district or neighbourhood. A county is the finest answer given,
 * because the point is only ever a connection's rough place (ADR-0035). Null where no town is
 * near.
 */
export function countyNear(at: Point, places: readonly Place[]): County | null {
  let nearest: Place | null = null;
  let metres = Infinity;
  for (const place of places) {
    if (place.kind === 'county') continue;
    const away = distanceMetres(at, place.centre);
    if (away < metres) [nearest, metres] = [place, away];
  }
  return nearest && metres <= NEAR_A_TOWN_METRES ? nearest.county : null;
}
