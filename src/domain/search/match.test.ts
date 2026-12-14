import { describe, expect, it } from 'vitest';
import { fixtureGazetteer } from '@/domain/places/fixture';
import { countOf, dropOffers, dropped } from './count';
import { berFits, missesOf, saysOf, type SearchableHome, searchHomes } from './match';
import { orderHomes, ordersFor } from './order';

let n = 0;
function aHome(over: Partial<SearchableHome> = {}): SearchableHome {
  n += 1;
  return {
    id: `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`,
    addressLine1: `${n} Ranelagh Road`,
    addressLine2: null,
    area: 'Ranelagh, Dublin 6',
    county: 'Dublin',
    eircode: null,
    rentCents: 1_850_00,
    availableFrom: '2026-12-01',
    propertyType: 'apartment',
    bedrooms: 2,
    bathrooms: 1,
    furnished: 'furnished',
    parking: 'street',
    berRating: 'B2',
    facts: { tour: false },
    criteria: { maxOccupants: 3, noPets: true, minStayMonths: 12 },
    liveAt: new Date(`2026-11-${String(n % 28 || 1).padStart(2, '0')}T12:00:00Z`),
    ...over,
  };
}

const g = fixtureGazetteer();

describe('UX-SR-7: homes that fit first, then "Close to what you asked"', () => {
  it('UX-SR-7: homes that fit everything come first, newest first', () => {
    const older = aHome({ liveAt: new Date('2026-11-01T09:00:00Z') });
    const newer = aHome({ liveAt: new Date('2026-11-10T09:00:00Z') });
    const { fits, close } = searchHomes([older, newer], { beds: 2, maxRent: 2000 }, g);
    expect(fits.map((h) => h.id)).toEqual([newer.id, older.id]);
    expect(close).toEqual([]);
  });

  it('UX-SR-7: a home that misses on one point follows, saying the point', () => {
    const small = aHome({ criteria: { maxOccupants: 2, noPets: false } });
    const { fits, close } = searchHomes([small], { people: 3 }, g);
    expect(fits).toEqual([]);
    expect(close).toEqual([{ home: small, miss: { point: 'people', maxOccupants: 2, asked: 3 } }]);
  });

  it('UX-SR-7: a home that misses on two points isn’t shown', () => {
    const home = aHome({ rentCents: 3_000_00, bedrooms: 1 });
    expect(searchHomes([home], { maxRent: 2400, beds: 2 }, g)).toEqual({ fits: [], close: [] });
  });

  it('UX-SR-7: a home somewhere else is never "close"', () => {
    const cork = aHome({ area: 'Douglas', county: 'Cork' });
    expect(searchHomes([cork], { where: 'ranelagh' }, g)).toEqual({ fits: [], close: [] });
  });

  it('UX-SR-2: with no filters, every home fits, newest first', () => {
    const homes = [aHome(), aHome({ county: 'Cork', area: 'Douglas' })];
    expect(searchHomes(homes, {}, g).fits).toHaveLength(2);
  });
});

