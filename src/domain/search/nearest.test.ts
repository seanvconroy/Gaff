import { describe, expect, it } from 'vitest';
import type { Place } from '@/domain/places/gazetteer';
import { NEARBY_METRES, nearbyTo, nearestHomes, searchCentre } from './nearest';

const home = (id: string, lat: number | null, lng = -6.26) => ({
  id,
  point: lat === null ? null : { lat, lng },
});

const anywhere = () => true;

describe('UX-SR-15, Q88: the homes nearby, when none is where the renter searched', () => {
  it('UX-SR-15: nearest first, with how far each is, and never one without a pin', () => {
    const centre = { lat: 53.31, lng: -6.26 };
    const found = nearestHomes(
      centre,
      [home('far', 53.36), home('near', 53.315), home('nopin', null), home('nearer', 53.312)],
      anywhere,
    );
    expect(found.map((each) => each.home.id)).toEqual(['nearer', 'near', 'far']);
    expect(Math.round(found[0]!.metres)).toBe(222);
  });

  it('UX-SR-15: at most six, and the same order every time for homes as far as each other', () => {
    const homes = Array.from({ length: 9 }, (_, i) => home(`h${9 - i}`, 53.32));
    const found = nearestHomes({ lat: 53.31, lng: -6.26 }, homes, anywhere);
    expect(found.map((each) => each.home.id)).toEqual(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
  });

  it('Q88: nearby is within two kilometres of the edge of where the search looks', () => {
    expect(NEARBY_METRES).toBe(2000);
    // Rathmines reaches a kilometre from its middle: nearby is three from it.
    const rathmines = { lat: 53.3219, lng: -6.2655 };
    const place = {
      kind: 'area' as const,
      slug: 'rathmines',
      place: { centre: rathmines, radiusMetres: 1000 } as Place,
    };
    const nearby = nearbyTo({ where: ['rathmines'] }, place)!;
    const ballsbridge = { lat: 53.3287, lng: -6.2313 }; // 2.4 km east
    const blackrock = { lat: 53.3015, lng: -6.1778 }; // 6 km south-east
    const bray = { lat: 53.2028, lng: -6.0983 }; // 17 km
    expect(nearby(ballsbridge)).toBe(true);
    expect(nearby(blackrock)).toBe(false);
    expect(nearby(bray)).toBe(false);
    const found = nearestHomes(
      rathmines,
      [
        { id: 'bray', point: bray },
        { id: 'ballsbridge', point: ballsbridge },
      ],
      nearby,
    );
    expect(found.map((each) => each.home.id)).toEqual(['ballsbridge']);
    // The distance a renter added is part of where the search looks: its edge is further out.
    const plus = nearbyTo({ where: ['rathmines'], within: 5 }, { ...place, plusMetres: 5000 })!;
    expect(plus(blackrock)).toBe(true);
    expect(plus(bray)).toBe(false);
    // Near a road: as far as "near" reaches, and two kilometres more.
    const road = nearbyTo(
      { where: ['a-road'] },
      { kind: 'near', slug: 'a-road', place: place.place, withinMetres: 1000 },
    )!;
    expect(road(ballsbridge)).toBe(true);
    expect(road(blackrock)).toBe(false);
  });

  it('Q88: a map area’s edge, and drawn areas’, is their box', () => {
    const box = { minLat: 53.31, maxLat: 53.33, minLng: -6.28, maxLng: -6.25 };
    const nearby = nearbyTo({ box }, null)!;
    expect(nearby({ lat: 53.32, lng: -6.26 })).toBe(true);
    // A kilometre and a half north of its top edge, and five kilometres north.
    expect(nearby({ lat: 53.3435, lng: -6.26 })).toBe(true);
    expect(nearby({ lat: 53.375, lng: -6.26 })).toBe(false);
    const square = [
      { lat: 53.33, lng: -6.28 },
      { lat: 53.33, lng: -6.25 },
      { lat: 53.31, lng: -6.25 },
      { lat: 53.31, lng: -6.28 },
    ];
    const drawn = nearbyTo({ shapes: [square] }, null)!;
    expect(drawn({ lat: 53.3435, lng: -6.26 })).toBe(true);
    expect(drawn({ lat: 53.375, lng: -6.26 })).toBe(false);
  });

  it('Q88: a search that looks everywhere, or in an Eircode area, has no edge to be near', () => {
    expect(nearbyTo({ beds: 2 }, null)).toBeNull();
    expect(
      nearbyTo(
        { where: ['p17'] },
        { kind: 'routing_key', slug: 'p17', routingKey: 'P17', town: null },
      ),
    ).toBeNull();
  });

  it('UX-SR-15: the middle of a search is its drawn areas, its map area or its place', () => {
    const box = { minLat: 53.25, minLng: -6.5, maxLat: 53.75, maxLng: -6 };
    expect(searchCentre({ box }, null)).toEqual({ lat: 53.5, lng: -6.25 });
    const square = [
      { lat: 53.5, lng: -6.5 },
      { lat: 53.5, lng: -6 },
      { lat: 53.25, lng: -6 },
      { lat: 53.25, lng: -6.5 },
    ];
    expect(searchCentre({ shapes: [square] }, null)).toEqual({ lat: 53.375, lng: -6.25 });
    expect(searchCentre({ beds: 2 }, null)).toBeNull();
    expect(
      searchCentre(
        { where: ['p17'] },
        { kind: 'routing_key', slug: 'p17', routingKey: 'P17', town: null },
      ),
    ).toBeNull();
  });
});
