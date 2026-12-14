import { describe, expect, it } from 'vitest';
import { fixtureGazetteer } from '@/domain/places/fixture';
import { bboxAreaKm2, IRELAND, inBBox, type BBox } from '@/domain/places/geo';
import { MAX_BBOX_KM2, readBBox, writeBBox } from '@/domain/search/filters';
import { searchPlace } from '@/domain/search/places';
import {
  cameraKey,
  clampToIreland,
  MAP_BOUNDS,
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
