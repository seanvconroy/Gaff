import { describe, expect, it } from 'vitest';
import { fixtureGazetteer } from '@/domain/places/fixture';
import {
  bboxAreaKm2,
  bboxAround,
  expandBBox,
  IRELAND,
  inBBox,
  type BBox,
} from '@/domain/places/geo';
import { MAX_BBOX_KM2, readBBox, writeBBox } from '@/domain/search/filters';
import { searchPlace, searchPlaces } from '@/domain/search/places';
import {
  cameraKey,
  clampToIreland,
  fitCamera,
  fitPadding,
  MAP_BOUNDS,
  MAX_FIT_ZOOM,
  mapAreaOf,
  sameBox,
  shouldFit,
  startBox,
  type MapArea,
} from './camera';

const g = fixtureGazetteer();
const area = (slug: string, within?: number) => mapAreaOf(searchPlace(slug, g, within), null);
const rathmines = area('rathmines');
const kinsale = area('kinsale');
const view: BBox = { minLat: 53.3, minLng: -6.3, maxLat: 53.34, maxLng: -6.22 };
const mapArea = (box: BBox): MapArea => mapAreaOf(null, box);

describe('M127: the map moves by itself only when the search area changes', () => {
  it('has one key for an area, whatever else the search holds', () => {
    // The page makes a new area object for every search; the key is what stays the same.
    expect(cameraKey(area('rathmines'))).toBe(cameraKey(rathmines));
    expect(cameraKey(mapAreaOf(null, null))).toBe('everywhere');
    expect(cameraKey(area('dublin'))).toBe('place:dublin');
  });

  it('changes the key with the place, the distance and the map area', () => {
    const street = 'highfield-road-rathgar-dublin-6';
    const keys = [
      cameraKey(rathmines),
      cameraKey(kinsale),
      cameraKey(area(street)),
      cameraKey(area(street, 2)),
      cameraKey(mapArea(view)),
      cameraKey(mapArea({ ...view, maxLat: 53.35 })),
    ];
    expect(new Set(keys).size).toBe(keys.length);
  });

  it('doesn’t fit when only a filter changed', () => {
    expect(shouldFit(cameraKey(rathmines), area('rathmines'), null)).toBe(false);
  });

  it('fits a new place, a new distance, and the first search', () => {
    expect(shouldFit(null, rathmines, null)).toBe(true);
    expect(shouldFit(cameraKey(rathmines), kinsale, null)).toBe(true);
    const street = 'highfield-road-rathgar-dublin-6';
    expect(shouldFit(cameraKey(area(street)), area(street, 3), null)).toBe(true);
  });

  it('leaves the map where the renter put it after they searched the area', () => {
    // The address keeps five decimal places: the box comes back rounded.
    const asked = readBBox(writeBBox({ ...view, minLat: 53.3000049 }))!;
    expect(shouldFit(cameraKey(rathmines), mapArea(asked), view)).toBe(false);
  });

  it('fits a map area the renter didn’t just make: a shared link, or Back', () => {
    expect(shouldFit(null, mapArea(view), null)).toBe(true);
    const elsewhere = { minLat: 51.8, minLng: -8.6, maxLat: 51.95, maxLng: -8.3 };
    expect(shouldFit(cameraKey(mapArea(view)), mapArea(elsewhere), view)).toBe(true);
  });

  it('fits the place again when the map area is cleared', () => {
    expect(shouldFit(cameraKey(mapArea(view)), rathmines, view)).toBe(true);
  });

  it('tells boxes apart beyond the rounding of a web address', () => {
    expect(sameBox(view, { ...view, maxLng: view.maxLng + 0.00001 })).toBe(true);
    expect(sameBox(view, { ...view, maxLng: view.maxLng + 0.0001 })).toBe(false);
  });
});

