import { bboxAround, inIreland, type BBox, type Point } from '@/domain/places/geo';
import { clampToIreland } from './camera';

/**
 * UX-SR-28 (Q68): where Search opens when the renter hasn't said where. The map and the list
 * start on the homes near them, not on the whole island: round about where their connection is
 * (a town or a city, never an address), wide enough to hold the nearest home on Gaff.
 *
 * It is a starting view and nothing more. It is worked out for the one request and let go: not
 * kept, not logged, not in an event, not in the page's address, and never part of how homes are
 * matched or ordered. Anyone outside Ireland, or far from every home, starts on all of Ireland.
 */

/** The least the view takes in: a town and what is round it. */
export const NEARBY_MIN_METRES = 8_000;
/** Past this, "nearby" would be most of a county: the whole island is the honest start. */
export const NEARBY_MAX_METRES = 40_000;
/** Room past the nearest home, so its pin isn't on the map's edge. */
const ROOM = 1.25;

/** A latitude and longitude as two header values, or null unless both are numbers on the globe. */
export function pointFrom(
  lat: string | null | undefined,
  lng: string | null | undefined,
): Point | null {
  if (!lat || !lng) return null;
  const point = { lat: Number(lat), lng: Number(lng) };
  if (!Number.isFinite(point.lat) || !Number.isFinite(point.lng)) return null;
  if (Math.abs(point.lat) > 90 || Math.abs(point.lng) > 180) return null;
  return point;
}

/** A place to two decimal places, about a kilometre: no finer than a connection's place is known. */
export function coarse(point: Point): Point {
  return { lat: Math.round(point.lat * 100) / 100, lng: Math.round(point.lng * 100) / 100 };
}

const round3 = (n: number) => Math.round(n * 1000) / 1000;

/**
 * The box to open on, or null for all of Ireland: when nothing is known of where the renter is,
 * when that isn't in Ireland, or when no home is within `NEARBY_MAX_METRES` of it.
 */
export function nearbyBox(at: Point | null, nearestHomeMetres: number | null): BBox | null {
  if (!at || !inIreland(at)) return null;
  if (nearestHomeMetres === null || nearestHomeMetres > NEARBY_MAX_METRES) return null;
  const around = bboxAround(at, Math.max(NEARBY_MIN_METRES, nearestHomeMetres * ROOM));
  const box = clampToIreland({
    minLat: round3(around.minLat),
    maxLat: round3(around.maxLat),
    minLng: round3(around.minLng),
    maxLng: round3(around.maxLng),
  });
  return box;
}
