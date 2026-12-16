import { describe, expect, it } from 'vitest';
import { fixtureGazetteer } from './fixture';
import { countyNear, POPULAR_SLUGS, popularPlaces } from './popular';

const g = fixtureGazetteer();

describe('Q85: what the search box suggests before anything is typed', () => {
  it('the popular places are Dublin and the four other cities, and the index knows each', () => {
    expect(POPULAR_SLUGS.map((slug) => g.bySlug(slug)?.name)).toEqual([
      'Dublin',
      'Cork city',
      'Galway city',
      'Limerick city',
      'Waterford city',
    ]);
  });

  it('a place is offered only while it has a home, in the list’s own order', () => {
    const homes: Record<string, number> = { 'galway-city': 1, dublin: 40, 'limerick-city': 0 };
    const places = g.places.map((place) => ({ ...place, liveHomes: homes[place.slug] }));
    expect(popularPlaces(places).map((place) => place.slug)).toEqual(['dublin', 'galway-city']);
    // With no homes anywhere there is nothing to suggest.
    expect(popularPlaces(g.places)).toEqual([]);
  });

  it('a rough point is in the county of its nearest town', () => {
    // Dublin city centre, Cork city, and Galway city.
    expect(countyNear({ lat: 53.35, lng: -6.26 }, g.places)).toBe('Dublin');
    expect(countyNear({ lat: 51.9, lng: -8.47 }, g.places)).toBe('Cork');
    expect(countyNear({ lat: 53.27, lng: -9.05 }, g.places)).toBe('Galway');
    // Bray is in Wicklow, though Dublin's centre is nearer than Wicklow's.
    expect(countyNear({ lat: 53.2, lng: -6.11 }, g.places)).toBe('Wicklow');
  });

  it('far from every town, there is no county to offer', () => {
    // Out in the Atlantic, and in Belfast.
    expect(countyNear({ lat: 53.0, lng: -12.5 }, g.places)).toBeNull();
    expect(countyNear({ lat: 54.6, lng: -5.93 }, g.places)).toBeNull();
  });
});