describe('UX-MT-14, UX-MT-15: matching reads only the home’s facts and fixed terms', () => {
  it('UX-SR-4: each allowed filter against its fact', () => {
    const home = aHome();
    expect(missesOf(home, { maxRent: 1800 })).toEqual([
      { point: 'maxRent', rentCents: 1_850_00, asked: 1800 },
    ]);
    expect(missesOf(home, { maxRent: 1850 })).toEqual([]);
    expect(missesOf(home, { beds: 3 })).toEqual([{ point: 'beds', bedrooms: 2, asked: 3 }]);
    expect(missesOf(home, { beds: 1 })).toEqual([]);
    expect(missesOf(home, { moveIn: '2026-11-20' })).toEqual([
      { point: 'moveIn', availableFrom: '2026-12-01', asked: '2026-11-20' },
    ]);
    expect(missesOf(home, { moveIn: '2026-12-01' })).toEqual([]);
    expect(missesOf(home, { stay: 'under_year' })).toEqual([
      { point: 'stay', minStayMonths: 12, asked: 'under_year' },
    ]);
    expect(missesOf(home, { stay: 'year' })).toEqual([]);
    expect(missesOf(home, { pets: true })).toEqual([{ point: 'pets' }]);
    expect(missesOf(home, { pets: false })).toEqual([]);
    expect(missesOf(home, { type: ['house'] })).toEqual([
      { point: 'type', propertyType: 'apartment', asked: ['house'] },
    ]);
    expect(missesOf(aHome({ furnished: 'part_furnished' }), { furnished: true })).toEqual([
      { point: 'furnished', furnished: 'part_furnished' },
    ]);
    expect(missesOf(aHome({ parking: null }), { parking: true })).toEqual([
      { point: 'parking', parking: null },
    ]);
  });

  it('UX-SR-7: the lister’s move-in date counts as the same point', () => {
    const home = aHome({ criteria: { moveInBy: '2026-12-15', noPets: false } });
    expect(missesOf(home, { moveIn: '2027-01-10' })).toEqual([
      { point: 'moveInBy', moveInBy: '2026-12-15', asked: '2027-01-10' },
    ]);
  });

  it('UX-SR-4: a home whose lister asked nothing about a point fits on it', () => {
    const open = aHome({ criteria: null });
    expect(missesOf(open, { people: 6, pets: true, stay: 'under_year' })).toEqual([]);
  });
});

describe('M57, M113: where a home is, by its pin', () => {
  const view = { minLat: 53.31, minLng: -6.27, maxLat: 53.33, maxLng: -6.24 };

  it('M57: a map area holds the homes whose pin is in it, and none without a pin', () => {
    const inside = aHome({ point: { lat: 53.32, lng: -6.255 } });
    const outside = aHome({ point: { lat: 53.4, lng: -6.255 } });
    const unpinned = aHome();
    const { fits } = searchHomes([inside, outside, unpinned], { box: view }, g);
    expect(fits.map((h) => h.id)).toEqual([inside.id]);
  });

  it('M113: "near" a street finds the pinned homes within the distance asked', () => {
    const onIt = aHome({ point: { lat: 53.3158, lng: -6.267 } });
    const twoKm = aHome({ point: { lat: 53.3336, lng: -6.264 } });
    const where = 'highfield-road-rathgar-dublin-6';
    expect(searchHomes([onIt, twoKm], { where }, g).fits.map((h) => h.id)).toEqual([onIt.id]);
    expect(
      searchHomes([onIt, twoKm], { where, within: 3 }, g)
        .fits.map((h) => h.id)
        .sort(),
    ).toEqual([onIt.id, twoKm.id].sort());
  });
});

