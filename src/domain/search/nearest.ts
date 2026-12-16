import { clampToIreland } from '@/domain/map/camera';
import { bboxAround, distanceMetres, type BBox, type Point } from '@/domain/places/geo';
import type { SearchFilters } from './filters';
import type { SearchPlace } from './places';
import { shapesCentre } from './shapes';

/**
 * UX-SR-15 (Q60): when no home is where a renter searched, the nearest homes that fit the rest
 * of what they asked, nearest first, each with how far it is. A search for a road in a town
 * with no homes on Gaff yet still has somewhere to go. It reads only where homes are: a fact
 * about each home, the same for everyone, and nobody can pay to be nearer.
 */

export const NEAREST_LIMIT = 6;
/** Past this, a home isn't near in any sense a renter means. */
export const NEAREST_WITHIN_METRES = 30_000;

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

/** The homes nearest a point, nearest first; a home whose pin isn't placed can't be measured. */
export function nearestHomes<H extends { id: string; point?: Point | null }>(
  centre: Point,
  homes: readonly H[],
  limit = NEAREST_LIMIT,
): Array<{ home: H; metres: number }> {
  return homes
    .flatMap((home) => (home.point ? [{ home, metres: distanceMetres(centre, home.point) }] : []))
    .filter((each) => each.metres <= NEAREST_WITHIN_METRES)
    .sort((a, b) => a.metres - b.metres || a.home.id.localeCompare(b.home.id))
    .slice(0, limit);
}

/** The least "nearby" reaches, so a home next door still gives a map worth looking at. */
const NEARBY_LEAST_METRES = 1_500;
/** Room past the farthest of the nearest homes, so its pin isn't on the map's edge. */
const NEARBY_ROOM = 1.25;

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/**
 * Q85, UX-SR-60: the map area "Show homes nearby" searches: round the middle of where the search
 * looked, wide enough to hold the nearest homes it was shown. Null with none to show. It is an
 * ordinary map area, as moving the map would make, so everything a map area does follows.
 */
export function nearbyArea(centre: Point, nearest: ReadonlyArray<{ metres: number }>): BBox | null {
  if (nearest.length === 0) return null;
  const farthest = Math.max(...nearest.map((each) => each.metres));
  const around = bboxAround(centre, Math.max(NEARBY_LEAST_METRES, farthest * NEARBY_ROOM));
  return clampToIreland({
    minLat: round3(around.minLat),
    maxLat: round3(around.maxLat),
    minLng: round3(around.minLng),
    maxLng: round3(around.maxLng),
  });
}

/** The search with that map area in place of where it looked, and the rest as it was asked. */
export function widenedTo(filters: SearchFilters, box: BBox): SearchFilters {
  const { where: _where, within: _within, shapes: _shapes, box: _box, ...rest } = filters;
  return { ...rest, box };
}
