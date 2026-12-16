import { distanceMetres, expandBBox, inBBox, type BBox, type Point } from '@/domain/places/geo';
import type { SearchFilters } from './filters';
import type { SearchPlace } from './places';
import { shapesBox, shapesCentre } from './shapes';

/**
 * UX-SR-15 (Q60): when no home is where a renter searched, the homes nearby that fit the rest of
 * what they asked, nearest first. It reads only where homes are: a fact about each home, the
 * same for everyone, and nobody can pay to be nearer.
 *
 * Q88: nearby means nearby. A home is nearby when it is within two kilometres of the edge of
 * where the search looks: for Rathmines, that is Ranelagh, Rathgar, Donnybrook and Ballsbridge,
 * and never Bray. It was thirty kilometres from the middle until then. Where nothing is that
 * near, nothing is offered.
 */

export const NEAREST_LIMIT = 6;
/** Q88: how far past the edge of where a search looks a home may be and still be nearby. */
export const NEARBY_METRES = 2_000;

/** The middle of where a search looks: its place, its map area or its drawn areas. */
export function searchCentre(filters: SearchFilters, where: SearchPlace | null): Point | null {
  if (filters.shapes) return shapesCentre(filters.shapes);
  if (filters.box) return boxCentre(filters.box);
  if (where && where.kind !== 'routing_key') return where.place.centre;
  return null;
}

const boxCentre = (box: BBox): Point => ({
  lat: (box.minLat + box.maxLat) / 2,
  lng: (box.minLng + box.maxLng) / 2,
});

/**
 * Q88: whether a point is nearby to where a search looks: within `NEARBY_METRES` of its edge.
 * A place's edge is as far from its middle as the place reaches, with the distance the renter
 * added; a map area's, or drawn areas', is their box. Null: the search looks nowhere that has
 * an edge (everywhere, or an Eircode area).
 */
export function nearbyTo(
  filters: SearchFilters,
  where: SearchPlace | null,
): ((point: Point) => boolean) | null {
  const area = filters.shapes ? shapesBox(filters.shapes) : filters.box;
  if (area) {
    const wider = expandBBox(area, NEARBY_METRES);
    return (point) => inBBox(point, wider);
  }
  if (!where || where.kind === 'routing_key') return null;
  const { centre, radiusMetres } = where.place;
  const reach = where.kind === 'near' ? where.withinMetres : radiusMetres + (where.plusMetres ?? 0);
  return (point) => distanceMetres(centre, point) <= reach + NEARBY_METRES;
}

/**
 * The homes nearby, nearest the middle first; a home whose pin isn't placed can't be measured.
 * `nearby` says which points are near enough (`nearbyTo`).
 */
export function nearestHomes<H extends { id: string; point?: Point | null }>(
  centre: Point,
  homes: readonly H[],
  nearby: (point: Point) => boolean,
  limit = NEAREST_LIMIT,
): Array<{ home: H; metres: number }> {
  return homes
    .flatMap((home) =>
      home.point && nearby(home.point)
        ? [{ home, metres: distanceMetres(centre, home.point) }]
        : [],
    )
    .sort((a, b) => a.metres - b.metres || a.home.id.localeCompare(b.home.id))
    .slice(0, limit);
}