describe('UX-SR-16: the filters added beside Daft, Rightmove, Zoopla, Zillow and Airbnb', () => {
  const NOW = new Date('2026-12-12T12:00:00Z');

  it('UX-SR-16: the least rent, bathrooms, and exactly so many bedrooms', () => {
    const home = aHome();
    expect(missesOf(home, { minRent: 1900 })).toEqual([
      { point: 'minRent', rentCents: 1_850_00, asked: 1900 },
    ]);
    expect(missesOf(home, { minRent: 1850, maxRent: 1850 })).toEqual([]);
    expect(missesOf(home, { baths: 2 })).toEqual([{ point: 'baths', bathrooms: 1, asked: 2 }]);
    expect(missesOf(home, { baths: 1 })).toEqual([]);
    // "At least 1" takes a 2-bed; "exactly 1" doesn't.
    expect(missesOf(home, { beds: 1 })).toEqual([]);
    expect(missesOf(home, { beds: 1, exactBeds: true })).toEqual([
      { point: 'beds', bedrooms: 2, asked: 1, exact: true },
    ]);
    expect(missesOf(home, { beds: 2, exactBeds: true })).toEqual([]);
    // "4" is four or more, exactly or not.
    expect(missesOf(aHome({ bedrooms: 5 }), { beds: 4, exactBeds: true })).toEqual([]);
  });

  it('UX-SR-16: any of several kinds of home', () => {
    const home = aHome({ propertyType: 'duplex' });
    expect(missesOf(home, { type: ['apartment', 'duplex'] })).toEqual([]);
    expect(missesOf(home, { type: ['apartment', 'house'] })).toEqual([
      { point: 'type', propertyType: 'duplex', asked: ['apartment', 'house'] },
    ]);
  });

  it('UX-SR-16: unfurnished takes a part furnished home, and never a furnished one', () => {
    expect(missesOf(aHome({ furnished: 'unfurnished' }), { furnished: false })).toEqual([]);
    expect(missesOf(aHome({ furnished: 'part_furnished' }), { furnished: false })).toEqual([]);
    expect(missesOf(aHome(), { furnished: false })).toEqual([
      { point: 'furnished', furnished: 'furnished', asked: 'unfurnished' },
    ]);
  });

  it('UX-SR-16: "Now" is a home free today, and "Within a month" one free by a month from today', () => {
    const free = aHome({ availableFrom: '2026-12-01' });
    const soon = aHome({ availableFrom: '2027-01-10' });
    const later = aHome({ availableFrom: '2027-02-01' });
    expect(missesOf(free, { moveWhen: 'now' }, NOW)).toEqual([]);
    expect(missesOf(soon, { moveWhen: 'now' }, NOW)).toEqual([
      { point: 'moveWhen', availableFrom: '2027-01-10', asked: 'now' },
    ]);
    expect(missesOf(soon, { moveWhen: 'month' }, NOW)).toEqual([]);
    expect(missesOf(later, { moveWhen: 'month' }, NOW)).toEqual([
      { point: 'moveWhen', availableFrom: '2027-02-01', asked: 'month' },
    ]);
    // A home whose lister wants someone in before today is the same one point.
    const gone = aHome({ criteria: { moveInBy: '2026-12-05', noPets: false } });
    expect(missesOf(gone, { moveWhen: 'now' }, NOW)).toEqual([
      { point: 'moveInBy', moveInBy: '2026-12-05', asked: '2026-12-12' },
    ]);
  });

  it('UX-SR-16: the energy rating asked for, or better', () => {
    expect(berFits('A3', 'A')).toBe(true);
    expect(berFits('B1', 'A')).toBe(false);
    expect(berFits('A1', 'B')).toBe(true);
    expect(berFits('B3', 'B')).toBe(true);
    expect(berFits('C1', 'B')).toBe(false);
    expect(berFits('C3', 'C')).toBe(true);
    expect(berFits('D1', 'C')).toBe(false);
    expect(berFits('exempt', 'C')).toBe(false);
    expect(berFits(null, 'C')).toBe(false);
    expect(missesOf(aHome({ berRating: 'D2' }), { ber: 'B' })).toEqual([
      { point: 'ber', berRating: 'D2', asked: 'B' },
    ]);
  });

  it('UX-SR-16: "Listed" holds only homes listed since, and an older one is never close', () => {
    const today = aHome({ liveAt: new Date('2026-12-12T09:00:00Z') });
    const twoDays = aHome({ liveAt: new Date('2026-12-10T09:00:00Z') });
    const old = aHome({ liveAt: new Date('2026-11-20T09:00:00Z') });
    const all = [today, twoDays, old];
    expect(searchHomes(all, { listed: 1 }, g, NOW)).toEqual({ fits: [today], close: [] });
    expect(searchHomes(all, { listed: 3 }, g, NOW).fits).toEqual([today, twoDays]);
    expect(searchHomes(all, { listed: 7 }, g, NOW).fits).toEqual([today, twoDays]);
  });
});