describe('M57: where the map starts and how far it reaches', () => {
  it('starts on the place and its distance, the map area, or all of Ireland', () => {
    expect(startBox(mapAreaOf(null, null))).toEqual(IRELAND);
    expect(inBBox({ lat: 53.3225, lng: -6.2655 }, startBox(rathmines))).toBe(true);
    expect(startBox(mapArea(view))).toEqual(view);
    expect(inBBox({ lat: 53.35, lng: -6.26 }, startBox(area('dublin')))).toBe(true);
    // A street is shown with the distance around it.
    const near = startBox(area('highfield-road-rathgar-dublin-6', 3));
    expect(inBBox({ lat: 53.3336, lng: -6.264 }, near)).toBe(true);
  });

  it('keeps a zoomed-out view to the island, so a map area is never too big to search', () => {
    const europe = { minLat: 35, minLng: -25, maxLat: 65, maxLng: 30 };
    const clamped = clampToIreland(europe)!;
    expect(clamped).toEqual(IRELAND);
    expect(bboxAreaKm2(clamped)).toBeLessThan(MAX_BBOX_KM2);
    // The address codec takes it back whole.
    expect(readBBox(writeBBox(clamped))).toEqual(IRELAND);
    expect(readBBox(writeBBox(clampToIreland(MAP_BOUNDS)!))).not.toBeNull();
  });

  it('leaves a view inside Ireland alone, and has nothing for a view that misses it', () => {
    expect(clampToIreland(view)).toEqual(view);
    expect(clampToIreland({ minLat: 48, minLng: 2, maxLat: 49, maxLng: 3 })).toBeNull();
    expect(clampToIreland({ minLat: 53, minLng: -5.2, maxLat: 54, maxLng: -4 })).toBeNull();
  });
});

describe('M127: the view that fits an area, as one move of the map', () => {
  /** A map beside the list on a laptop, and a phone's. */
  const laptop = { width: 950, height: 1000 };
  const phone = { width: 390, height: 600 };
  const PADDING = 24;

  /** The box a camera shows on a map of this size, less `inset` pixels at every edge. */
  function shown(
    camera: { centre: { lat: number; lng: number }; zoom: number },
    size: { width: number; height: number },
    inset = 0,
  ): BBox {
    const world = 256 * 2 ** camera.zoom;
    const y = (lat: number) => Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360));
    const lat = (at: number) => (Math.atan(Math.exp(at)) * 360) / Math.PI - 90;
    const dLng = ((size.width / 2 - inset) / world) * 360;
    const dY = ((size.height / 2 - inset) / world) * 2 * Math.PI;
    return {
      minLat: lat(y(camera.centre.lat) - dY),
      maxLat: lat(y(camera.centre.lat) + dY),
      minLng: camera.centre.lng - dLng,
      maxLng: camera.centre.lng + dLng,
    };
  }
  const holds = (outer: BBox, inner: BBox) =>
    outer.minLat <= inner.minLat + 1e-9 &&
    outer.maxLat >= inner.maxLat - 1e-9 &&
    outer.minLng <= inner.minLng + 1e-9 &&
    outer.maxLng >= inner.maxLng - 1e-9;

  it('M127: a landmark searched near is in the middle of the map, a few streets across', () => {
    // Sallynoggin College of Further Education, and a kilometre around it.
    const college = { lat: 53.27328, lng: -6.13802 };
    const camera = fitCamera(bboxAround(college, 1000), laptop, PADDING);
    expect(camera.zoom).toBe(15);
    expect(camera.centre.lat).toBeCloseTo(college.lat, 4);
    expect(camera.centre.lng).toBeCloseTo(college.lng, 4);
  });

  it('M127: all of Ireland fits, around the middle of the island as the map draws it', () => {
    const camera = fitCamera(IRELAND, laptop, PADDING);
    expect(camera.zoom).toBe(7);
    expect(camera.centre.lng).toBeCloseTo(-8, 6);
    // The map stretches the north: its middle is north of halfway between the latitudes.
    expect(camera.centre.lat).toBeGreaterThan(53.4);
    expect(camera.centre.lat).toBeCloseTo(53.452, 2);
    expect(fitCamera(IRELAND, phone, PADDING).zoom).toBe(6);
  });

  it('M127: the whole area is inside the padding, and one step closer it wouldn’t be', () => {
    // A fixed sequence of made-up boxes, anywhere in Ireland, from a street to a province.
    let seed = 7;
    const random = () => {
      seed = (seed * 16807) % 2147483647;
      return seed / 2147483647;
    };
    for (let i = 0; i < 300; i++) {
      const centre = { lat: 51.5 + random() * 3.8, lng: -10.4 + random() * 4.8 };
      const box = bboxAround(centre, 150 + random() ** 3 * 150_000);
      const tall = { ...box, maxLat: box.maxLat + random() * (box.maxLat - box.minLat) };
      for (const size of [laptop, phone]) {
        const camera = fitCamera(tall, size, PADDING);
        expect(Number.isInteger(camera.zoom)).toBe(true);
        expect(holds(shown(camera, size, PADDING), tall)).toBe(true);
        expect(holds(shown({ ...camera, zoom: camera.zoom + 1 }, size, PADDING), tall)).toBe(false);
      }
    }
  });

  it('M127: a point, or a map with no room, still has a view', () => {
    const point = { minLat: 53.3, maxLat: 53.3, minLng: -6.2, maxLng: -6.2 };
    expect(fitCamera(point, laptop, PADDING)).toEqual({
      centre: { lat: expect.closeTo(53.3, 9), lng: -6.2 },
      zoom: MAX_FIT_ZOOM,
    });
    const squeezed = fitCamera(IRELAND, { width: 40, height: 40 }, PADDING);
    expect(squeezed.zoom).toBe(0);
    expect(squeezed.centre.lng).toBeCloseTo(-8, 6);
  });
});

