import { describe, expect, it } from 'vitest';
import {
  aMonthFrom,
  asksOfHomes,
  filtersFromParams,
  filtersToParams,
  hasFilters,
  orderFromParams,
  saysWhere,
  searchFiltersSchema,
  searchHref,
  without,
} from './filters';
import { homePageHref } from './links';

describe('UX-SR-12: a search’s address can be shared and reopened', () => {
  const filters = {
    where: 'ranelagh',
    beds: 2,
    maxRent: 2400,
    moveIn: '2027-01-01',
    stay: 'year' as const,
    people: 2,
    pets: false,
    furnished: true as const,
    parking: true as const,
    type: ['apartment' as const],
  };

  it('UX-SR-12: holds the filters’ values and reopens as the same search', () => {
    const href = searchHref(filters);
    expect(href).toBe(
      '/?where=ranelagh&beds=2&max=2400&from=2027-01-01&stay=year&people=2&pets=no&type=apartment&furnished=yes&parking=yes',
    );
    const params = Object.fromEntries(new URL(href, 'https://gaff.ie').searchParams);
    expect(filtersFromParams(params)).toEqual(filters);
  });

  it('UX-SR-12: a value that isn’t allowed is left out, and the rest still works', () => {
    expect(
      filtersFromParams({
        // Not a place's slug. One the index doesn't know is dropped on the server (m56-places).
        where: '../narnia',
        beds: '9',
        max: '2400',
        from: 'soon',
        pets: 'maybe',
        q: 'I am a nurse',
        name: 'Aoife',
      }),
    ).toEqual({ maxRent: 2400 });
  });

  it('UX-SR-12: has nothing personal and no sentence: only the allowed names', () => {
    const names = filtersToParams(filters).map(([name]) => name);
    expect(names).toEqual([
      'where',
      'beds',
      'max',
      'from',
      'stay',
      'people',
      'pets',
      'type',
      'furnished',
      'parking',
    ]);
  });

  it('UX-SR-12: keeps "rent=1" for someone renting before first run is finished', () => {
    expect(searchHref({ beds: 1 }, { rent: true })).toBe('/?beds=1&rent=1');
    expect(searchHref({})).toBe('/');
  });

  it('UX-SR-3: a chip can be taken off', () => {
    expect(without(filters, 'beds').beds).toBeUndefined();
    expect(hasFilters({})).toBe(false);
    expect(hasFilters({ pets: false })).toBe(true);
  });
});

describe('UX-SR-6: a card opens the home’s page', () => {
  it('UX-SR-6: through one function, so the page’s address is set in one place', () => {
    expect(homePageHref('b1f6d7d2-4f0e-4a43-9b38-6a4a2f1c0e11')).toBe(
      '/homes/b1f6d7d2-4f0e-4a43-9b38-6a4a2f1c0e11',
    );
  });
});

describe('M57, M113: a map area and "Within" in a search’s address', () => {
  it('M113: carries "Within" for a place, and only with one', () => {
    const filters = filtersFromParams({ where: 'highfield-road-rathgar-dublin-6', km: '0.5' });
    expect(filters).toEqual({ where: 'highfield-road-rathgar-dublin-6', within: 0.5 });
    expect(searchHref(filters)).toBe('/?where=highfield-road-rathgar-dublin-6&km=0.5');
    expect(filtersFromParams({ km: '2' })).toEqual({});
    // Only the fixed distances.
    expect(filtersFromParams({ where: 'highfield-road-rathgar-dublin-6', km: '7' })).toEqual({
      where: 'highfield-road-rathgar-dublin-6',
    });
  });

  it('M57: carries a map area, which takes the place’s role', () => {
    const filters = filtersFromParams({ area: '-6.27,53.31,-6.24,53.33', beds: '2' });
    expect(filters).toEqual({
      box: { minLat: 53.31, minLng: -6.27, maxLat: 53.33, maxLng: -6.24 },
      beds: 2,
    });
    expect(searchHref(filters)).toBe('/?area=-6.27%2C53.31%2C-6.24%2C53.33&beds=2');
    // A search has a place or a map area, never both.
    expect(filtersFromParams({ where: 'ranelagh', area: '-6.27,53.31,-6.24,53.33' })).toEqual({
      box: { minLat: 53.31, minLng: -6.27, maxLat: 53.33, maxLng: -6.24 },
    });
  });

  it('M57: refuses a map area that isn’t one over Ireland', () => {
    expect(filtersFromParams({ area: '2.3,48.8,2.4,48.9' })).toEqual({});
    expect(filtersFromParams({ area: '-6.24,53.31,-6.27,53.33' })).toEqual({});
    expect(filtersFromParams({ area: '-40,20,40,70' })).toEqual({});
    expect(filtersFromParams({ area: 'rathmines' })).toEqual({});
  });
});

