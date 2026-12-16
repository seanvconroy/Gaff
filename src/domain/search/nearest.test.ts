import { describe, expect, it } from 'vitest';
import { distanceMetres, inBBox } from '@/domain/places/geo';
import { nearbyArea, nearestHomes, searchCentre, widenedTo } from './nearest';

const home = (id: string, lat: number | null, lng = -6.26) => ({
  id,
  point: lat === null ? null : { lat, lng },
});

describe('UX-SR-15: the nearest homes, when none is where the renter searched', () => {
  it('UX-SR-15: nearest first, with how far each is, and never one without a pin', () => {
    const centre = { lat: 53.31, lng: -6.26 };
    const found = nearestHomes(centre, [
      home('far', 53.36),
      home('near', 53.315),
      home('nopin', null),
      home('nearer', 53.312),
    ]);
    expect(found.map((each) => each.home.id)).toEqual(['nearer', 'near', 'far']);
    expect(Math.round(found[0]!.metres)).toBe(222);
  });

  it('UX-SR-15: a home in another part of the country isn’t near', () => {
    expect(nearestHomes({ lat: 53.31, lng: -6.26 }, [home('cork', 51.9, -8.47)])).toEqual([]);
  });

  it('UX-SR-15: at most six, and the same order every time for homes as far as each other', () => {
    const homes = Array.from({ length: 9 }, (_, i) => home(`h${9 - i}`, 53.32));
    const found = nearestHomes({ lat: 53.31, lng: -6.26 }, homes);
    expect(found.map((each) => each.home.id)).toEqual(['h1', 'h2', 'h3', 'h4', 'h5', 'h6']);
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

describe('Q85, UX-SR-60: the map area "Show homes nearby" searches', () => {
  const centre = { lat: 53.325, lng: -6.255 };

  it('holds the nearest homes, round where the search looked, with room to spare', () => {
    const home = { lat: 53.34, lng: -6.3 };
    const metres = distanceMetres(centre, home);
    const box = nearbyArea(centre, [{ metres: 400 }, { metres }])!;
    expect(inBBox(home, box)).toBe(true);
    expect(inBBox(centre, box)).toBe(true);
    // Not on the edge: a quarter as far again is still inside.
    expect(box.minLng).toBeLessThan(home.lng - 0.005);
  });

  it('is never smaller than a neighbourhood, and there is none without homes', () => {
    const box = nearbyArea(centre, [{ metres: 40 }])!;
    expect(distanceMetres(centre, { lat: box.maxLat, lng: centre.lng })).toBeGreaterThan(1_400);
    expect(nearbyArea(centre, [])).toBeNull();
  });

  it('takes the place of where the search looked, and leaves the rest as asked', () => {
    const box = nearbyArea(centre, [{ metres: 900 }])!;
    expect(widenedTo({ where: ['ranelagh'], within: 2, beds: 2, maxRent: 2000 }, box)).toEqual({
      beds: 2,
      maxRent: 2000,
      box,
    });
    expect(
      widenedTo({ box: { minLat: 1, maxLat: 2, minLng: 1, maxLng: 2 }, pets: true }, box),
    ).toEqual({ pets: true, box });
  });
});
