import { bboxAround, expandBBox, IRELAND, type BBox, type Point } from '@/domain/places/geo';
import type { SearchPlace } from '@/domain/search/places';
import { sameShapes, shapesBox, writeShapes, type Shape } from '@/domain/search/shapes';

/**
 * M127: when the map may move by itself. It fits the search's area when the area changes: a new
 * place, a new distance, a map area from a shared link or Back, or its removal. A filter never
 * moves it, and neither does the map area the renter has just searched by moving the map.
 */

/** What the map shows of a search's "Where": its box, and what to draw on it. */
export type MapArea =
  | { kind: 'everywhere' }
  /** UX-SR-28: no place asked for, so the map opens on the homes near the renter. */
  | { kind: 'nearby'; box: BBox }
  | { kind: 'place'; slug: string; box: BBox }
  | {
      kind: 'near';
      slug: string;
      centre: Point;
      withinMetres: number;
      /** A street's line, drawn on the map (its credit is OpenStreetMap's, M137). */
      line: Point[][] | null;
      box: BBox;
    }
  | { kind: 'box'; box: BBox }
  /** UX-SR-13: the areas the renter drew, and the box round them all. */
  | { kind: 'shapes'; shapes: Shape[]; box: BBox };

/**
 * The map's area for a search: its drawn areas, its map area or its place. With none of them,
 * round about the renter where that is known (`nearby`), or all of Ireland.
 */
export function mapAreaOf(
  asked: SearchPlace | readonly SearchPlace[] | null,
  box: BBox | null | undefined,
  shapes?: Shape[] | null,
  nearby?: BBox | null,
): MapArea {
  if (shapes?.length) return { kind: 'shapes', shapes, box: shapesBox(shapes) };
  if (box) return { kind: 'box', box };
  const places = asked === null ? [] : 'kind' in asked ? [asked] : asked;
  if (places.length === 0) return nearby ? { kind: 'nearby', box: nearby } : { kind: 'everywhere' };
  if (places.length > 1) return severalPlaces(places);
  const where = places[0]!;
  if (where.kind === 'routing_key') return { kind: 'everywhere' };
  const { place } = where;
  if (where.kind === 'near') {
    const around = bboxAround(place.centre, where.withinMetres);
    return {
      kind: 'near',
      slug: where.slug,
      centre: place.centre,
      withinMetres: where.withinMetres,
      line: place.line ?? null,
      box: place.bbox ? expandBBox(place.bbox, where.withinMetres) : around,
    };
  }
  return { kind: 'place', slug: placeKey(where), box: placeBox(where)! };
}

/** A place's box on the map, with the distance asked round it. Null: an Eircode area has none. */
function placeBox(where: SearchPlace): BBox | null {
  if (where.kind === 'routing_key') return null;
  const { place } = where;
  if (where.kind === 'near') {
    return place.bbox
      ? expandBBox(place.bbox, where.withinMetres)
      : bboxAround(place.centre, where.withinMetres);
  }
  const box = place.bbox ?? bboxAround(place.centre, place.radiusMetres);
  return where.plusMetres ? expandBBox(box, where.plusMetres) : box;
}

/** What the map's view goes by for a place: itself, and the distance asked round it. */
const placeKey = (where: SearchPlace): string =>
  where.kind === 'area' && where.plusMetres ? `${where.slug}+${where.plusMetres}` : where.slug;

/** UX-SR-29: several places: the map takes them all in. */
function severalPlaces(places: readonly SearchPlace[]): MapArea {
  const boxes = places.flatMap((where) => placeBox(where) ?? []);
  if (boxes.length === 0) return { kind: 'everywhere' };
  return {
    kind: 'place',
    slug: places
      .map((where) =>
        where.kind === 'near' ? `${where.slug}~${where.withinMetres}` : placeKey(where),
      )
      .join(','),
    box: {
      minLat: Math.min(...boxes.map((b) => b.minLat)),
      minLng: Math.min(...boxes.map((b) => b.minLng)),
      maxLat: Math.max(...boxes.map((b) => b.maxLat)),
      maxLng: Math.max(...boxes.map((b) => b.maxLng)),
    },
  };
}

const point5 = (n: number) => n.toFixed(5);
const boxKey = (box: BBox) =>
  [box.minLng, box.minLat, box.maxLng, box.maxLat].map(point5).join(',');

/** What the map's view depends on: the search's area, and nothing else about the search. */
export function cameraKey(area: MapArea): string {
  switch (area.kind) {
    case 'everywhere':
      return 'everywhere';
    case 'nearby':
      return `nearby:${boxKey(area.box)}`;
    case 'place':
      return `place:${area.slug}`;
    case 'near':
      return `near:${area.slug}:${area.withinMetres}`;
    case 'box':
      return `box:${boxKey(area.box)}`;
    case 'shapes':
      return `shapes:${writeShapes(area.shapes)}`;
  }
}