describe('UX-SR-16: the new filters in a search’s address', () => {
  const filters = {
    where: 'ranelagh',
    beds: 2,
    exactBeds: true as const,
    baths: 2,
    minRent: 1800,
    maxRent: 2400,
    moveWhen: 'month' as const,
    type: ['apartment' as const, 'duplex' as const],
    furnished: false,
    parking: true as const,
    garden: true as const,
    washer: true as const,
    dishwasher: true as const,
    dryer: true as const,
    ensuite: true as const,
    access: true as const,
    fibre: true as const,
    tour: true as const,
    ber: 'B' as const,
    listed: 3,
  };

  it('UX-SR-12: each has its own short name, and the address reopens as the same search', () => {
    const href = searchHref(filters);
    expect(href).toBe(
      '/?where=ranelagh&beds=2&exact=yes&baths=2&min=1800&max=2400&when=month&type=apartment%2Cduplex&furnished=no&parking=yes&garden=yes&washer=yes&dishwasher=yes&dryer=yes&ensuite=yes&access=yes&fibre=yes&tour=yes&ber=B&new=3',
    );
    const params = Object.fromEntries(new URL(href, 'https://gaff.ie').searchParams);
    expect(filtersFromParams(params)).toEqual(filters);
  });

  it('UX-SR-16: a search is made whole', () => {
    // "Exactly" needs a number of bedrooms.
    expect(filtersFromParams({ exact: 'yes' })).toEqual({});
    // A date takes the place of "now" or "within a month".
    expect(filtersFromParams({ from: '2027-01-01', when: 'now' })).toEqual({
      moveIn: '2027-01-01',
    });
    // A garden of its own is outdoor space already: one point, not two.
    expect(filtersFromParams({ outdoor: 'yes', garden: 'yes' })).toEqual({ garden: true });
    // A least rent above the most is left out.
    expect(filtersFromParams({ min: '2500', max: '2000' })).toEqual({ maxRent: 2000 });
  });

  it('UX-SR-16: only the allowed values', () => {
    expect(
      filtersFromParams({
        baths: '7',
        when: 'soon',
        ber: 'G',
        new: '30',
        access: 'no',
        type: 'house,castle,apartment',
        furnished: 'maybe',
      }),
    ).toEqual({ type: ['apartment', 'house'] });
  });

  it('UX-SR-16: one kind of home, as an older search or address holds it, is a list of one', () => {
    expect(filtersFromParams({ type: 'house' })).toEqual({ type: ['house'] });
    expect(searchFiltersSchema.parse({ type: 'house' })).toEqual({ type: ['house'] });
    // In the order search shows them, each once.
    expect(searchFiltersSchema.parse({ type: ['studio', 'apartment', 'studio'] })).toEqual({
      type: ['apartment', 'studio'],
    });
  });

  it('UX-SR-22: the order is in the address beside the filters, and "newest" is left out', () => {
    expect(searchHref({ beds: 2 }, { order: 'rent' })).toBe('/?beds=2&sort=rent');
    expect(searchHref({ beds: 2 }, { order: 'newest' })).toBe('/?beds=2');
    expect(searchHref({}, { order: 'soonest', rent: true })).toBe('/?sort=soonest&rent=1');
    expect(orderFromParams({ sort: 'rent_desc' })).toBe('rent_desc');
    expect(orderFromParams({ sort: 'best' })).toBe('newest');
    expect(orderFromParams({})).toBe('newest');
    // The order isn't a filter: a search with only an order asks for every home.
    expect(hasFilters(filtersFromParams({ sort: 'rent' }))).toBe(false);
  });

  it('UX-SR-16: "within a month" is the same day next month, or that month’s last', () => {
    expect(aMonthFrom('2026-12-12')).toBe('2027-01-12');
    expect(aMonthFrom('2027-01-31')).toBe('2027-02-28');
    expect(aMonthFrom('2026-11-30')).toBe('2026-12-30');
  });
});

describe('UX-SR-2, UX-SR-28 (Q68): what a search says about where, and what it asks of a home', () => {
  const box = { minLat: 53.3, minLng: -6.3, maxLat: 53.34, maxLng: -6.22 };

  it('says where with a place, a map area or drawn areas, and with nothing else', () => {
    expect(saysWhere({})).toBe(false);
    expect(saysWhere({ beds: 2, maxRent: 2000, pets: true })).toBe(false);
    expect(saysWhere({ where: 'ranelagh' })).toBe(true);
    expect(saysWhere({ box })).toBe(true);
    const triangle = [
      { lat: 53.3, lng: -6.3 },
      { lat: 53.3, lng: -6.2 },
      { lat: 53.34, lng: -6.25 },
    ];
    expect(saysWhere({ shapes: [triangle] })).toBe(true);
  });

  it('asks something of a home only with a filter a home could miss', () => {
    expect(asksOfHomes({})).toBe(false);
    expect(asksOfHomes({ where: 'ranelagh', within: 2 })).toBe(false);
    expect(asksOfHomes({ box })).toBe(false);
    expect(asksOfHomes({ where: 'ranelagh', beds: 2 })).toBe(true);
    expect(asksOfHomes({ listed: 7 })).toBe(true);
  });
});
