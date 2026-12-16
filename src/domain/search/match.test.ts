import { describe, expect, it } from 'vitest';
import { fixtureGazetteer } from '@/domain/places/fixture';
import { countOf } from './count';
import {
  berFits,
  farOff,
  keywordsMissing,
  missesOf,
  moveWindow,
  saysOf,
  type SearchableHome,
  searchHomes,
} from './match';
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
    const small = aHome({ bedrooms: 2 });
    const { fits, close } = searchHomes([small], { beds: 3 }, g);
    expect(fits).toEqual([]);
    expect(close).toEqual([{ home: small, miss: { point: 'beds', bedrooms: 2, asked: 3 } }]);
  });

  it('Q87: close means close: a rent within a tenth of what was asked, and no further', () => {
    const justOver = aHome({ rentCents: 990_00 });
    const wellOver = aHome({ rentCents: 991_00 });
    const farOver = aHome({ rentCents: 2_600_00 });
    const found = searchHomes([justOver, wellOver, farOver], { maxRent: 900 }, g);
    // €990 is a tenth over €900: close. €991 and €2,600 aren't, and aren't shown.
    expect(found.fits).toEqual([]);
    expect(found.close.map((each) => each.home.id)).toEqual([justOver.id]);
    // The same under the least asked: €1,350 is a tenth under €1,500.
    const under = aHome({ rentCents: 1_350_00 });
    const wellUnder = aHome({ rentCents: 1_349_00 });
    expect(
      searchHomes([under, wellUnder], { minRent: 1500 }, g).close.map((each) => each.home.id),
    ).toEqual([under.id]);
  });

  it('Q87: one room fewer is close, two fewer isn’t; a home that doesn’t say is never far off', () => {
    const two = aHome({ bedrooms: 2 });
    const one = aHome({ bedrooms: 1 });
    expect(searchHomes([two, one], { beds: 3 }, g).close.map((each) => each.home.id)).toEqual([
      two.id,
    ]);
    const oneBath = aHome({ bathrooms: 1 });
    const notSaid = aHome({ bathrooms: null });
    const baths = searchHomes([oneBath, notSaid, aHome({ bathrooms: 2 })], { baths: 3 }, g);
    // One bathroom is two fewer than three. The home that doesn't say may have them (UX-SR-23).
    expect(baths.close.map((each) => each.home.id).sort()).toEqual(
      [notSaid.id, baths.close.find((each) => each.home.bathrooms === 2)!.home.id].sort(),
    );
    expect(baths.close.map((each) => each.home.id)).not.toContain(oneBath.id);
  });

  it('Q87: a miss with a size is far off past its measure', () => {
    const today = '2026-12-16';
    expect(farOff({ point: 'maxRent', rentCents: 2_200_00, asked: 2000 }, today)).toBe(false);
    expect(farOff({ point: 'maxRent', rentCents: 2_201_00, asked: 2000 }, today)).toBe(true);
    expect(farOff({ point: 'beds', bedrooms: 0, asked: 1 }, today)).toBe(false);
    expect(farOff({ point: 'beds', bedrooms: 0, asked: 2 }, today)).toBe(true);
    expect(farOff({ point: 'baths', bathrooms: null, asked: 4 }, today)).toBe(false);
  });

  it('Q88: free within thirty days of the day asked is close, and later isn’t', () => {
    const today = '2026-12-16';
    const late = (availableFrom: string) =>
      farOff({ point: 'moveIn', availableFrom, asked: '2027-01-15' }, today);
    expect(late('2027-02-14')).toBe(false);
    expect(late('2027-02-15')).toBe(true);
    // "Now" is today, and "Within a month" a month from it.
    expect(farOff({ point: 'moveWhen', availableFrom: '2027-01-15', asked: 'now' }, today)).toBe(
      false,
    );
    expect(farOff({ point: 'moveWhen', availableFrom: '2027-01-16', asked: 'now' }, today)).toBe(
      true,
    );
    expect(farOff({ point: 'moveWhen', availableFrom: '2027-02-16', asked: 'month' }, today)).toBe(
      true,
    );
    // The lister wants someone in before the renter can come: by days, or by months.
    expect(farOff({ point: 'moveInBy', moveInBy: '2027-01-01', asked: '2027-01-15' }, today)).toBe(
      false,
    );
    expect(farOff({ point: 'moveInBy', moveInBy: '2026-11-01', asked: '2027-01-15' }, today)).toBe(
      true,
    );
    // Free early, with nothing said of how long the lister would wait: it may well suit.
    expect(
      farOff({ point: 'moveFrom', availableFrom: '2026-12-01', asked: '2027-03-01' }, today),
    ).toBe(false);
  });

  it('Q88: a home that says it hasn’t what was asked is far off; one that doesn’t say is close', () => {
    const today = '2026-12-16';
    // Said by the lister: no close match, so nothing needs explaining on a card.
    expect(farOff({ point: 'pets' }, today)).toBe(true);
    expect(farOff({ point: 'type', propertyType: 'apartment', asked: ['house'] }, today)).toBe(
      true,
    );
    expect(farOff({ point: 'parking', parking: 'none' }, today)).toBe(true);
    expect(
      farOff({ point: 'furnishing', furnished: 'unfurnished', asked: ['furnished'] }, today),
    ).toBe(true);
    expect(farOff({ point: 'ber', berRating: 'D1', asked: 'B' }, today)).toBe(true);
    expect(farOff({ point: 'lease', minStayMonths: 24, asked: 12 }, today)).toBe(true);
    expect(farOff({ point: 'dishwasher', said: true }, today)).toBe(true);
    // Not said: the home may well have it (UX-SR-23).
    expect(farOff({ point: 'parking', parking: null }, today)).toBe(false);
    expect(farOff({ point: 'furnishing', furnished: null, asked: ['furnished'] }, today)).toBe(
      false,
    );
    expect(farOff({ point: 'ber', berRating: null, asked: 'B' }, today)).toBe(false);
    expect(farOff({ point: 'lease', minStayMonths: null, asked: 12, least: true }, today)).toBe(
      false,
    );
    expect(farOff({ point: 'dishwasher', said: false }, today)).toBe(false);
    expect(farOff({ point: 'keywords', missing: ['garage'] }, today)).toBe(false);
    // In a search: a home that says no pets isn't shown to one that asks for pets.
    const noPets = aHome({ criteria: { noPets: true } });
    const silent = aHome({ parking: null });
    expect(searchHomes([noPets], { pets: true }, g)).toEqual({ fits: [], close: [] });
    expect(searchHomes([silent], { parking: true }, g).close.map((each) => each.home.id)).toEqual([
      silent.id,
    ]);
  });

  it('UX-SR-7: a home that misses on two points isn’t shown', () => {
    const home = aHome({ rentCents: 3_000_00, bedrooms: 1 });
    expect(searchHomes([home], { maxRent: 2400, beds: 2 }, g)).toEqual({ fits: [], close: [] });
  });

  it('UX-SR-7: a home somewhere else is never "close"', () => {
    const cork = aHome({ area: 'Douglas', county: 'Cork' });
    expect(searchHomes([cork], { where: ['ranelagh'] }, g)).toEqual({ fits: [], close: [] });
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
    const then = new Date('2026-11-17T12:00:00Z');
    expect(missesOf(home, { moveTo: '2026-11-20' }, then)).toEqual([
      { point: 'moveIn', availableFrom: '2026-12-01', asked: '2026-11-20' },
    ]);
    expect(missesOf(home, { moveTo: '2026-12-01' }, then)).toEqual([]);
    expect(missesOf(home, { maxLease: 6 })).toEqual([
      { point: 'lease', minStayMonths: 12, asked: 6 },
    ]);
    expect(missesOf(home, { maxLease: 12 })).toEqual([]);
    expect(missesOf(home, { pets: true })).toEqual([{ point: 'pets' }]);
    expect(missesOf(home, { type: ['house'] })).toEqual([
      { point: 'type', propertyType: 'apartment', asked: ['house'] },
    ]);
    expect(missesOf(aHome({ furnished: 'part_furnished' }), { furnishing: ['furnished'] })).toEqual(
      [{ point: 'furnishing', furnished: 'part_furnished', asked: ['furnished'] }],
    );
    expect(missesOf(aHome({ parking: null }), { parking: true })).toEqual([
      { point: 'parking', parking: null },
    ]);
  });

  it('UX-SR-7: the lister’s move-in date counts as the same point', () => {
    // The lister wants someone in by a day that has gone: the home can't be moved into now.
    const home = aHome({ criteria: { moveInBy: '2026-12-15', noPets: false } });
    const now = new Date('2026-12-20T12:00:00Z');
    expect(missesOf(home, { moveTo: '2027-01-10' }, now)).toEqual([
      { point: 'moveInBy', moveInBy: '2026-12-15', asked: '2026-12-20' },
    ]);
    // While that day is still to come, the home fits.
    expect(missesOf(home, { moveTo: '2027-01-10' }, new Date('2026-12-10T12:00:00Z'))).toEqual([]);
  });

  it('UX-SR-4: a home whose lister asked nothing about a point fits on it', () => {
    const open = aHome({ criteria: null });
    expect(missesOf(open, { pets: true, maxLease: 6 })).toEqual([]);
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
    const where = ['highfield-road-rathgar-dublin-6'];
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

  it('UX-SR-16: the least rent, and the least bathrooms', () => {
    const home = aHome();
    expect(missesOf(home, { minRent: 1900 })).toEqual([
      { point: 'minRent', rentCents: 1_850_00, asked: 1900 },
    ]);
    expect(missesOf(home, { minRent: 1850, maxRent: 1850 })).toEqual([]);
    expect(missesOf(home, { baths: 2 })).toEqual([{ point: 'baths', bathrooms: 1, asked: 2 }]);
    expect(missesOf(home, { baths: 1 })).toEqual([]);
  });

  it('UX-SR-16: any of several kinds of home', () => {
    const home = aHome({ propertyType: 'studio' });
    expect(missesOf(home, { type: ['apartment', 'studio'] })).toEqual([]);
    expect(missesOf(home, { type: ['apartment', 'house'] })).toEqual([
      { point: 'type', propertyType: 'studio', asked: ['apartment', 'house'] },
    ]);
    // A lister's "Other" is a kind no search asks for: it misses any kind that is asked.
    expect(missesOf(aHome({ propertyType: 'other' }), { type: ['house'] })).toEqual([
      { point: 'type', propertyType: 'other', asked: ['house'] },
    ]);
  });

  it('UX-SR-32: furnishing is any of the kinds asked for, as the lister answered', () => {
    const either = { furnishing: ['part_furnished' as const, 'unfurnished' as const] };
    expect(missesOf(aHome({ furnished: 'unfurnished' }), either)).toEqual([]);
    expect(missesOf(aHome({ furnished: 'part_furnished' }), either)).toEqual([]);
    expect(missesOf(aHome(), either)).toEqual([
      { point: 'furnishing', furnished: 'furnished', asked: ['part_furnished', 'unfurnished'] },
    ]);
    // Part furnished is its own answer now: asking for unfurnished alone doesn't take it.
    expect(
      missesOf(aHome({ furnished: 'part_furnished' }), { furnishing: ['unfurnished'] }),
    ).toEqual([{ point: 'furnishing', furnished: 'part_furnished', asked: ['unfurnished'] }]);
    // A home that doesn't say can't be said to fit (UX-SR-23).
    expect(missesOf(aHome({ furnished: null }), { furnishing: ['furnished'] })).toEqual([
      { point: 'furnishing', furnished: null, asked: ['furnished'] },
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

  it('UX-SR-23, Q88: a home that doesn’t say is close; one that says it has none isn’t shown', () => {
    const silent = says({});
    const without = says({ outdoorSpace: 'none' });
    const balcony = says({ outdoorSpace: 'balcony' });
    const { fits, close } = searchHomes([silent, without, balcony], { outdoor: true }, g);
    expect(fits).toEqual([balcony]);
    expect(close).toEqual([{ home: silent, miss: { point: 'outdoor', said: false } }]);
    // Both still miss the point: what differs is whether the lister said so.
    expect(missesOf(without, { outdoor: true })).toEqual([{ point: 'outdoor', said: true }]);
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

describe('UX-SR-19: how many homes a search would show', () => {
  const silent = aHome({ facts: { tour: false } });
  const dryer = aHome({ facts: { tour: false, appliances: ['dryer'] } });
  const both = aHome({ facts: { tour: false, appliances: ['dryer', 'dishwasher'] } });

  it('UX-SR-19: the homes that fit are counted, and the close ones by their point', () => {
    const count = countOf(searchHomes([silent, dryer, both], { dryer: true }, g));
    expect(count).toEqual({ fits: 2, close: { dryer: 1 } });
  });

  it('UX-SR-19: when none fits, the count is none, with what is close beside it', () => {
    const filters = { dryer: true as const, dishwasher: true as const, maxRent: 1800 };
    const count = countOf(searchHomes([silent, dryer, both], filters, g));
    // `both` misses only the rent; the others miss two or three points.
    expect(count).toEqual({ fits: 0, close: { maxRent: 1 } });
  });

  it('Q75: the lease, either way, is counted under one point', () => {
    const year = aHome({ criteria: { minStayMonths: 12, noPets: false } });
    const none = aHome({ criteria: { noPets: false } });
    // Q88: a lease the lister said, and that doesn't suit, is no close match; a home that
    // doesn't say its shortest lease is.
    expect(countOf(searchHomes([year, none], { maxLease: 6 }, g))).toEqual({
      fits: 1,
      close: {},
    });
    expect(countOf(searchHomes([year, none], { minLease: 24 }, g))).toEqual({
      fits: 0,
      close: { lease: 1 },
    });
  });
});

describe('UX-SR-29: several places, and a distance round them', () => {
  const ranelagh = aHome();
  const donnybrook = aHome({ addressLine1: '3 Marlborough Road', area: 'Donnybrook, Dublin 4' });
  const cork = aHome({ addressLine1: '5 Church Road', area: 'Douglas', county: 'Cork' });
  const ids = (found: { fits: SearchableHome[] }) => found.fits.map((h) => h.id).sort();

  it('UX-SR-29: a home is where the search looks when it is in any of its places', () => {
    const all = [ranelagh, donnybrook, cork];
    expect(ids(searchHomes(all, { where: ['ranelagh', 'donnybrook'] }, g))).toEqual(
      [ranelagh.id, donnybrook.id].sort(),
    );
    expect(ids(searchHomes(all, { where: ['donnybrook'] }, g))).toEqual([donnybrook.id]);
    expect(ids(searchHomes(all, { where: ['ranelagh', 'cork'] }, g))).toEqual(
      [ranelagh.id, cork.id].sort(),
    );
  });

  it('UX-SR-29: a place the index doesn’t know is left out; with none known, nowhere', () => {
    const all = [ranelagh, donnybrook, cork];
    expect(ids(searchHomes(all, { where: ['ranelagh', 'no-such-place-at-all'] }, g))).toEqual([
      ranelagh.id,
    ]);
    expect(searchHomes(all, { where: ['no-such-place-at-all'] }, g)).toEqual({
      fits: [],
      close: [],
    });
  });

  it('UX-SR-29: what a home misses is asked the same, whichever place it is in', () => {
    const dear = aHome({ rentCents: 2_150_00, area: 'Donnybrook, Dublin 4' });
    const { fits, close } = searchHomes(
      [ranelagh, dear, cork],
      { where: ['ranelagh', 'donnybrook'], maxRent: 2000 },
      g,
    );
    expect(fits).toEqual([ranelagh]);
    expect(close).toEqual([
      { home: dear, miss: { point: 'maxRent', rentCents: 2_150_00, asked: 2000 } },
    ]);
  });

  // Rathgar's centre is 53.3138, -6.274, and it reaches 1 km from it.
  const terenure = { addressLine1: '4 Fergus Road', area: 'Terenure, Dublin 6W' };
  const nearby = aHome({ ...terenure, point: { lat: 53.3003, lng: -6.274 } }); // 1.5 km south
  const further = aHome({ ...terenure, point: { lat: 53.2868, lng: -6.274 } }); // 3 km south
  const unpinned = aHome({ ...terenure });
  const inRathgar = aHome({ addressLine1: '9 Rathgar Road', area: 'Rathgar, Dublin 6' });

  it('UX-SR-29: "this area only" is the homes whose address names the place', () => {
    const found = searchHomes([nearby, further, unpinned, inRathgar], { where: ['rathgar'] }, g);
    expect(ids(found)).toEqual([inRathgar.id]);
  });

  it('UX-SR-29: a distance also takes the homes whose pin is within it of the place’s edge', () => {
    const all = [nearby, further, unpinned, inRathgar];
    expect(ids(searchHomes(all, { where: ['rathgar'], within: 1 }, g))).toEqual(
      [nearby.id, inRathgar.id].sort(),
    );
    expect(ids(searchHomes(all, { where: ['rathgar'], within: 3 }, g))).toEqual(
      [nearby.id, further.id, inRathgar.id].sort(),
    );
    // A home whose pin isn't placed is found by its address alone, whatever the distance.
    expect(ids(searchHomes(all, { where: ['rathgar'], within: 10 }, g))).not.toContain(unpinned.id);
  });

  it('UX-SR-29: a home past the place is never "close": it isn’t where the search looks', () => {
    const { fits, close } = searchHomes([further], { where: ['rathgar'], within: 1 }, g);
    expect(fits).toEqual([]);
    expect(close).toEqual([]);
  });

  it('UX-SR-29: one distance goes round every place that can take one', () => {
    // 1.5 km east of Donnybrook's centre (53.322, -6.237), which reaches 1 km.
    const sandymount = aHome({
      addressLine1: '2 Park Avenue',
      area: 'Sandymount, Dublin 4',
      point: { lat: 53.322, lng: -6.2144 },
    });
    const all = [nearby, sandymount, cork];
    expect(ids(searchHomes(all, { where: ['rathgar', 'donnybrook'], within: 1 }, g))).toEqual(
      [nearby.id, sandymount.id].sort(),
    );
    expect(searchHomes(all, { where: ['rathgar', 'donnybrook'] }, g).fits).toEqual([]);
  });

  it('UX-SR-29: a county takes no distance: it is its own edge', () => {
    // Bray is in Wicklow, a few kilometres past Dublin's edge and well inside 40 km of its middle.
    const bray = aHome({
      addressLine1: '7 Quinsborough Road',
      area: 'Bray',
      county: 'Wicklow',
      point: { lat: 53.2009, lng: -6.1111 },
    });
    expect(ids(searchHomes([ranelagh, bray], { where: ['dublin'], within: 10 }, g))).toEqual([
      ranelagh.id,
    ]);
  });

  it('UX-SR-29: round a road the distance is how far "near" reaches, as before', () => {
    const onIt = aHome({ point: { lat: 53.3158, lng: -6.267 } });
    const found = searchHomes(
      [onIt, donnybrook, cork],
      { where: ['highfield-road-rathgar-dublin-6', 'donnybrook'], within: 0.5 },
      g,
    );
    expect(ids(found)).toEqual([onIt.id, donnybrook.id].sort());
  });
});

describe('Q75: bedrooms and bathrooms, each as a least', () => {
  it('Q75: a home fits with as many bedrooms as were asked for, or more', () => {
    const two = aHome({ bedrooms: 2 });
    expect(missesOf(two, { beds: 1 })).toEqual([]);
    expect(missesOf(two, { beds: 2 })).toEqual([]);
    expect(missesOf(two, { beds: 3 })).toEqual([{ point: 'beds', bedrooms: 2, asked: 3 }]);
    // There is no most: a bigger home never misses on its bedrooms.
    expect(missesOf(aHome({ bedrooms: 6 }), { beds: 1 })).toEqual([]);
  });

  it('Q75: "5" is five or more; a studio has no bedroom', () => {
    expect(missesOf(aHome({ bedrooms: 7 }), { beds: 5 })).toEqual([]);
    expect(missesOf(aHome({ bedrooms: 4 }), { beds: 5 })).toEqual([
      { point: 'beds', bedrooms: 4, asked: 5 },
    ]);
    const studio = aHome({ bedrooms: 0, propertyType: 'studio' });
    expect(missesOf(studio, {})).toEqual([]);
    expect(missesOf(studio, { beds: 1 })).toEqual([{ point: 'beds', bedrooms: 0, asked: 1 }]);
  });

  it('Q75: bathrooms the same way', () => {
    const one = aHome({ bathrooms: 1 });
    expect(missesOf(one, { baths: 1 })).toEqual([]);
    expect(missesOf(one, { baths: 2 })).toEqual([{ point: 'baths', bathrooms: 1, asked: 2 }]);
    expect(missesOf(aHome({ bathrooms: 3 }), { baths: 2 })).toEqual([]);
  });

  it('Q75, UX-SR-23: a home that doesn’t say how many bathrooms is close, never hidden', () => {
    const silent = aHome({ bathrooms: null });
    expect(missesOf(silent, { baths: 1 })).toEqual([{ point: 'baths', bathrooms: null, asked: 1 }]);
    expect(missesOf(silent, {})).toEqual([]);
    expect(searchHomes([silent], { baths: 1 }, g).close).toHaveLength(1);
  });
});

describe('UX-SR-31: moving in between two dates', () => {
  const NOW = new Date('2026-12-12T12:00:00Z');
  const freeNow = aHome({ availableFrom: '2026-12-01' });
  const mid = aHome({ availableFrom: '2027-01-20' });
  const late = aHome({ availableFrom: '2027-02-10' });

  it('UX-SR-31: the days a search asks a home to be free between', () => {
    expect(moveWindow({}, '2026-12-12')).toBeNull();
    expect(moveWindow({ moveFrom: '2027-01-15', moveTo: '2027-01-30' }, '2026-12-12')).toEqual({
      from: '2027-01-15',
      to: '2027-01-30',
    });
    expect(moveWindow({ moveTo: '2027-01-30' }, '2026-12-12')).toEqual({
      from: null,
      to: '2027-01-30',
    });
    expect(moveWindow({ moveFrom: '2027-01-15' }, '2026-12-12')).toEqual({
      from: '2027-01-15',
      to: null,
    });
    // An earliest day that has come, or is today, is today: it asks nothing more.
    expect(moveWindow({ moveFrom: '2026-12-01' }, '2026-12-12')).toEqual({ from: null, to: null });
    expect(moveWindow({ moveFrom: '2026-12-12' }, '2026-12-12')).toEqual({ from: null, to: null });
    expect(moveWindow({ moveWhen: 'now' }, '2026-12-12')).toEqual({
      from: null,
      to: '2026-12-12',
    });
    expect(moveWindow({ moveWhen: 'month' }, '2026-12-12')).toEqual({
      from: null,
      to: '2027-01-12',
    });
    // A date takes the place of "now".
    expect(moveWindow({ moveWhen: 'now', moveTo: '2027-03-01' }, '2026-12-12')).toEqual({
      from: null,
      to: '2027-03-01',
    });
  });

  it('UX-SR-31: a home fits when the day it’s free from is between the two', () => {
    const between = { moveFrom: '2027-01-15', moveTo: '2027-01-30' };
    expect(missesOf(mid, between, NOW)).toEqual([]);
    expect(missesOf(aHome({ availableFrom: '2027-01-15' }), between, NOW)).toEqual([]);
    expect(missesOf(aHome({ availableFrom: '2027-01-30' }), between, NOW)).toEqual([]);
    expect(missesOf(late, between, NOW)).toEqual([
      { point: 'moveIn', availableFrom: '2027-02-10', asked: '2027-01-30' },
    ]);
    expect(missesOf(freeNow, between, NOW)).toEqual([
      { point: 'moveFrom', availableFrom: '2026-12-01', asked: '2027-01-15' },
    ]);
  });

  it('UX-SR-31: only a latest day: free now, or by then', () => {
    const by = { moveTo: '2027-01-30' };
    expect(missesOf(freeNow, by, NOW)).toEqual([]);
    expect(missesOf(mid, by, NOW)).toEqual([]);
    expect(missesOf(late, by, NOW)).toEqual([
      { point: 'moveIn', availableFrom: '2027-02-10', asked: '2027-01-30' },
    ]);
  });

  it('UX-SR-31: only an earliest day: free from then on, and not before', () => {
    const from = { moveFrom: '2027-01-15' };
    expect(missesOf(mid, from, NOW)).toEqual([]);
    expect(missesOf(late, from, NOW)).toEqual([]);
    expect(missesOf(freeNow, from, NOW)).toEqual([
      { point: 'moveFrom', availableFrom: '2026-12-01', asked: '2027-01-15' },
    ]);
    // Once that day has come it asks nothing: every home free by now fits.
    expect(missesOf(freeNow, from, new Date('2027-01-16T12:00:00Z'))).toEqual([]);
  });

  it('UX-SR-31: one point, so a home on the wrong side of the dates is close, not hidden', () => {
    const between = { moveFrom: '2027-01-15', moveTo: '2027-01-30' };
    const { fits, close } = searchHomes([freeNow, mid, late], between, g, NOW);
    expect(fits).toEqual([mid]);
    expect(close.map((c) => c.miss.point).sort()).toEqual(['moveFrom', 'moveIn']);
    // With another miss beside it, the home isn't shown.
    expect(searchHomes([freeNow], { ...between, beds: 3 }, g, NOW)).toEqual({
      fits: [],
      close: [],
    });
  });

  it('UX-SR-31: the lister’s own "move in by" is the same one point', () => {
    // Free now, but the lister wanted someone in by a day that has gone.
    const gone = aHome({
      availableFrom: '2026-12-01',
      criteria: { moveInBy: '2026-12-05', noPets: false },
    });
    expect(missesOf(gone, { moveTo: '2027-01-30' }, NOW)).toEqual([
      { point: 'moveInBy', moveInBy: '2026-12-05', asked: '2026-12-12' },
    ]);
    // Free too late is said first: one point, never two.
    const lateAndGone = aHome({
      availableFrom: '2027-02-10',
      criteria: { moveInBy: '2026-12-05', noPets: false },
    });
    expect(missesOf(lateAndGone, { moveTo: '2027-01-30' }, NOW)).toEqual([
      { point: 'moveIn', availableFrom: '2027-02-10', asked: '2027-01-30' },
    ]);
  });

  it('UX-SR-31: a home free before the earliest day fits when its lister would wait that long', () => {
    const from = { moveFrom: '2027-01-15' };
    // Free now, and the lister takes someone moving in up to the end of January: it fits.
    const waits = aHome({
      availableFrom: '2026-12-01',
      criteria: { moveInBy: '2027-01-31', noPets: false },
    });
    expect(missesOf(waits, from, NOW)).toEqual([]);
    // The lister's own day is the renter's earliest: still in time.
    const just = aHome({
      availableFrom: '2026-12-01',
      criteria: { moveInBy: '2027-01-15', noPets: false },
    });
    expect(missesOf(just, from, NOW)).toEqual([]);
    // The lister wants someone in before the renter can come: that is what the home says.
    const sooner = aHome({
      availableFrom: '2026-12-01',
      criteria: { moveInBy: '2027-01-10', noPets: false },
    });
    expect(missesOf(sooner, from, NOW)).toEqual([
      { point: 'moveInBy', moveInBy: '2027-01-10', asked: '2027-01-15' },
    ]);
    // A lister who hasn't said how long they would wait: free before the day asked for.
    expect(missesOf(freeNow, from, NOW)).toEqual([
      { point: 'moveFrom', availableFrom: '2026-12-01', asked: '2027-01-15' },
    ]);
  });
});

describe('UX-SR-32: lease length and pets considered', () => {
  const leaseOf = (minStayMonths: 6 | 12 | 24 | 36) =>
    aHome({ criteria: { minStayMonths, noPets: false } });
  const unsaid = aHome({ criteria: { noPets: false } });

  it('Q75: the most lease: the shortest lease a home asks for is no longer than it', () => {
    expect(missesOf(leaseOf(6), { maxLease: 6 })).toEqual([]);
    expect(missesOf(leaseOf(12), { maxLease: 6 })).toEqual([
      { point: 'lease', minStayMonths: 12, asked: 6 },
    ]);
    expect(missesOf(leaseOf(12), { maxLease: 12 })).toEqual([]);
    expect(missesOf(leaseOf(24), { maxLease: 12 })).toEqual([
      { point: 'lease', minStayMonths: 24, asked: 12 },
    ]);
    expect(missesOf(leaseOf(36), { maxLease: 24 })).toEqual([
      { point: 'lease', minStayMonths: 36, asked: 24 },
    ]);
    expect(missesOf(leaseOf(36), { maxLease: 36 })).toEqual([]);
    // A home that asks for no shortest lease fits any most.
    expect(missesOf(unsaid, { maxLease: 6 })).toEqual([]);
    expect(missesOf(aHome({ criteria: null }), { maxLease: 6 })).toEqual([]);
  });

  it('Q75: the least lease: the shortest lease a home gives is at least that long', () => {
    expect(missesOf(leaseOf(12), { minLease: 12 })).toEqual([]);
    expect(missesOf(leaseOf(24), { minLease: 12 })).toEqual([]);
    expect(missesOf(leaseOf(6), { minLease: 12 })).toEqual([
      { point: 'lease', minStayMonths: 6, asked: 12, least: true },
    ]);
    expect(missesOf(leaseOf(24), { minLease: 36 })).toEqual([
      { point: 'lease', minStayMonths: 24, asked: 36, least: true },
    ]);
  });

  it('Q75, UX-SR-23: a home that doesn’t say its shortest lease misses a least, and says so', () => {
    expect(missesOf(unsaid, { minLease: 6 })).toEqual([
      { point: 'lease', minStayMonths: null, asked: 6, least: true },
    ]);
    expect(missesOf(aHome({ criteria: null }), { minLease: 12 })).toEqual([
      { point: 'lease', minStayMonths: null, asked: 12, least: true },
    ]);
    // It is close, never hidden.
    const found = searchHomes([unsaid], { minLease: 6 }, g);
    expect(found.fits).toEqual([]);
    expect(found.close).toHaveLength(1);
  });

  it('Q75: a least and a most together are one point, whichever side the home is on', () => {
    const range = { minLease: 12 as const, maxLease: 24 as const };
    expect(missesOf(leaseOf(12), range)).toEqual([]);
    expect(missesOf(leaseOf(24), range)).toEqual([]);
    expect(missesOf(leaseOf(6), range)).toEqual([
      { point: 'lease', minStayMonths: 6, asked: 12, least: true },
    ]);
    expect(missesOf(leaseOf(36), range)).toEqual([
      { point: 'lease', minStayMonths: 36, asked: 24 },
    ]);
    expect(missesOf(unsaid, range)).toHaveLength(1);
    const { fits, close } = searchHomes(
      [leaseOf(6), leaseOf(12), leaseOf(24), leaseOf(36)],
      range,
      g,
    );
    expect(fits).toHaveLength(2);
    // Q88: each said a lease outside the range, so neither is a close match.
    expect(close).toEqual([]);
    expect(searchHomes([unsaid], range, g).close.map((c) => c.miss.point)).toEqual(['lease']);
  });

  it('UX-SR-32: "pets considered" is the letting’s own answer, and nothing about the renter', () => {
    expect(missesOf(aHome({ criteria: { noPets: true } }), { pets: true })).toEqual([
      { point: 'pets' },
    ]);
    expect(missesOf(aHome({ criteria: { noPets: false } }), { pets: true })).toEqual([]);
    expect(missesOf(aHome({ criteria: null }), { pets: true })).toEqual([]);
    const { fits, close } = searchHomes(
      [aHome({ criteria: { noPets: true } }), aHome({ criteria: { noPets: false } })],
      { pets: true },
      g,
    );
    expect(fits).toHaveLength(1);
    // Q88: the lister said no pets, so the home is no close match, and isn't shown.
    expect(close).toEqual([]);
  });

  it('UX-SR-32: "Listed" reaches back 14 and 30 days', () => {
    const NOW = new Date('2026-12-12T12:00:00Z');
    const tenDays = aHome({ liveAt: new Date('2026-12-02T09:00:00Z') });
    const twentyDays = aHome({ liveAt: new Date('2026-11-22T09:00:00Z') });
    const old = aHome({ liveAt: new Date('2026-10-01T09:00:00Z') });
    const all = [tenDays, twentyDays, old];
    expect(searchHomes(all, { listed: 7 }, g, NOW).fits).toEqual([]);
    expect(searchHomes(all, { listed: 14 }, g, NOW).fits).toEqual([tenDays]);
    expect(searchHomes(all, { listed: 30 }, g, NOW)).toEqual({
      fits: [tenDays, twentyDays],
      close: [],
    });
  });
});

describe('Q84: keywords', () => {
  const home = aHome({
    addressLine1: '4 Mill Lane',
    description:
      'A bright flat with a south-facing balcony. Off-street parking and a garage. Short-term lets considered; no pets.',
  });

  it('Q84: a keyword is found as whole words of the description, in any case', () => {
    expect(keywordsMissing(home, ['balcony', 'garage'])).toEqual([]);
    expect(keywordsMissing(home, ['short term'])).toEqual([]);
    // Part of a word isn't the word: "park" isn't "parking", nor "pet" "pets".
    expect(keywordsMissing(home, ['park', 'pet', 'conservatory'])).toEqual([
      'park',
      'pet',
      'conservatory',
    ]);
    // A phrase is its words in their order, side by side.
    expect(keywordsMissing(home, ['term short', 'bright balcony'])).toEqual([
      'term short',
      'bright balcony',
    ]);
  });

  it('Q84: the address counts too, and a home with no description has only that', () => {
    expect(keywordsMissing(home, ['mill lane'])).toEqual([]);
    const bare = aHome({ addressLine1: '4 Mill Lane', description: null });
    expect(keywordsMissing(bare, ['mill lane', 'ranelagh'])).toEqual([]);
    expect(keywordsMissing(bare, ['balcony'])).toEqual(['balcony']);
    expect(keywordsMissing(aHome(), ['balcony'])).toEqual(['balcony']);
  });

  it('Q84, UX-SR-23: a home that doesn’t say a keyword misses on one point, and is close', () => {
    expect(missesOf(home, { keywords: ['balcony'] })).toEqual([]);
    expect(missesOf(home, { keywords: ['balcony', 'conservatory', 'sauna'] })).toEqual([
      { point: 'keywords', missing: ['conservatory', 'sauna'] },
    ]);
    const other = aHome({ description: 'A quiet house with a conservatory.' });
    const found = searchHomes([home, other], { keywords: ['garage'] }, g);
    expect(found.fits).toEqual([home]);
    expect(found.close).toEqual([
      { home: other, miss: { point: 'keywords', missing: ['garage'] } },
    ]);
    // With another point missed as well, it is no longer close.
    expect(searchHomes([other], { keywords: ['garage'], beds: 4 }, g)).toEqual({
      fits: [],
      close: [],
    });
  });
});