/** The same box, to the five decimal places a web address keeps (about a metre). */
export function sameBox(a: BBox, b: BBox): boolean {
  const close = (x: number, y: number) => Math.abs(x - y) < 0.000015;
  return (
    close(a.minLat, b.minLat) &&
    close(a.minLng, b.minLng) &&
    close(a.maxLat, b.maxLat) &&
    close(a.maxLng, b.maxLng)
  );
}

/**
 * Should the map fit this area? Yes when the area has changed, unless it's the map area the
 * renter's own move made (`renterBox`), or the areas they have just drawn or reshaped on this
 * map (`renterShapes`): the map is already there, and moving it would pull it from their hand.
 */
export function shouldFit(
  previousKey: string | null,
  area: MapArea,
  renterBox: BBox | null,
  renterShapes: readonly Shape[] | null = null,
): boolean {
  if (previousKey === cameraKey(area)) return false;
  if (area.kind === 'box' && renterBox && sameBox(area.box, renterBox)) return false;
  if (area.kind === 'shapes' && renterShapes && sameShapes(area.shapes, renterShapes)) return false;
  return true;
}

/** Where the map starts: the search's area, or all of Ireland. */
export function startBox(area: MapArea): BBox {
  return area.kind === 'everywhere' ? IRELAND : area.box;
}

/**
 * The clear space, in pixels, between what a map is fitted to and its edges. Beside the list it
 * is a little, so a pin at the edge is whole. Below 900px the map has the screen, with Gaff's
 * controls over its top corners and "List" over its foot: more, so no pin opens under them.
 */
export function fitPadding(besideTheList: boolean): number {
  return besideTheList ? 24 : 72;
}

/** A view of the map: its middle, and its zoom as web maps count it (a whole number). */
export interface MapCamera {
  centre: Point;
  zoom: number;
}

/**
 * The closest a fit goes, which is about as close as Google's map draws: a box with no size (a
 * point) still has a view, and a map area from a link goes back as close as it was.
 */
export const MAX_FIT_ZOOM = 21;

/** The world is this many pixels across at zoom 0, and twice as many at each zoom after. */
const WORLD_PX = 256;

/** How far north a latitude is drawn on a web map (Web Mercator), in radians. */
const mercatorY = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
const latitudeAt = (y: number) => (Math.atan(Math.exp(y)) * 360) / Math.PI - 90;

/**
 * M127: the view that shows the whole of a box on a map of this size, with `padding` pixels
 * clear at every edge: the box's middle as the map draws it, and the closest whole zoom that
 * holds it. The map is then moved there in one step (`moveCamera` on Google's).
 *
 * Google's own `fitBounds` isn't used, because it moves the middle first and the zoom after, and
 * the map's limit (`MAP_BOUNDS`) holds the middle to where the view it has now may go. From a
 * view of all of Ireland that is the middle of the island and nowhere else, so a search for a
 * place ended zoomed in on Lough Ree, whatever was asked for.
 */
export function fitCamera(
  box: BBox,
  size: { width: number; height: number },
  padding: number,
): MapCamera {
  const south = mercatorY(box.minLat);
  const north = mercatorY(box.maxLat);
  const centre = { lat: latitudeAt((south + north) / 2), lng: (box.minLng + box.maxLng) / 2 };
  // The share of the world's width and height the box takes, and the pixels there are for it.
  const across = (box.maxLng - box.minLng) / 360;
  const down = (north - south) / (2 * Math.PI);
  const wide = Math.max(1, size.width - 2 * padding);
  const tall = Math.max(1, size.height - 2 * padding);
  const zoomFor = (share: number, pixels: number) =>
    share > 0 ? Math.log2(pixels / WORLD_PX / share) : Infinity;
  const closest = Math.floor(Math.min(zoomFor(across, wide), zoomFor(down, tall)));
  return { centre, zoom: Math.max(0, Math.min(MAX_FIT_ZOOM, closest)) };
}

/** The map can't wander: the island, with room for the coast to sit clear of the edge. */
export const MAP_BOUNDS: BBox = expandBBox(IRELAND, 60_000);

/**
 * The part of a view that's over Ireland, or null when none of it is. Every home is in Ireland,
 * so a view zoomed out past the island searches the island: a map area is never too big to ask
 * for, and never names anywhere Gaff has no homes.
 */
export function clampToIreland(view: BBox): BBox | null {
  const box = {
    minLat: Math.max(view.minLat, IRELAND.minLat),
    maxLat: Math.min(view.maxLat, IRELAND.maxLat),
    minLng: Math.max(view.minLng, IRELAND.minLng),
    maxLng: Math.min(view.maxLng, IRELAND.maxLng),
  };
  return box.minLat < box.maxLat && box.minLng < box.maxLng ? box : null;
}
