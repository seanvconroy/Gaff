import { describe, expect, it } from 'vitest';
import {
  aMonthFrom,
  asksOfHomes,
  filterKeys,
  filtersFromParams,
  filtersToParams,
  fromOlderSearch,
  hasFilters,
  LISTED_DAYS,
  MAX_PLACES,
  olderParams,
  orderFromParams,
  paramNames,
  RENT_STEPS,
  saysWhere,
  type SearchFilters,
  searchFiltersSchema,
  searchHref,
  wholeSearch,
  WITHIN_KM,
  without,
} from './filters';
import { homePageHref } from './links';

describe('UX-SR-12: a search’s address can be shared and reopened', () => {
  const filters = {
    where: ['ranelagh'],
    beds: 2,
    maxRent: 2400,
    moveTo: '2027-01-01',
    stay: 12 as const,
    pets: true as const,
    furnishing: ['furnished' as const],
    parking: true as const,
    type: ['apartment' as const],
  };

  it('UX-SR-12: holds the filters’ values and reopens as the same search', () => {
    const href = searchHref(filters);
    expect(href).toBe(
      '/?where=ranelagh&max=2400&beds=2&latest=2027-01-01&type=apartment&furnishing=furnished&pets=yes&parking=yes&stay=12',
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
        maxbeds: '0',
        max: '2400',
        earliest: 'soon',
        latest: '2027-02-30',
        stay: '18',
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
      'max',
      'beds',
      'latest',
      'type',
      'furnishing',
      'pets',
      'parking',
      'stay',
    ]);
  });

  it('UX-SR-12: keeps "rent=1" for someone renting before first run is finished', () => {
    expect(searchHref({ beds: 1 }, { rent: true })).toBe('/?beds=1&rent=1');
    expect(searchHref({})).toBe('/');
  });

  it('UX-SR-3: a chip can be taken off', () => {
    expect(without(filters, 'beds').beds).toBeUndefined();
    expect(hasFilters({})).toBe(false);
    expect(hasFilters({ pets: true })).toBe(true);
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
    expect(filters).toEqual({ where: ['highfield-road-rathgar-dublin-6'], within: 0.5 });
    expect(searchHref(filters)).toBe('/?where=highfield-road-rathgar-dublin-6&km=0.5');
    expect(filtersFromParams({ km: '2' })).toEqual({});
    // Only the fixed distances.
    expect(filtersFromParams({ where: 'highfield-road-rathgar-dublin-6', km: '7' })).toEqual({
      where: ['highfield-road-rathgar-dublin-6'],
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
    where: ['ranelagh'],
    beds: 2,
    baths: 2,
    minRent: 1800,
    maxRent: 2400,
    moveWhen: 'month' as const,
    type: ['apartment' as const, 'duplex' as const],
    furnishing: ['part_furnished' as const, 'unfurnished' as const],
    parking: true as const,
    garden: true as const,
    washer: true as const,
    dryer: true as const,
    dishwasher: true as const,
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
      '/?where=ranelagh&min=1800&max=2400&beds=2&baths=2&when=month&type=apartment%2Cduplex&furnishing=part_furnished%2Cunfurnished&parking=yes&garden=yes&washer=yes&dryer=yes&dishwasher=yes&ensuite=yes&access=yes&fibre=yes&tour=yes&ber=B&new=3',
    );
    const params = Object.fromEntries(new URL(href, 'https://gaff.ie').searchParams);
    expect(filtersFromParams(params)).toEqual(filters);
  });

  it('UX-SR-16: a search is made whole', () => {
    // A date takes the place of "now" or "within a month", whichever of the two dates it is.
    expect(filtersFromParams({ latest: '2027-01-01', when: 'now' })).toEqual({
      moveTo: '2027-01-01',
    });
    expect(filtersFromParams({ earliest: '2027-01-01', when: 'month' })).toEqual({
      moveFrom: '2027-01-01',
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
        new: '5',
        access: 'no',
        pets: 'no',
        type: 'house,castle,apartment',
        furnishing: 'cosy,unfurnished',
        furnished: 'maybe',
      }),
    ).toEqual({ type: ['apartment', 'house'], furnishing: ['unfurnished'] });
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

describe('UX-SR-2, UX-SR-28 (Q69): what a search says about where, and what it asks of a home', () => {
  const box = { minLat: 53.3, minLng: -6.3, maxLat: 53.34, maxLng: -6.22 };

  it('says where with a place, a map area or drawn areas, and with nothing else', () => {
    expect(saysWhere({})).toBe(false);
    expect(saysWhere({ beds: 2, maxRent: 2000, pets: true })).toBe(false);
    expect(saysWhere({ where: ['ranelagh'] })).toBe(true);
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
    expect(asksOfHomes({ where: ['ranelagh', 'rathgar'], within: 2 })).toBe(false);
    expect(asksOfHomes({ box })).toBe(false);
    expect(asksOfHomes({ where: ['ranelagh'], beds: 2 })).toBe(true);
    expect(asksOfHomes({ listed: 7 })).toBe(true);
  });
});

const reopened = (filters: SearchFilters): SearchFilters =>
  filtersFromParams(
    Object.fromEntries(new URL(searchHref(filters), 'https://gaff.ie').searchParams),
  );

describe('UX-SR-29: several places, and a distance round them', () => {
  it('UX-SR-29: up to five places in one address, each once, in the order named', () => {
    const filters = filtersFromParams({ where: 'rathgar,donnybrook,rathgar', km: '2' });
    expect(filters).toEqual({ where: ['rathgar', 'donnybrook'], within: 2 });
    expect(searchHref(filters)).toBe('/?where=rathgar%2Cdonnybrook&km=2');
    expect(reopened(filters)).toEqual(filters);
    const many = filtersFromParams({ where: 'a,b,c,d,e,f,g' });
    expect(many.where).toHaveLength(MAX_PLACES);
    expect(many.where).toEqual(['a', 'b', 'c', 'd', 'e']);
  });

  it('UX-SR-29: a place that isn’t one doesn’t lose the others', () => {
    expect(filtersFromParams({ where: 'rathgar,../narnia,,donnybrook' })).toEqual({
      where: ['rathgar', 'donnybrook'],
    });
    expect(filtersFromParams({ where: '../narnia' })).toEqual({});
  });

  it('UX-SR-29: one place on its own, as an older search holds it, is a list of one', () => {
    expect(searchFiltersSchema.parse({ where: 'ranelagh' })).toEqual({ where: ['ranelagh'] });
    expect(searchFiltersSchema.parse({ where: ['ranelagh', 'ranelagh'] })).toEqual({
      where: ['ranelagh'],
    });
    expect(searchFiltersSchema.safeParse({ where: [] }).success).toBe(false);
    expect(searchFiltersSchema.safeParse({ where: ['a', 'b', 'c', 'd', 'e', 'f'] }).success).toBe(
      false,
    );
  });

  it('UX-SR-29: the distances offered run to 10 km, and a distance needs a place', () => {
    expect([...WITHIN_KM]).toEqual([0.5, 1, 2, 3, 5, 10]);
    expect(filtersFromParams({ where: 'rathgar', km: '10' })).toEqual({
      where: ['rathgar'],
      within: 10,
    });
    expect(filtersFromParams({ km: '10' })).toEqual({});
    // A map area takes the places' role, and their distance goes with them.
    expect(wholeSearch({ where: ['rathgar', 'donnybrook'], within: 2, listed: 7 })).toEqual({
      where: ['rathgar', 'donnybrook'],
      within: 2,
      listed: 7,
    });
  });
});

describe('UX-SR-30: rent, bedrooms and bathrooms, each from and to', () => {
  it('UX-SR-30: each pair is in the address under its own names and reopens the same', () => {
    const filters: SearchFilters = {
      minRent: 1800,
      maxRent: 2400,
      beds: 2,
      maxBeds: 3,
      baths: 1,
      maxBaths: 2,
    };
    expect(searchHref(filters)).toBe('/?min=1800&max=2400&beds=2&maxbeds=3&baths=1&maxbaths=2');
    expect(reopened(filters)).toEqual(filters);
    // The same number from and to: exactly that many.
    expect(reopened({ beds: 2, maxBeds: 2 })).toEqual({ beds: 2, maxBeds: 2 });
  });

  it('UX-SR-30: bedrooms run from 1 to 5 and bathrooms from 1 to 3', () => {
    expect(filtersFromParams({ beds: '5', maxbeds: '5' })).toEqual({ beds: 5, maxBeds: 5 });
    expect(filtersFromParams({ beds: '6', maxbeds: '6' })).toEqual({});
    expect(filtersFromParams({ baths: '3', maxbaths: '3' })).toEqual({ baths: 3, maxBaths: 3 });
    expect(filtersFromParams({ baths: '4', maxbaths: '0' })).toEqual({});
  });

  it('UX-SR-30: of each pair, a least above the most is left out', () => {
    expect(wholeSearch({ minRent: 2500, maxRent: 2000 })).toEqual({ maxRent: 2000 });
    expect(wholeSearch({ beds: 4, maxBeds: 2 })).toEqual({ maxBeds: 2 });
    expect(wholeSearch({ baths: 3, maxBaths: 1 })).toEqual({ maxBaths: 1 });
    expect(filtersFromParams({ beds: '4', maxbeds: '2', baths: '3', maxbaths: '1' })).toEqual({
      maxBeds: 2,
      maxBaths: 1,
    });
  });

  it('UX-SR-30: the rents offered rise in even steps, inside what a search may hold', () => {
    expect(RENT_STEPS[0]).toBe(500);
    expect(RENT_STEPS).toContain(2400);
    expect(RENT_STEPS).toContain(3250);
    expect(RENT_STEPS.at(-1)).toBe(10_000);
    expect([...RENT_STEPS].sort((a, b) => a - b)).toEqual([...RENT_STEPS]);
    expect(new Set(RENT_STEPS).size).toBe(RENT_STEPS.length);
    for (const rent of RENT_STEPS) {
      expect(filtersFromParams({ min: String(rent) })).toEqual({ minRent: rent });
    }
    // A rent that isn't a step is still a rent: a sentence can say "under €2,350".
    expect(filtersFromParams({ max: '2350' })).toEqual({ maxRent: 2350 });
  });
});

describe('UX-SR-31: moving in between two dates', () => {
  it('UX-SR-31: the earliest and the latest day are in the address, and reopen the same', () => {
    const filters: SearchFilters = { moveFrom: '2027-01-15', moveTo: '2027-01-30' };
    expect(searchHref(filters)).toBe('/?earliest=2027-01-15&latest=2027-01-30');
    expect(reopened(filters)).toEqual(filters);
    expect(reopened({ moveFrom: '2027-01-15' })).toEqual({ moveFrom: '2027-01-15' });
    expect(reopened({ moveTo: '2027-01-30' })).toEqual({ moveTo: '2027-01-30' });
  });

  it('UX-SR-31: an earliest day after the latest is left out, and a date beats "now"', () => {
    expect(wholeSearch({ moveFrom: '2027-02-01', moveTo: '2027-01-30' })).toEqual({
      moveTo: '2027-01-30',
    });
    expect(wholeSearch({ moveFrom: '2027-01-15', moveTo: '2027-01-30', moveWhen: 'now' })).toEqual({
      moveFrom: '2027-01-15',
      moveTo: '2027-01-30',
    });
    // The same day from and to is a search for that day.
    expect(wholeSearch({ moveFrom: '2027-01-15', moveTo: '2027-01-15' })).toEqual({
      moveFrom: '2027-01-15',
      moveTo: '2027-01-15',
    });
  });
});

describe('UX-SR-32: lease length, furnishing, pets considered and "Listed"', () => {
  it('UX-SR-32: each is in the address and reopens the same', () => {
    const filters: SearchFilters = {
      furnishing: ['furnished', 'part_furnished'],
      pets: true,
      stay: 6,
      listed: 14,
    };
    expect(searchHref(filters)).toBe(
      '/?furnishing=furnished%2Cpart_furnished&pets=yes&stay=6&new=14',
    );
    expect(reopened(filters)).toEqual(filters);
  });

  it('UX-SR-32: a stay is 6, 12 or 24 months; "Listed" is 1, 3, 7, 14 or 30 days', () => {
    for (const months of [6, 12, 24]) {
      expect(filtersFromParams({ stay: String(months) })).toEqual({ stay: months });
    }
    expect(filtersFromParams({ stay: '36' })).toEqual({});
    expect([...LISTED_DAYS]).toEqual([1, 3, 7, 14, 30]);
    for (const days of LISTED_DAYS) {
      expect(filtersFromParams({ new: String(days) })).toEqual({ listed: days });
    }
    expect(filtersFromParams({ new: '2' })).toEqual({});
  });

  it('UX-SR-32: furnishing is any of the lister’s three answers; all three ask nothing', () => {
    expect(searchFiltersSchema.parse({ furnishing: 'unfurnished' })).toEqual({
      furnishing: ['unfurnished'],
    });
    // In the order a lister is offered them, each once.
    expect(
      searchFiltersSchema.parse({ furnishing: ['unfurnished', 'furnished', 'unfurnished'] }),
    ).toEqual({ furnishing: ['furnished', 'unfurnished'] });
    expect(
      wholeSearch({ furnishing: ['furnished', 'part_furnished', 'unfurnished'], beds: 1 }),
    ).toEqual({ beds: 1 });
    expect(filtersFromParams({ furnishing: 'furnished,part_furnished,unfurnished' })).toEqual({});
  });

  it('UX-SR-32: pets considered is asked of a home, yes or nothing', () => {
    expect(filtersFromParams({ pets: 'yes' })).toEqual({ pets: true });
    expect(filtersFromParams({ pets: 'no' })).toEqual({});
    expect(searchFiltersSchema.safeParse({ pets: false }).success).toBe(false);
  });

  it('UX-SR-32: nothing about the renter is left: no "people", no "exactly"', () => {
    expect(filterKeys).not.toContain('people');
    expect(filterKeys).not.toContain('exactBeds');
    expect(searchFiltersSchema.safeParse({ people: 2 }).success).toBe(false);
    expect(searchFiltersSchema.safeParse({ exactBeds: true }).success).toBe(false);
    // Every filter has a name in the address, each its own.
    const names = filterKeys.map((key) => paramNames[key]);
    expect(new Set(names).size).toBe(filterKeys.length);
  });
});

describe('UX-SR-32 (Q73): an address or a saved search from before still reads', () => {
  it('UX-SR-32: "exactly 2 bedrooms" is from 2 to 2; "4" was always four or more', () => {
    expect(filtersFromParams({ beds: '2', exact: 'yes' })).toEqual({ beds: 2, maxBeds: 2 });
    expect(filtersFromParams({ beds: '4', exact: 'yes' })).toEqual({ beds: 4 });
    expect(filtersFromParams({ exact: 'yes' })).toEqual({});
    // Today's name wins where an address holds both.
    expect(filtersFromParams({ beds: '2', exact: 'yes', maxbeds: '3' })).toEqual({
      beds: 2,
      maxBeds: 3,
    });
  });

  it('UX-SR-32: the one move-in date was the day to be in by', () => {
    expect(filtersFromParams({ from: '2027-01-01' })).toEqual({ moveTo: '2027-01-01' });
    expect(filtersFromParams({ from: '2027-01-01', latest: '2027-02-01' })).toEqual({
      moveTo: '2027-02-01',
    });
    expect(filtersFromParams({ from: 'soon' })).toEqual({});
  });

  it('UX-SR-32: "under a year" is six months, "a year" twelve, and "longer" asks nothing', () => {
    expect(filtersFromParams({ stay: 'under_year' })).toEqual({ stay: 6 });
    expect(filtersFromParams({ stay: 'year' })).toEqual({ stay: 12 });
    expect(filtersFromParams({ stay: 'longer' })).toEqual({});
    expect(filtersFromParams({ stay: 'forever' })).toEqual({});
  });

  it('UX-SR-32: "furnished: no" was part furnished or unfurnished', () => {
    expect(filtersFromParams({ furnished: 'yes' })).toEqual({ furnishing: ['furnished'] });
    expect(filtersFromParams({ furnished: 'no' })).toEqual({
      furnishing: ['part_furnished', 'unfurnished'],
    });
    expect(filtersFromParams({ furnished: 'no', furnishing: 'unfurnished' })).toEqual({
      furnishing: ['unfurnished'],
    });
  });

  it('UX-SR-32: "3 people" and "no pets" mean nothing now, and are left out', () => {
    expect(filtersFromParams({ people: '3', pets: 'no', beds: '2' })).toEqual({ beds: 2 });
    expect(olderParams({ people: '3', beds: '2' }).beds).toBe('2');
  });

  it('UX-SR-32: a saved search kept before is read the same way', () => {
    expect(
      fromOlderSearch({
        where: 'greystones',
        beds: 2,
        exactBeds: true,
        moveIn: '2027-01-01',
        stay: 'under_year',
        furnished: false,
        people: 3,
        pets: false,
      }),
    ).toEqual({
      where: 'greystones',
      beds: 2,
      maxBeds: 2,
      moveTo: '2027-01-01',
      stay: 6,
      furnishing: ['part_furnished', 'unfurnished'],
    });
    expect(fromOlderSearch({ stay: 'year', furnished: true, pets: true })).toEqual({
      stay: 12,
      furnishing: ['furnished'],
      pets: true,
    });
    expect(fromOlderSearch({ stay: 'longer', beds: 4, exactBeds: true })).toEqual({ beds: 4 });
    // Today's values pass through untouched.
    const today = { where: ['rathgar'], beds: 2, maxBeds: 3, stay: 24, furnishing: ['furnished'] };
    expect(fromOlderSearch(today)).toEqual(today);
  });
});
