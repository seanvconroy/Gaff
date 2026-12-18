import { describe, expect, it } from 'vitest';
import {
  aMonthFrom,
  asksOfHomes,
  filterKeys,
  filtersFromParams,
  filtersToParams,
  fromOlderSearch,
  hasFilters,
  keywordsOf,
  leases,
  LISTED_DAYS,
  MAX_KEYWORDS,
  MAX_PLACES,
  musts,
  olderParams,
  orderFromParams,
  paramNames,
  RENT_STEPS,
  saysWhere,
  type SearchFilters,
  searchFiltersSchema,
  searchHref,
  searchTypes,
  whereKeys,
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
    maxLease: 12 as const,
    pets: true as const,
    furnishing: ['furnished' as const],
    parking: true as const,
    type: ['apartment' as const],
  };

  it('UX-SR-12: holds the filters’ values and reopens as the same search', () => {
    const href = searchHref(filters);
    expect(href).toBe(
      '/?where=ranelagh&max=2400&beds=2&type=apartment&furnishing=furnished&latest=2027-01-01&maxlease=12&pets=yes&parking=yes',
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
        baths: '0',
        max: '2400',
        earliest: 'soon',
        latest: '2027-02-30',
        minlease: '7',
        maxlease: '18',
        kw: 'x, ,!!',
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
      'type',
      'furnishing',
      'latest',
      'maxlease',
      'pets',
      'parking',
    ]);
  });

  it('UX-SR-42, Q78: the filters are in the order a renter decides', () => {
    const asked = filterKeys.filter((key) => !(whereKeys as readonly string[]).includes(key));
    expect(asked).toEqual([
      // Does it fit me?
      'minRent',
      'maxRent',
      'beds',
      'baths',
      'type',
      'furnishing',
      // Can I get it in time?
      'moveFrom',
      'moveTo',
      'moveWhen',
      'listed',
      'minLease',
      'maxLease',
      // What is it like?
      ...musts,
      // Q84: and what its lister wrote of it.
      'keywords',
      'ber',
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
    type: ['apartment' as const, 'studio' as const],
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
      '/?where=ranelagh&min=1800&max=2400&beds=2&baths=2&type=apartment%2Cstudio&furnishing=part_furnished%2Cunfurnished&when=month&new=3&parking=yes&garden=yes&washer=yes&dryer=yes&dishwasher=yes&ensuite=yes&access=yes&fibre=yes&tour=yes&ber=B',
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
    // Q75: a duplex is no longer a kind of home to ask for.
    expect([...searchTypes]).toEqual(['apartment', 'studio', 'house']);
    expect(searchFiltersSchema.safeParse({ type: ['duplex'] }).success).toBe(false);
  });

  it('UX-SR-16: one kind of home, as an older search or address holds it, is a list of one', () => {
    expect(filtersFromParams({ type: 'house' })).toEqual({ type: ['house'] });
    expect(searchFiltersSchema.parse({ type: 'house' })).toEqual({ type: ['house'] });
    // In the order search shows them, each once.
    expect(searchFiltersSchema.parse({ type: ['house', 'apartment', 'house'] })).toEqual({
      type: ['apartment', 'house'],
    });
    expect(searchFiltersSchema.parse({ type: ['house', 'studio'] })).toEqual({
      type: ['studio', 'house'],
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

describe('Q87: one place, and a distance round it', () => {
  it('Q87: a search looks in one place', () => {
    expect(MAX_PLACES).toBe(1);
    const filters = filtersFromParams({ where: 'rathgar' });
    expect(filters).toEqual({ where: ['rathgar'] });
    expect(searchHref(filters)).toBe('/?where=rathgar');
    expect(reopened(filters)).toEqual(filters);
  });

  it('Q87: an address that names several, as one could until 16 December 2026, is read as its first', () => {
    expect(filtersFromParams({ where: 'rathgar,donnybrook,rathgar' })).toEqual({
      where: ['rathgar'],
    });
    // A place that isn't one is passed over for the first that is.
    expect(filtersFromParams({ where: '../narnia,,donnybrook' })).toEqual({
      where: ['donnybrook'],
    });
    expect(filtersFromParams({ where: '../narnia' })).toEqual({});
  });

  it('Q87: a search kept with one place on its own, or with several, is a list of one', () => {
    expect(searchFiltersSchema.parse({ where: 'ranelagh' })).toEqual({ where: ['ranelagh'] });
    expect(searchFiltersSchema.parse({ where: ['ranelagh', 'rathgar', 'milltown'] })).toEqual({
      where: ['ranelagh'],
    });
    expect(searchFiltersSchema.safeParse({ where: [] }).success).toBe(false);
  });

  it('UX-SR-29: the distances offered run to 10 km, and a distance needs a place', () => {
    expect([...WITHIN_KM]).toEqual([0.5, 1, 2, 3, 5, 10]);
    expect(filtersFromParams({ where: 'rathgar', km: '10' })).toEqual({
      where: ['rathgar'],
      within: 10,
    });
    expect(filtersFromParams({ km: '10' })).toEqual({});
  });

  it('Q87: the distance goes with the place', () => {
    expect(wholeSearch({ where: ['rathgar'], within: 2, listed: 7 })).toEqual({
      where: ['rathgar'],
      within: 2,
      listed: 7,
    });
    expect(searchHref({ where: ['rathgar'], within: 2 })).toBe('/?where=rathgar&km=2');
    // A map area has no place to measure from.
    const area = { minLat: 53.3, minLng: -6.3, maxLat: 53.34, maxLng: -6.22 };
    expect(wholeSearch({ where: ['rathgar'], within: 2, box: area })).toEqual({
      box: area,
    });
  });
});

describe('UX-SR-30, Q75: the rent from and to; bedrooms and bathrooms as a least', () => {
  it('UX-SR-30: each is in the address under its own name and reopens the same', () => {
    const filters: SearchFilters = { minRent: 1800, maxRent: 2400, beds: 2, baths: 1 };
    expect(searchHref(filters)).toBe('/?min=1800&max=2400&beds=2&baths=1');
    expect(reopened(filters)).toEqual(filters);
  });

  it('Q75: bedrooms run from 1 to 5 and bathrooms from 1 to 3, each a least', () => {
    expect(filtersFromParams({ beds: '5', baths: '3' })).toEqual({ beds: 5, baths: 3 });
    expect(filtersFromParams({ beds: '6', baths: '4' })).toEqual({});
    expect(filtersFromParams({ beds: '0', baths: '0' })).toEqual({});
  });

  it('Q75: there is no most number of rooms: not in a search, and not in its address', () => {
    expect(filterKeys).not.toContain('maxBeds');
    expect(filterKeys).not.toContain('maxBaths');
    expect(searchFiltersSchema.safeParse({ maxBeds: 3 }).success).toBe(false);
    expect(searchFiltersSchema.safeParse({ maxBaths: 2 }).success).toBe(false);
    // An address that still names one reads as the least alone.
    expect(filtersFromParams({ beds: '2', maxbeds: '3', baths: '1', maxbaths: '2' })).toEqual({
      beds: 2,
      baths: 1,
    });
    expect(filtersFromParams({ maxbeds: '3', maxbaths: '2' })).toEqual({});
  });

  it('UX-SR-30: a least rent above the most is left out', () => {
    expect(wholeSearch({ minRent: 2500, maxRent: 2000 })).toEqual({ maxRent: 2000 });
    expect(wholeSearch({ minRent: 2000, maxRent: 2000 })).toEqual({
      minRent: 2000,
      maxRent: 2000,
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
      minLease: 6,
      maxLease: 12,
      listed: 14,
    };
    expect(searchHref(filters)).toBe(
      '/?furnishing=furnished%2Cpart_furnished&new=14&minlease=6&maxlease=12&pets=yes',
    );
    expect(reopened(filters)).toEqual(filters);
  });

  it('Q75, Q84: the lease is asked as a least and a most, in the lengths Daft asks', () => {
    expect([...leases]).toEqual([3, 6, 9, 12, 24, 36]);
    for (const months of leases) {
      expect(filtersFromParams({ minlease: String(months) })).toEqual({ minLease: months });
      expect(filtersFromParams({ maxlease: String(months) })).toEqual({ maxLease: months });
      expect(reopened({ minLease: months, maxLease: months })).toEqual({
        minLease: months,
        maxLease: months,
      });
    }
    expect(filtersFromParams({ minlease: '7', maxlease: '18' })).toEqual({});
    expect(filtersFromParams({ minlease: 'long', maxlease: '' })).toEqual({});
    expect(searchHref({ minLease: 12 })).toBe('/?minlease=12');
    expect(searchHref({ maxLease: 24 })).toBe('/?maxlease=24');
    // "How long you plan to stay" is gone as a filter of its own.
    expect(filterKeys).not.toContain('stay');
    expect(searchFiltersSchema.safeParse({ stay: 12 }).success).toBe(false);
  });

  it('Q75: a least lease above the most is left out', () => {
    expect(wholeSearch({ minLease: 24, maxLease: 12 })).toEqual({ maxLease: 12 });
    expect(wholeSearch({ minLease: 12, maxLease: 24 })).toEqual({ minLease: 12, maxLease: 24 });
    expect(filtersFromParams({ minlease: '36', maxlease: '6' })).toEqual({ maxLease: 6 });
  });

  it('UX-SR-32: "Listed" is 1, 3, 7, 14 or 30 days', () => {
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

describe('UX-SR-32 (Q74, Q75): an address or a saved search from before still reads', () => {
  it('Q75: "exactly" and the most bedrooms are gone: the number asked for is the least', () => {
    expect(filtersFromParams({ beds: '2', exact: 'yes' })).toEqual({ beds: 2 });
    expect(filtersFromParams({ beds: '4', exact: 'yes' })).toEqual({ beds: 4 });
    expect(filtersFromParams({ exact: 'yes' })).toEqual({});
    expect(filtersFromParams({ beds: '2', exact: 'yes', maxbeds: '3' })).toEqual({ beds: 2 });
    expect(filtersFromParams({ baths: '1', maxbaths: '2' })).toEqual({ baths: 1 });
  });

  it('UX-SR-32: the one move-in date was the day to be in by', () => {
    expect(filtersFromParams({ from: '2027-01-01' })).toEqual({ moveTo: '2027-01-01' });
    expect(filtersFromParams({ from: '2027-01-01', latest: '2027-02-01' })).toEqual({
      moveTo: '2027-02-01',
    });
    expect(filtersFromParams({ from: 'soon' })).toEqual({});
  });

  it('Q75: a stay asked for before is the longest shortest-lease a home may ask for', () => {
    expect(filtersFromParams({ stay: 'under_year' })).toEqual({ maxLease: 6 });
    expect(filtersFromParams({ stay: 'year' })).toEqual({ maxLease: 12 });
    expect(filtersFromParams({ stay: 'longer' })).toEqual({});
    expect(filtersFromParams({ stay: 'forever' })).toEqual({});
    // As it was written between 15 and 16 December 2026: so many months.
    expect(filtersFromParams({ stay: '6' })).toEqual({ maxLease: 6 });
    expect(filtersFromParams({ stay: '24' })).toEqual({ maxLease: 24 });
    expect(filtersFromParams({ stay: '18' })).toEqual({});
    // Today's name wins where an address holds both.
    expect(filtersFromParams({ stay: 'year', maxlease: '24' })).toEqual({ maxLease: 24 });
    expect(olderParams({ stay: 'year' }).maxlease).toBe('12');
    expect(olderParams({ stay: 'longer' }).maxlease).toBeUndefined();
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

  it('Q75: a duplex is an apartment', () => {
    expect(filtersFromParams({ type: 'duplex' })).toEqual({ type: ['apartment'] });
    expect(filtersFromParams({ type: 'apartment,duplex' })).toEqual({ type: ['apartment'] });
    expect(filtersFromParams({ type: 'duplex,house' })).toEqual({ type: ['apartment', 'house'] });
    expect(olderParams({ type: 'house' }).type).toBe('house');
  });

  it('UX-SR-32: "3 people" and "no pets" mean nothing now, and are left out', () => {
    expect(filtersFromParams({ people: '3', pets: 'no', beds: '2' })).toEqual({ beds: 2 });
    expect(olderParams({ people: '3', beds: '2' }).beds).toBe('2');
  });

  it('Q75: a saved search kept before is read the same way', () => {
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
        type: 'duplex',
      }),
    ).toEqual({
      where: 'greystones',
      beds: 2,
      moveTo: '2027-01-01',
      maxLease: 6,
      furnishing: ['part_furnished', 'unfurnished'],
      type: ['apartment'],
    });
    expect(fromOlderSearch({ stay: 'year', furnished: true, pets: true })).toEqual({
      maxLease: 12,
      furnishing: ['furnished'],
      pets: true,
    });
    expect(fromOlderSearch({ stay: 'longer', beds: 4, exactBeds: true })).toEqual({ beds: 4 });
    // As a search was kept between 15 and 16 December 2026.
    expect(
      fromOlderSearch({
        beds: 2,
        maxBeds: 3,
        baths: 1,
        maxBaths: 2,
        stay: 24,
        type: ['apartment', 'duplex', 'house'],
        pets: true,
      }),
    ).toEqual({ beds: 2, baths: 1, maxLease: 24, type: ['apartment', 'house'], pets: true });
    // Today's values pass through untouched, and win over an older one beside them.
    const today = {
      where: ['rathgar'],
      beds: 2,
      minLease: 6,
      maxLease: 24,
      furnishing: ['furnished'],
      type: ['studio'],
    };
    expect(fromOlderSearch(today)).toEqual(today);
    expect(fromOlderSearch({ stay: 'year', maxLease: 24 })).toEqual({ maxLease: 24 });
  });

  it('Q75: read whole, a search kept before is today’s search', () => {
    const kept = fromOlderSearch({
      where: 'greystones',
      beds: 2,
      maxBeds: 2,
      stay: 12,
      type: ['duplex'],
      furnished: true,
    });
    expect(wholeSearch(searchFiltersSchema.parse(kept))).toEqual({
      where: ['greystones'],
      beds: 2,
      maxLease: 12,
      type: ['apartment'],
      furnishing: ['furnished'],
    });
  });
});

describe('Q84: keywords', () => {
  it('Q84: a keyword is kept as plain lower-case words, whatever was typed', () => {
    expect(keywordsOf('Garage, Short-Term ,  CONSERVATORY')).toEqual([
      'garage',
      'short term',
      'conservatory',
    ]);
    // A fada or an apostrophe is dropped, as a home's own words are read.
    expect(keywordsOf('Dún Laoghaire, O’Connell')).toEqual(['dun laoghaire', 'oconnell']);
  });

  it('Q84: one too short, said twice or past the fifth is left out', () => {
    expect(keywordsOf('a, garage, Garage, , !!')).toEqual(['garage']);
    expect(keywordsOf('one, two, three, four, five, six')).toHaveLength(MAX_KEYWORDS);
    expect(keywordsOf('x'.repeat(41))).toEqual([]);
    expect(keywordsOf('')).toEqual([]);
  });

  it('Q84: keywords are in a search’s address, and reopen as they were', () => {
    expect(searchHref({ keywords: ['garage', 'short term'] })).toBe('/?kw=garage%2Cshort+term');
    expect(filtersFromParams({ kw: 'Garage,short term' })).toEqual({
      keywords: ['garage', 'short term'],
    });
    expect(reopened({ beds: 2, keywords: ['garage'] })).toEqual({ beds: 2, keywords: ['garage'] });
    // Nothing a keyword can hold reaches the database as anything but letters, digits and spaces.
    expect(filtersFromParams({ kw: '%_\\’;--' })).toEqual({});
    expect(hasFilters({ keywords: ['garage'] })).toBe(true);
  });
});

it('carries the map as a view preference, outside the matching and saved criteria', () => {
  const filters = { where: ['rathgar'], maxRent: 2300, beds: 2 };
  const href = searchHref(filters, { map: true, order: 'rent', rent: true });
  const params = Object.fromEntries(new URL(href, 'https://gaff.ie').searchParams);
  expect(params).toMatchObject({ view: 'map', sort: 'rent', rent: '1' });
  expect(filtersFromParams(params)).toEqual(filters);
  expect(searchHref(filters, { map: false })).toBe(searchHref(filters));
  expect(hasFilters(filtersFromParams({ view: 'map' }))).toBe(false);
});