describe('UX-SR-13: the map and drawn areas', () => {
  const square = [
    { lat: 53.32, lng: -6.285 },
    { lat: 53.32, lng: -6.255 },
    { lat: 53.305, lng: -6.255 },
    { lat: 53.305, lng: -6.285 },
  ];
  const triangle = square.slice(0, 3);

  it('UX-SR-13: drawn areas are the map’s area, before a map area or a place, and it shows them all', () => {
    const box = { minLat: 53.3, minLng: -6.3, maxLat: 53.35, maxLng: -6.2 };
    const area = mapAreaOf(null, box, [square]);
    expect(area).toEqual({
      kind: 'shapes',
      shapes: [square],
      box: { minLat: 53.305, minLng: -6.285, maxLat: 53.32, maxLng: -6.255 },
    });
    expect(startBox(area)).toEqual(area.kind === 'shapes' ? area.box : null);
    expect(cameraKey(area)).not.toBe(cameraKey(mapAreaOf(null, null, [triangle])));
  });

  it('UX-SR-13: the map doesn’t move for areas the renter has just drawn or reshaped on it', () => {
    const area = mapAreaOf(null, null, [square]);
    expect(shouldFit('everywhere', area, null, [square])).toBe(false);
    // The same search opened from a link, or after Back: the map goes to it.
    expect(shouldFit('everywhere', area, null, null)).toBe(true);
    expect(shouldFit('everywhere', area, null, [triangle])).toBe(true);
  });
});

describe('UX-SR-28: the map opens near the renter when the search names no place', () => {
  const nearby: BBox = { minLat: 53.28, minLng: -6.38, maxLat: 53.42, maxLng: -6.14 };

  it('starts on the box near them, and on all of Ireland without one', () => {
    const area = mapAreaOf(null, null, null, nearby);
    expect(area).toEqual({ kind: 'nearby', box: nearby });
    expect(startBox(area)).toEqual(nearby);
    expect(mapAreaOf(null, null, null, null)).toEqual({ kind: 'everywhere' });
  });

  it('gives way to anything the search says about where', () => {
    expect(mapAreaOf(null, view, null, nearby).kind).toBe('box');
    expect(mapAreaOf(searchPlace('rathmines', g), null, null, nearby).kind).toBe('place');
  });

  it('stays put when a filter is added, and fits when a place is cleared back to it', () => {
    const area = mapAreaOf(null, null, null, nearby);
    // The same box is the same view: a search with one more filter doesn't move the map.
    expect(shouldFit(cameraKey(area), mapAreaOf(null, null, null, { ...nearby }), null)).toBe(
      false,
    );
    expect(shouldFit(cameraKey(rathmines), area, null)).toBe(true);
    // The renter's first move from it is a map area of their own: the map is already there.
    expect(shouldFit(cameraKey(area), mapArea(view), view)).toBe(false);
  });
});

describe('Q72: the clear space round what a map is fitted to', () => {
  it('is more where the map has the screen, with controls over its corners and its foot', () => {
    expect(fitPadding(true)).toBe(24);
    expect(fitPadding(false)).toBeGreaterThanOrEqual(72);
  });
});