describe('UX-SR-23: a home fits a fact asked for only when its lister said so', () => {
  const says = (facts: Partial<SearchableHome['facts']>) =>
    aHome({ facts: { tour: false, ...facts } });

  it('UX-SR-23: each fact as yes, no or not said', () => {
    expect(saysOf(says({}), 'outdoor')).toBe('not_said');
    expect(saysOf(says({ outdoorSpace: 'none' }), 'outdoor')).toBe('no');
    expect(saysOf(says({ outdoorSpace: 'balcony' }), 'outdoor')).toBe('yes');
    expect(saysOf(says({ outdoorSpace: 'shared_garden' }), 'garden')).toBe('no');
    expect(saysOf(says({ outdoorSpace: 'garden' }), 'garden')).toBe('yes');
    expect(saysOf(says({}), 'washer')).toBe('not_said');
    expect(saysOf(says({ appliances: ['dryer'] }), 'washer')).toBe('no');
    expect(saysOf(says({ appliances: ['dryer', 'washing_machine'] }), 'washer')).toBe('yes');
    expect(saysOf(says({ appliances: ['dishwasher'] }), 'dishwasher')).toBe('yes');
    expect(saysOf(says({ appliances: ['dishwasher'] }), 'dryer')).toBe('no');
    expect(saysOf(says({}), 'ensuite')).toBe('not_said');
    expect(saysOf(says({ ensuites: 1 }), 'ensuite')).toBe('yes');
    expect(saysOf(says({ broadband: 'other' }), 'fibre')).toBe('no');
    expect(saysOf(says({ broadband: 'fibre' }), 'fibre')).toBe('yes');
    expect(saysOf(says({}), 'tour')).toBe('no');
    expect(saysOf(says({ tour: true }), 'tour')).toBe('yes');
  });

  it('UX-SR-16: "Ground floor or a lift" is the ground floor, or any floor with a lift', () => {
    expect(saysOf(says({ floor: 0 }), 'access')).toBe('yes');
    expect(saysOf(says({ floor: 3, lift: true }), 'access')).toBe('yes');
    expect(saysOf(says({ lift: true }), 'access')).toBe('yes');
    expect(saysOf(says({ floor: 3, lift: false }), 'access')).toBe('no');
    expect(saysOf(says({ floor: -1, lift: false }), 'access')).toBe('no');
    // Upstairs, with nothing said of a lift; or nothing said at all.
    expect(saysOf(says({ floor: 3 }), 'access')).toBe('not_said');
    expect(saysOf(says({ lift: false }), 'access')).toBe('not_said');
    expect(saysOf(says({}), 'access')).toBe('not_said');
  });

  it('UX-SR-23: a home that doesn’t say is close, and says it doesn’t say', () => {
    const silent = says({});
    const without = says({ outdoorSpace: 'none' });
    const balcony = says({ outdoorSpace: 'balcony' });
    const { fits, close } = searchHomes([silent, without, balcony], { outdoor: true }, g);
    expect(fits).toEqual([balcony]);
    expect(close).toEqual(
      expect.arrayContaining([
        { home: silent, miss: { point: 'outdoor', said: false } },
        { home: without, miss: { point: 'outdoor', said: true } },
      ]),
    );
  });

  it('UX-SR-23: parking keeps its own words for none and not given', () => {
    expect(missesOf(aHome({ parking: 'none' }), { parking: true })).toEqual([
      { point: 'parking', parking: 'none' },
    ]);
  });
});

