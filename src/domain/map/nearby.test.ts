import { describe, expect, it } from 'vitest';
import { distanceMetres, inBBox } from '@/domain/places/geo';
import { coarse, NEARBY_MAX_METRES, NEARBY_MIN_METRES, nearbyBox, pointFrom } from './nearby';

const dublin = { lat: 53.35, lng: -6.26 };

describe('UX-SR-28: Search opens on the homes near the renter', () => {
  it('opens round a place in Ireland that has a home close by', () => {
    const box = nearbyBox(dublin, 1_200)!;
    expect(inBBox(dublin, box)).toBe(true);
    // A town and what is round it: about 8 km each way, never the island.
    const halfTall = distanceMetres(dublin, { lat: box.maxLat, lng: dublin.lng });
    expect(halfTall).toBeGreaterThan(NEARBY_MIN_METRES * 0.95);
    expect(halfTall).toBeLessThan(NEARBY_MIN_METRES * 1.05);
  });

  it('widens to take in the nearest home, with room to spare', () => {
    const naas = { lat: 53.22, lng: -6.66 };
    const box = nearbyBox(naas, 28_000)!;
    const halfTall = distanceMetres(naas, { lat: box.maxLat, lng: naas.lng });
    expect(halfTall).toBeGreaterThan(28_000);
    expect(halfTall).toBeLessThan(NEARBY_MAX_METRES);
  });

  it('opens on all of Ireland when no home is near', () => {
    expect(nearbyBox({ lat: 52.27, lng: -9.7 }, NEARBY_MAX_METRES + 1)).toBeNull();
    expect(nearbyBox(dublin, null)).toBeNull();
  });

  it('opens on all of Ireland for anyone outside it, or when nothing is known', () => {
    expect(nearbyBox({ lat: 51.5, lng: -0.12 }, 500)).toBeNull();
    expect(nearbyBox({ lat: 40.7, lng: -74 }, 500)).toBeNull();
    expect(nearbyBox(null, 500)).toBeNull();
  });

  it('never reaches past the island', () => {
    const box = nearbyBox({ lat: 51.45, lng: -9.8 }, 30_000)!;
    expect(box.minLat).toBeGreaterThanOrEqual(51.3);
    expect(box.minLng).toBeGreaterThanOrEqual(-10.7);
  });

  it('is the same box for the same place, to about a hundred metres', () => {
    expect(nearbyBox(dublin, 3_000)).toEqual(nearbyBox(dublin, 3_000));
    const box = nearbyBox(dublin, 3_000)!;
    for (const value of Object.values(box)) {
      expect(Math.abs(value * 1000 - Math.round(value * 1000))).toBeLessThan(1e-6);
    }
  });
});

describe('UX-SR-28: where the renter is comes as two header values', () => {
  it('reads a latitude and a longitude', () => {
    expect(pointFrom('53.3331', '-6.2489')).toEqual({ lat: 53.3331, lng: -6.2489 });
  });

  it('reads nothing from anything else', () => {
    expect(pointFrom(null, '-6.2')).toBeNull();
    expect(pointFrom('53.3', undefined)).toBeNull();
    expect(pointFrom('', '')).toBeNull();
    expect(pointFrom('north', 'west')).toBeNull();
    expect(pointFrom('153.3', '-6.2')).toBeNull();
    expect(pointFrom('53.3', '-196.2')).toBeNull();
  });

  it('keeps a place no finer than about a kilometre', () => {
    expect(coarse({ lat: 53.33314, lng: -6.24891 })).toEqual({ lat: 53.33, lng: -6.25 });
  });
});