describe('UX-SR-29: the map takes in several places, and the distance round them', () => {
  const several = (slugs: string[], within?: number) =>
    mapAreaOf(searchPlaces(slugs, g, within), null);
  const boxOf = (found: MapArea): BBox => {
    if (!('box' in found)) throw new Error('No box');
    return found.box;
  };
  const holds = (outer: BBox, inner: BBox) =>
    outer.minLat <= inner.minLat &&
    outer.minLng <= inner.minLng &&
    outer.maxLat >= inner.maxLat &&
    outer.maxLng >= inner.maxLng;

  it('UX-SR-29: one place in a list is the same area as that place alone', () => {
    expect(several(['rathmines'])).toEqual(rathmines);
    expect(mapAreaOf([], null)).toEqual({ kind: 'everywhere' });
    expect(mapAreaOf([], view)).toEqual({ kind: 'box', box: view });
  });

  it('UX-SR-29: several places: the one box that holds each of theirs', () => {
    const both = several(['rathgar', 'donnybrook']);
    expect(both.kind).toBe('place');
    const [rathgar, donnybrook] = [boxOf(area('rathgar')), boxOf(area('donnybrook'))];
    expect(holds(boxOf(both), rathgar)).toBe(true);
    expect(holds(boxOf(both), donnybrook)).toBe(true);
    // And no bigger than it needs to be.
    expect(boxOf(both)).toEqual({
      minLat: Math.min(rathgar.minLat, donnybrook.minLat),
      minLng: Math.min(rathgar.minLng, donnybrook.minLng),
      maxLat: Math.max(rathgar.maxLat, donnybrook.maxLat),
      maxLng: Math.max(rathgar.maxLng, donnybrook.maxLng),
    });
  });

  it('UX-SR-29: a road among them is taken in with how far "near" reaches', () => {
    const street = 'highfield-road-rathgar-dublin-6';
    const mixed = several([street, 'kinsale']);
    expect(mixed.kind).toBe('place');
    expect(holds(boxOf(mixed), boxOf(area(street)))).toBe(true);
    expect(holds(boxOf(mixed), boxOf(kinsale))).toBe(true);
  });

  it('UX-SR-29: an Eircode area has no box; places with none between them are everywhere', () => {
    expect(several(['p17'])).toEqual({ kind: 'everywhere' });
    expect(boxOf(several(['p17', 'kinsale']))).toEqual(boxOf(kinsale));
  });

  it('UX-SR-29: a distance round a neighbourhood widens its box by that much', () => {
    const plain = boxOf(area('rathgar'));
    const plus2 = boxOf(area('rathgar', 2));
    expect(plus2).toEqual(expandBBox(plain, 2000));
    expect(holds(plus2, plain)).toBe(true);
    // A county takes no distance.
    expect(area('dublin', 5)).toEqual(area('dublin'));
  });

  it('UX-SR-29: the map fits again when a place is added, taken off or given a distance', () => {
    const keys = [
      cameraKey(several(['rathgar'])),
      cameraKey(several(['rathgar'], 1)),
      cameraKey(several(['rathgar'], 2)),
      cameraKey(several(['rathgar', 'donnybrook'])),
      cameraKey(several(['rathgar', 'donnybrook'], 2)),
      cameraKey(several(['rathgar', 'donnybrook', 'ranelagh'])),
      cameraKey(several(['highfield-road-rathgar-dublin-6', 'donnybrook'])),
      cameraKey(several(['highfield-road-rathgar-dublin-6', 'donnybrook'], 2)),
    ];
    expect(new Set(keys).size).toBe(keys.length);
    expect(
      shouldFit(cameraKey(several(['rathgar'])), several(['rathgar', 'donnybrook']), null),
    ).toBe(true);
    expect(shouldFit(cameraKey(several(['rathgar'])), several(['rathgar'], 2), null)).toBe(true);
    // The same places and distance, whatever else changed: the map stays.
    const same = several(['rathgar', 'donnybrook'], 2);
    expect(shouldFit(cameraKey(same), several(['rathgar', 'donnybrook'], 2), null)).toBe(false);
  });
});