describe('UX-SR-22: the order of the results', () => {
  const NOW = new Date('2026-12-12T12:00:00Z');
  const cheap = aHome({
    rentCents: 1_500_00,
    availableFrom: '2027-02-01',
    liveAt: new Date('2026-12-01T09:00:00Z'),
  });
  const mid = aHome({
    rentCents: 1_900_00,
    availableFrom: '2026-11-01',
    liveAt: new Date('2026-12-03T09:00:00Z'),
  });
  const dear = aHome({
    rentCents: 2_600_00,
    availableFrom: '2026-12-10',
    liveAt: new Date('2026-12-05T09:00:00Z'),
  });
  const results = searchHomes([cheap, mid, dear], {}, g, NOW);
  const ids = (order: Parameters<typeof orderHomes>[1], centre = null as never) =>
    orderHomes(results, order, centre, NOW).fits.map((h) => h.id);

  it('UX-SR-22: newest first unless asked', () => {
    expect(ids('newest')).toEqual([dear.id, mid.id, cheap.id]);
  });

  it('UX-SR-22: lowest rent first, and highest', () => {
    expect(ids('rent')).toEqual([cheap.id, mid.id, dear.id]);
    expect(ids('rent_desc')).toEqual([dear.id, mid.id, cheap.id]);
  });

  it('UX-SR-22: soonest to move into: homes free already are equal, newest first', () => {
    expect(ids('soonest')).toEqual([dear.id, mid.id, cheap.id]);
    const freeLater = aHome({
      availableFrom: '2026-12-20',
      liveAt: new Date('2026-12-11T09:00:00Z'),
    });
    const again = searchHomes([cheap, mid, dear, freeLater], {}, g, NOW);
    expect(orderHomes(again, 'soonest', null, NOW).fits.map((h) => h.id)).toEqual([
      dear.id,
      mid.id,
      freeLater.id,
      cheap.id,
    ]);
  });

  it('UX-SR-22: nearest first, with homes that have no pin after those that do', () => {
    const centre = { lat: 53.3158, lng: -6.267 };
    const near = aHome({
      point: { lat: 53.316, lng: -6.267 },
      liveAt: new Date('2026-11-01T09:00:00Z'),
    });
    const far = aHome({
      point: { lat: 53.33, lng: -6.26 },
      liveAt: new Date('2026-12-09T09:00:00Z'),
    });
    const unpinned = aHome({ liveAt: new Date('2026-12-11T09:00:00Z') });
    const found = searchHomes([near, far, unpinned], {}, g, NOW);
    expect(orderHomes(found, 'nearest', centre, NOW).fits.map((h) => h.id)).toEqual([
      near.id,
      far.id,
      unpinned.id,
    ]);
    // With nowhere to measure from, it is newest first.
    expect(orderHomes(found, 'nearest', null, NOW).fits).toEqual(found.fits);
  });

  it('UX-SR-22: homes that fit stay before homes that are close', () => {
    const close = aHome({ rentCents: 1_000_00, bedrooms: 1 });
    const fit = aHome({ rentCents: 2_000_00 });
    const found = orderHomes(searchHomes([close, fit], { beds: 2 }, g, NOW), 'rent', null, NOW);
    expect(found.fits.map((h) => h.id)).toEqual([fit.id]);
    expect(found.close.map((c) => c.home.id)).toEqual([close.id]);
  });

  it('UX-SR-22: "Nearest first" is offered only near a road or landmark', () => {
    expect(ordersFor(false)).not.toContain('nearest');
    expect(ordersFor(true)).toContain('nearest');
  });
});

describe('UX-SR-19, UX-SR-20: how many homes, and which filter to drop', () => {
  const silent = aHome({ facts: { tour: false } });
  const dryer = aHome({ facts: { tour: false, appliances: ['dryer'] } });
  const both = aHome({ facts: { tour: false, appliances: ['dryer', 'dishwasher'] } });

  it('UX-SR-19: the homes that fit are counted', () => {
    const count = countOf(searchHomes([silent, dryer, both], { dryer: true }, g));
    expect(count).toEqual({ fits: 2, close: { dryer: 1 } });
    expect(dropOffers(count, { dryer: true })).toEqual([]);
  });

  it('UX-SR-20: when none fits, the filter that brings back the most homes is offered first', () => {
    const filters = { dryer: true as const, dishwasher: true as const, maxRent: 1800 };
    const count = countOf(searchHomes([silent, dryer, both], filters, g));
    // `both` misses only the rent; the others miss two or three points.
    expect(count).toEqual({ fits: 0, close: { maxRent: 1 } });
    const [offer] = dropOffers(count, filters);
    expect(offer).toEqual({ key: 'maxRent', keys: ['maxRent'], homes: 1 });
    expect(dropped(filters, offer!)).toEqual({ dryer: true, dishwasher: true });
  });

  it('UX-SR-20: at most two offers, and "exactly" goes with the bedrooms', () => {
    const count = { fits: 0, close: { beds: 3, moveIn: 1, moveInBy: 2, pets: 1, ber: 5 } };
    const filters = {
      beds: 2,
      exactBeds: true as const,
      moveIn: '2027-01-01',
      pets: true,
      ber: 'A' as const,
    };
    expect(dropOffers(count, filters)).toEqual([
      { key: 'ber', keys: ['ber'], homes: 5 },
      { key: 'beds', keys: ['beds', 'exactBeds'], homes: 3 },
    ]);
    // The two sides of the move-in date are one filter to drop.
    expect(dropOffers({ fits: 0, close: { moveIn: 1, moveInBy: 2 } }, filters)).toEqual([
      { key: 'moveIn', keys: ['moveIn'], homes: 3 },
    ]);
  });
});
