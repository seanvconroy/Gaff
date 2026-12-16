import { describe, expect, it } from 'vitest';
import {
  filterKeys,
  furnishings,
  leases,
  LISTED_DAYS,
  musts,
  orders,
  type SearchFilters,
  searchTypes,
} from '@/domain/search/filters';
import { searchWords } from './saved';
import {
  awayWords,
  bathWords,
  bedWords,
  availableFrom,
  cardFacts,
  cardLine,
  cardListed,
  cardWhere,
  cardWords,
  chipLabel,
  chipsOf,
  featureWords,
  fitHeading,
  homesHeading,
  keywordWords,
  leaseWords,
  missWords,
  moveWords,
  placeDescription,
  plusWords,
  rentWords,
  searchCopy,
  searchedWhere,
  withinWords,
} from './search';

const NOW = new Date('2026-11-17T12:00:00Z');

describe('UX-SR-3: the chips say what Gaff understood', () => {
  it('UX-SR-3: as the PRD writes them', () => {
    const filters: SearchFilters = {
      where: ['ranelagh'],
      beds: 2,
      maxRent: 2400,
      moveTo: '2027-01-01',
      maxLease: 12,
      pets: true,
      type: ['apartment'],
      furnishing: ['furnished'],
      parking: true,
    };
    // The place's name comes from Gaff's place index, looked up on the server.
    const shown = filterKeys.filter((key) => filters[key] !== undefined);
    expect(shown.map((key) => chipLabel(key, filters, NOW, 'Ranelagh, Dublin 6'))).toEqual([
      'Ranelagh, Dublin 6',
      'Up to €2,400 a month',
      '2+ bedrooms',
      'Apartment',
      'Furnished',
      'Move in by 1 January 2027',
      'Lease up to 1 year',
      'Pets considered',
      'Parking',
    ]);
    expect(chipLabel('beds', { beds: 5 })).toBe('5+ bedrooms');
    expect(chipLabel('pets', { pets: true })).toBe('Pets considered');
  });

  it('M113, M57: says how far a "near" search reaches, and a map area', () => {
    expect(chipLabel('within', { where: ['highfield-road'], within: 0.5 })).toBe('Within 500 m');
    expect(chipLabel('within', { where: ['highfield-road'], within: 2 })).toBe('Within 2 km');
    const box = { minLat: 53.3, minLng: -6.3, maxLat: 53.34, maxLng: -6.22 };
    expect(chipLabel('box', { box })).toBe('Map area');
    // UX-SR-13: drawn areas are named by the server, by the area they are nearest.
    const square = [
      { lat: 53.32, lng: -6.28 },
      { lat: 53.32, lng: -6.25 },
      { lat: 53.3, lng: -6.25 },
    ];
    expect(chipLabel('shapes', { shapes: [square] })).toBe('Drawn area');
    expect(chipLabel('shapes', { shapes: [square, square] })).toBe('2 drawn areas');
    expect(chipLabel('shapes', { shapes: [square] }, new Date(), 'Drawn area near Rathgar')).toBe(
      'Drawn area near Rathgar',
    );
  });
});

describe('UX-SR-6: a card says the home in one line', () => {
  it('UX-SR-6: "2-bed apartment · Ranelagh, Dublin 6"', () => {
    const home = {
      bedrooms: 2,
      propertyType: 'apartment',
      area: 'Ranelagh, Dublin 6',
      county: 'Dublin',
    };
    expect(cardLine(home)).toBe('2-bed apartment · Ranelagh, Dublin 6');
    expect(cardLine({ ...home, area: 'Bray', county: 'Wicklow', propertyType: 'house' })).toBe(
      '2-bed house · Bray, Co. Wicklow',
    );
    expect(cardLine({ ...home, bedrooms: 0, propertyType: 'studio' })).toBe(
      'Studio · Ranelagh, Dublin 6',
    );
  });

  it('UX-SR-6, Q86: what the home is, with its bathrooms where the lister said', () => {
    const home = { bedrooms: 2, bathrooms: 1, propertyType: 'apartment' };
    expect(cardFacts(home)).toBe('2 bed · 1 bath · Apartment');
    expect(cardFacts({ ...home, bedrooms: 4, bathrooms: 3, propertyType: 'house' })).toBe(
      '4 bed · 3 bath · House',
    );
    expect(cardFacts({ ...home, bathrooms: null })).toBe('2 bed · Apartment');
    expect(cardFacts({ bedrooms: 0, bathrooms: 1, propertyType: 'studio' })).toBe(
      'Studio · 1 bath',
    );
    expect(cardFacts({ bedrooms: 0, bathrooms: null, propertyType: 'apartment' })).toBe('Studio');
  });

  it('UX-SR-6, Q86: where it is, the area and never the address', () => {
    expect(cardWhere({ area: 'Ranelagh, Dublin 6', county: 'Dublin' })).toBe('Ranelagh, Dublin 6');
    expect(cardWhere({ area: 'Bray', county: 'Wicklow' })).toBe('Bray, Co. Wicklow');
  });

  it('UX-SR-6, Q86: when it’s available, with no weekday and no year', () => {
    expect(availableFrom('2026-12-01', '2026-11-17')).toBe('Available from 1 December');
    expect(availableFrom('2027-01-06', '2026-11-17')).toBe('Available from 6 January');
    expect(availableFrom('2026-11-01', '2026-11-17')).toBe('Available now');
    expect(availableFrom('2026-11-17', '2026-11-17')).toBe('Available now');
  });

  it('UX-SR-6, Q86: when it was listed, by the day in Ireland', () => {
    expect(cardListed(new Date('2026-11-17T08:00:00Z'), NOW)).toBe('Listed today');
    expect(cardListed(new Date('2026-11-16T23:30:00Z'), NOW)).toBe('Listed yesterday');
    expect(cardListed(new Date('2026-11-14T12:00:00Z'), NOW)).toBe('Listed 3 days ago');
    expect(cardListed(new Date('2026-11-11T12:00:00Z'), NOW)).toBe('Listed 6 days ago');
    expect(cardListed(new Date('2026-11-10T12:00:00Z'), NOW)).toBe('Listed 10 November');
    // A year is never said, even across one.
    expect(cardListed(new Date('2026-12-28T12:00:00Z'), new Date('2027-01-08T12:00:00Z'))).toBe(
      'Listed 28 December',
    );
  });

  it('UX-SR-6, Q86: a card is a line a question, and names nobody who lists it', () => {
    const words = cardWords(
      {
        rentCents: 185_000,
        bedrooms: 2,
        bathrooms: 1,
        propertyType: 'apartment',
        area: 'Ranelagh, Dublin 6',
        county: 'Dublin',
        availableFrom: '2026-12-01',
        liveAt: new Date('2026-11-14T12:00:00Z'),
      },
      NOW,
    );
    expect(words).toEqual({
      rent: { figure: '€1,850', per: 'a month' },
      facts: '2 bed · 1 bath · Apartment',
      where: 'Ranelagh, Dublin 6',
      available: 'Available from 1 December',
      listed: 'Listed 3 days ago',
      line: '2-bed apartment · Ranelagh, Dublin 6',
    });
  });
});

describe('UX-SR-7: a close home says what differs, in words', () => {
  it('UX-SR-7: "€2,600 a month. You asked for up to €2,400."', () => {
    expect(missWords({ point: 'maxRent', rentCents: 2_600_00, asked: 2400 })).toBe(
      '€2,600 a month. You asked for up to €2,400.',
    );
    expect(missWords({ point: 'beds', bedrooms: 1, asked: 2 })).toBe(
      '1 bedroom. You asked for 2 or more.',
    );
    expect(
      missWords({ point: 'moveIn', availableFrom: '2027-02-01', asked: '2027-01-15' }, NOW),
    ).toBe(
      'Available from Monday 1 February 2027. You asked for Friday 15 January 2027 at the latest.',
    );
    expect(missWords({ point: 'lease', minStayMonths: 24, asked: 12 })).toBe(
      '2 years or longer. You asked for up to 1 year.',
    );
    // Assistance dogs are never pets, and the line says so wherever pets do (rule 3).
    expect(missWords({ point: 'pets' })).toBe(
      'No pets (assistance dogs always welcome). You asked for pets considered.',
    );
    expect(missWords({ point: 'type', propertyType: 'house', asked: ['apartment'] })).toBe(
      'A house. You asked for an apartment.',
    );
    expect(missWords({ point: 'furnishing', furnished: 'unfurnished', asked: ['furnished'] })).toBe(
      'Unfurnished. You asked for furnished.',
    );
  });

  it('UX-SR-7: headings count homes in words', () => {
    expect(fitHeading(1)).toBe('1 home fits what you asked');
    expect(fitHeading(3)).toBe('3 homes fit what you asked');
  });
});

describe('Voice: search’s words', () => {
  it('rule 3, voice: no exclamation marks and nothing about who a home would suit', () => {
    const words = JSON.stringify(searchCopy);
    expect(words).not.toMatch(/!/);
    // "Would suit", "suits", "suitable": never. "En-suite" is a bathroom.
    expect(words).not.toMatch(/\bsuit(?:s|ed|able)?\b/i);
  });
});

describe('UX-SR-15: how far a nearest home is, in words', () => {
  it('UX-SR-15: metres under a kilometre, then kilometres', () => {
    expect(awayWords(20)).toBe('50 m away');
    expect(awayWords(620)).toBe('600 m away');
    expect(awayWords(1380)).toBe('1.4 km away');
    expect(awayWords(12_400)).toBe('12 km away');
  });
});

describe('UX-SR-16, UX-SR-17: the new filters as chips', () => {
  it('UX-SR-17: what is asked from and to is one chip: the rent', () => {
    const filters: SearchFilters = {
      beds: 2,
      baths: 2,
      minRent: 1800,
      maxRent: 2400,
      moveWhen: 'month',
      type: ['apartment', 'studio', 'house'],
      furnishing: ['part_furnished', 'unfurnished'],
      garden: true,
      dishwasher: true,
      access: true,
      ber: 'B',
      listed: 3,
    };
    expect(chipsOf(filters, filterKeys, NOW).map((chip) => chip.label)).toEqual([
      '€1,800 to €2,400 a month',
      '2+ bedrooms',
      '2+ bathrooms',
      'Apartment, studio or house',
      'Part furnished or unfurnished',
      'Move in within a month',
      'Listed in the last 3 days',
      'Private garden',
      'Dishwasher',
      'Ground floor or a lift',
      'BER B or better',
    ]);
    expect(searchWords({ where: ['bray'], minRent: 1500 }, NOW, 'Bray, Co. Wicklow')).toBe(
      'Bray, Co. Wicklow · From €1,500 a month',
    );
  });

  it('UX-SR-16: the rent in words', () => {
    expect(rentWords({ maxRent: 2400 })).toBe('Up to €2,400 a month');
    expect(rentWords({ minRent: 1800 })).toBe('From €1,800 a month');
    expect(rentWords({ minRent: 1800, maxRent: 2400 })).toBe('€1,800 to €2,400 a month');
    expect(chipLabel('moveWhen', { moveWhen: 'now' })).toBe('Move in now');
    expect(chipLabel('ber', { ber: 'A' })).toBe('BER A');
    expect(chipLabel('listed', { listed: 1 })).toBe('Listed today');
  });
});

describe('UX-SR-23: a home that doesn’t say, in words', () => {
  it('UX-SR-23: what it doesn’t say, then what was asked', () => {
    expect(missWords({ point: 'outdoor', said: false })).toBe(
      'Doesn’t say whether it has outdoor space. You asked for it.',
    );
    expect(missWords({ point: 'outdoor', said: true })).toBe('No outdoor space. You asked for it.');
    expect(missWords({ point: 'dishwasher', said: false })).toBe(
      'Doesn’t say whether it has a dishwasher. You asked for one.',
    );
    expect(missWords({ point: 'garden', said: true })).toBe(
      'No garden of its own. You asked for one.',
    );
    expect(missWords({ point: 'access', said: false })).toBe(
      'Doesn’t say whether it’s on the ground floor or has a lift. You asked for one of them.',
    );
    expect(missWords({ point: 'access', said: true })).toBe(
      'Upstairs, with no lift. You asked for the ground floor or a lift.',
    );
    expect(missWords({ point: 'baths', bathrooms: null, asked: 2 })).toBe(
      'Doesn’t say how many bathrooms. You asked for 2 or more.',
    );
  });

  it('UX-SR-16: the other new points', () => {
    expect(missWords({ point: 'minRent', rentCents: 900_00, asked: 1200 })).toBe(
      '€900 a month. You asked for at least €1,200.',
    );
    expect(missWords({ point: 'baths', bathrooms: 1, asked: 2 })).toBe(
      '1 bathroom. You asked for 2 or more.',
    );
    expect(missWords({ point: 'moveWhen', availableFrom: '2027-02-01', asked: 'month' }, NOW)).toBe(
      'Available from Monday 1 February 2027. You asked for within a month.',
    );
    expect(
      missWords({
        point: 'furnishing',
        furnished: 'furnished',
        asked: ['part_furnished', 'unfurnished'],
      }),
    ).toBe('Furnished. You asked for part furnished or unfurnished.');
    expect(
      missWords({ point: 'type', propertyType: 'house', asked: ['apartment', 'studio'] }),
    ).toBe('A house. You asked for an apartment or a studio.');
    // A lister's "Other" is said plainly: it is no kind a search asks for.
    expect(missWords({ point: 'type', propertyType: 'other', asked: ['house'] })).toBe(
      'Another kind of home. You asked for a house.',
    );
    expect(missWords({ point: 'ber', berRating: 'D2', asked: 'B' })).toBe(
      'BER D2. You asked for B or better.',
    );
    expect(missWords({ point: 'ber', berRating: 'exempt', asked: 'A' })).toBe(
      'Exempt from a BER. You asked for A.',
    );
  });
});

describe('UX-SR-19, Q75: the count on the button, and nothing more when none fits', () => {
  it('UX-SR-19: "Show 10 homes"', () => {
    expect(searchCopy.sheet.show).toBe('Show homes');
    expect(searchCopy.sheet.showCount(1)).toBe('Show 1 home');
    expect(searchCopy.sheet.showCount(10)).toBe('Show 10 homes');
    expect(searchCopy.sheet.showCount(1459)).toBe('Show 1,459 homes');
  });

  it('Q75: when no home fits the button says "Show closest homes", with no line above it', () => {
    expect(searchCopy.sheet.showClosest).toBe('Show closest homes');
    // The offer of a filter to drop is gone, and its words with it (UX-SR-20).
    expect(Object.keys(searchCopy.sheet).sort()).toEqual([
      'clear',
      'show',
      'showClosest',
      'showCount',
    ]);
    expect(JSON.stringify(searchCopy)).not.toMatch(/No home has all of this|Without /);
  });

  it('Q75: one word to take filters off, on the whole sheet and on a chip’s own', () => {
    expect(searchCopy.sheet.clear).toBe('Clear');
    expect(JSON.stringify(searchCopy.sheet)).not.toMatch(/Clear all|Remove/);
  });
});

describe('UX-SR-2 (Q69): the heading over the homes says how many there are', () => {
  it('counts them, in words that fit one home or many', () => {
    expect(homesHeading(1)).toBe('1 home');
    expect(homesHeading(9)).toBe('9 homes');
    expect(homesHeading(1000)).toBe('1,000 homes');
  });

  it('says "Over 1,000 homes" past a thousand', () => {
    expect(homesHeading(1001)).toBe('Over 1,000 homes');
    expect(homesHeading(48_213)).toBe('Over 1,000 homes');
  });

  it('keeps "fit what you asked" for a search that asks something of a home', () => {
    expect(fitHeading(3)).toBe('3 homes fit what you asked');
    expect(fitHeading(1)).toBe('1 home fits what you asked');
  });
});

describe('Q68: under a suggestion, where it is and nothing more', () => {
  it('Q68: a town, a village or a city says its county, and not what kind of place it is', () => {
    expect(placeDescription({ kind: 'town', county: 'Cork' })).toBe('Co. Cork');
    expect(placeDescription({ kind: 'city', county: 'Galway' })).toBe('Co. Galway');
    expect(
      placeDescription({
        kind: 'village',
        county: 'Kildare',
        context: 'Village in County Kildare',
      }),
    ).toBe('Co. Kildare');
  });

  it('Q68: an area, a street and a townland say where they are, as the index holds it', () => {
    expect(placeDescription({ kind: 'area', county: 'Dublin', context: 'Dublin 9' })).toBe(
      'Dublin 9',
    );
    expect(placeDescription({ kind: 'area', county: 'Cork', context: 'Area in Cork' })).toBe(
      'Cork',
    );
    expect(
      placeDescription({ kind: 'street', county: 'Dublin', context: 'Kinsealy, Dublin 17' }),
    ).toBe('Kinsealy, Dublin 17');
    expect(
      placeDescription({
        kind: 'townland',
        county: 'Dublin',
        context: 'Townland near Malahide, County Dublin',
      }),
    ).toBe('Malahide, Co. Dublin');
  });

  it('Q68: a Dublin district has no second line, and a county says that it is one', () => {
    expect(placeDescription({ kind: 'district', county: 'Dublin' })).toBe('');
    expect(placeDescription({ kind: 'county', county: 'Cork' })).toBe('County');
  });

  it('Q68, Q85: the list’s groups before typing are named as people expect', () => {
    expect(searchCopy.where.groups.recent).toBe('Recent searches');
    // Q85: the renter's own county, then Dublin and the other cities.
    expect(searchCopy.where.groups.near).toBe('Near you');
    expect(searchCopy.where.groups.popular).toBe('Popular');
  });
});

describe('UX-SR-29: where a search looks, and how far round it', () => {
  it('UX-SR-29: "+ 500 m", "+ 2 km": how far past a place', () => {
    expect(plusWords(0.5)).toBe('+ 500 m');
    expect(plusWords(1)).toBe('+ 1 km');
    expect(plusWords(10)).toBe('+ 10 km');
    expect(withinWords(10)).toBe('Within 10 km');
  });

  it('UX-SR-29: the places and their distance on one chip', () => {
    expect(searchedWhere('Rathgar and Donnybrook', undefined, false)).toBe(
      'Rathgar and Donnybrook',
    );
    expect(searchedWhere('Rathgar and Donnybrook', 2, false)).toBe('Rathgar and Donnybrook + 2 km');
    expect(searchedWhere('Ranelagh, Dublin 6', 0.5, false)).toBe('Ranelagh, Dublin 6 + 500 m');
    // Round a road or landmark it is how far "near" reaches.
    expect(searchedWhere('Near Highfield Road, Rathgar', 2, true)).toBe(
      'Near Highfield Road, Rathgar, within 2 km',
    );
    expect(searchedWhere('Near Highfield Road, Rathgar', undefined, true)).toBe(
      'Near Highfield Road, Rathgar',
    );
  });

  it('Q75: the search box’s words for the places in it', () => {
    expect(searchCopy.places.remove('Ranelagh, Dublin 6')).toBe('Remove Ranelagh, Dublin 6');
    expect(searchCopy.bar.remove('Ranelagh, Dublin 6')).toBe('Remove Ranelagh, Dublin 6');
    expect(searchCopy.bar.chosen).toBe('Where');
    // The chip that stands for the places the box has no room for.
    expect(searchCopy.bar.morePlaces(1)).toBe('1 more place');
    expect(searchCopy.bar.morePlaces(3)).toBe('3 more places');
    // What the box says once a place is in it: short, to fit beside the chips on a phone.
    expect(searchCopy.places.add).toBe('Add');
    expect(searchCopy.places.distance).toBe('Distance');
    expect(searchCopy.places.only).toBe('This area only');
    expect(searchCopy.labels.within).toBe('Distance');
  });
});

describe('Q75: the price from and to, and a number of rooms as a least, in words', () => {
  it('Q75: a number of rooms is "or more"', () => {
    expect(bedWords({ beds: 1 })).toBe('1+ bedrooms');
    expect(bedWords({ beds: 2 })).toBe('2+ bedrooms');
    expect(bedWords({ beds: 5 })).toBe('5+ bedrooms');
    expect(bathWords({ baths: 2 })).toBe('2+ bathrooms');
    expect(chipLabel('beds', { beds: 3 })).toBe('3+ bedrooms');
    expect(chipLabel('baths', { baths: 1 })).toBe('1+ bathrooms');
  });

  it('UX-SR-30: one chip for the rent, where its first value in use stands; one each for rooms', () => {
    expect(chipLabel('maxRent', { minRent: 1800, maxRent: 2400 })).toBe('€1,800 to €2,400 a month');
    expect(chipsOf({ maxRent: 2400, beds: 3, baths: 2 }, filterKeys, NOW)).toEqual([
      { key: 'maxRent', label: 'Up to €2,400 a month' },
      { key: 'beds', label: '3+ bedrooms' },
      { key: 'baths', label: '2+ bathrooms' },
    ]);
    expect(chipsOf({ minRent: 1800, maxRent: 2400, beds: 2 }, filterKeys, NOW)).toEqual([
      { key: 'minRent', label: '€1,800 to €2,400 a month' },
      { key: 'beds', label: '2+ bedrooms' },
    ]);
  });

  it('Q75: a close home says how many it has, then the least that was asked', () => {
    expect(missWords({ point: 'beds', bedrooms: 0, asked: 1 })).toBe(
      'A studio. You asked for 1 or more.',
    );
    expect(missWords({ point: 'beds', bedrooms: 4, asked: 5 })).toBe(
      '4 bedrooms. You asked for 5 or more.',
    );
    expect(missWords({ point: 'baths', bathrooms: 1, asked: 3 })).toBe(
      '1 bathroom. You asked for 3 or more.',
    );
    expect(missWords({ point: 'baths', bathrooms: null, asked: 2 })).toBe(
      'Doesn’t say how many bathrooms. You asked for 2 or more.',
    );
  });

  it('Q75: "Min" and "Max", "Price" and "Rooms": the words every other search uses', () => {
    expect(searchCopy.min).toBe('Min');
    expect(searchCopy.max).toBe('Max');
    expect(searchCopy.labels.minRent).toBe('Min');
    expect(searchCopy.labels.maxRent).toBe('Max');
    expect(searchCopy.noMin).toBe('No min');
    expect(searchCopy.noMax).toBe('No max');
    expect(searchCopy.groups.rent).toBe('Price');
    expect(searchCopy.pinned.rent).toBe('Price');
    expect(searchCopy.groups.rooms).toBe('Rooms');
    expect(searchCopy.any).toBe('Any');
    expect(JSON.stringify(searchCopy)).not.toMatch(/At least|At most|Bedrooms and bathrooms/);
  });

  it('Q85: a price is settled as it is typed, so no message about one exists', () => {
    expect(JSON.stringify(searchCopy)).not.toMatch(/Enter a price|can’t be more than/);
  });

  it('Q85: no message speaks of Gaff as someone else, names a made-up place or says Gaff is new', () => {
    const said = JSON.stringify([
      searchCopy.unclear,
      searchCopy.unclearTry,
      searchCopy.empty,
      searchCopy.noHomes,
      searchCopy.bar.notFound('Kinsael'),
      searchCopy.where.notFound('Kinsael'),
    ]);
    expect(said).not.toMatch(/Gaff|Ranelagh|Highfield|new|yet|every week/i);
    // One wording for a place nobody found, wherever a place is typed.
    expect(searchCopy.bar.notFound('Kinsael')).toBe('No places match ‘Kinsael’.');
    expect(searchCopy.where.notFound('Kinsael')).toBe(searchCopy.bar.notFound('Kinsael'));
  });

  it('Q75: the order of the results says "price"', () => {
    for (const order of orders) expect(searchCopy.orders[order]).toBeTruthy();
    expect(searchCopy.orders.rent).toBe('Lowest price first');
    expect(searchCopy.orders.rent_desc).toBe('Highest price first');
  });

  it('Q75: a stepper’s two buttons say what they change', () => {
    expect(searchCopy.fewer('Bedrooms')).toBe('Fewer: Bedrooms');
    expect(searchCopy.more('Bedrooms')).toBe('More: Bedrooms');
  });
});

describe('UX-SR-31: when a search asks to move in, in words', () => {
  it('UX-SR-31: from a day, by a day, or between two, short enough for a chip', () => {
    expect(moveWords({ moveFrom: '2027-01-15' }, NOW)).toBe('Move in from 15 January 2027');
    expect(moveWords({ moveTo: '2027-01-30' }, NOW)).toBe('Move in by 30 January 2027');
    expect(moveWords({ moveFrom: '2027-01-15', moveTo: '2027-01-30' }, NOW)).toBe(
      'Move in 15 to 30 January 2027',
    );
    expect(moveWords({ moveFrom: '2027-01-15', moveTo: '2027-02-02' }, NOW)).toBe(
      'Move in 15 January to 2 February 2027',
    );
    expect(moveWords({ moveWhen: 'now' }, NOW)).toBe('Move in now');
    expect(moveWords({ moveWhen: 'month' }, NOW)).toBe('Move in within a month');
  });

  it('UX-SR-31: the year is said only when it isn’t this one', () => {
    expect(moveWords({ moveFrom: '2026-12-01', moveTo: '2026-12-15' }, NOW)).toBe(
      'Move in 1 to 15 December',
    );
    expect(moveWords({ moveTo: '2026-12-15' }, NOW)).toBe('Move in by 15 December');
    // Across the new year, each day's year is said where it isn't this one.
    expect(moveWords({ moveFrom: '2026-12-20', moveTo: '2027-01-10' }, NOW)).toBe(
      'Move in 20 December to 10 January 2027',
    );
  });

  it('UX-SR-31: one chip for when to move in, whichever of its values is set', () => {
    expect(chipsOf({ moveFrom: '2027-01-15', moveTo: '2027-01-30' }, filterKeys, NOW)).toEqual([
      { key: 'moveFrom', label: 'Move in 15 to 30 January 2027' },
    ]);
    expect(chipsOf({ moveTo: '2027-01-30' }, filterKeys, NOW)).toEqual([
      { key: 'moveTo', label: 'Move in by 30 January 2027' },
    ]);
    expect(chipsOf({ moveWhen: 'now' }, filterKeys, NOW)).toEqual([
      { key: 'moveWhen', label: 'Move in now' },
    ]);
  });

  it('UX-SR-31: a home free too soon says so, and what was asked', () => {
    expect(
      missWords({ point: 'moveFrom', availableFrom: '2026-11-01', asked: '2027-01-15' }, NOW),
    ).toBe('Available now. You asked to move in from Friday 15 January 2027.');
    expect(
      missWords({ point: 'moveFrom', availableFrom: '2026-12-01', asked: '2027-01-15' }, NOW),
    ).toBe('Available from Tuesday 1 December. You asked to move in from Friday 15 January 2027.');
    expect(missWords({ point: 'moveInBy', moveInBy: '2026-12-05', asked: '2026-12-12' }, NOW)).toBe(
      'Move in by Saturday 5 December. You asked for Saturday 12 December.',
    );
  });

  it('UX-SR-31, Q75: the two dates’ own words, and nothing to choose before them', () => {
    expect(searchCopy.labels.moveFrom).toBe('Earliest');
    expect(searchCopy.labels.moveTo).toBe('Latest');
    expect(searchCopy.groups.move).toBe('Move in');
    expect(searchCopy.dateOrder).toBe('The earliest day can’t be after the latest.');
    expect(JSON.stringify(searchCopy)).not.toMatch(/Choose dates|Choose a date/);
  });
});

describe('UX-SR-32, Q75: lease length, furnishing, features and "Listed", in words', () => {
  it('UX-SR-32: every filter has a name, and every choice has its words', () => {
    for (const key of filterKeys) expect(searchCopy.labels[key]).toBeTruthy();
    for (const months of leases) expect(searchCopy.leases[months]).toBeTruthy();
    for (const each of furnishings) expect(searchCopy.furnishings[each]).toBeTruthy();
    for (const days of LISTED_DAYS) expect(searchCopy.listedOptions[days]).toBeTruthy();
    for (const type of searchTypes) expect(searchCopy.types[type]).toBeTruthy();
    expect(searchCopy.labels.minLease).toBe('Lease length');
    expect(searchCopy.labels.maxLease).toBe('Lease length');
    expect(searchCopy.labels.pets).toBe('Pets considered');
    // Nothing asks who the renter is: no "people", and no "Do you have a pet?".
    expect(JSON.stringify(searchCopy)).not.toMatch(
      /Do you have a pet|"People"|"How long"|Exactly this many|How long you plan to stay/,
    );
  });

  it('Q75: Apartment, Studio, House: a duplex is no longer a kind to choose', () => {
    expect(Object.values(searchCopy.types)).toEqual(['Apartment', 'Studio', 'House']);
    expect(chipLabel('type', { type: ['apartment', 'studio', 'house'] })).toBe(
      'Apartment, studio or house',
    );
    expect(chipLabel('type', { type: ['studio'] })).toBe('Studio');
  });

  it('Q75: a lease’s length, as a stepper and a chip say it', () => {
    // Q84: the lengths Daft asks in.
    expect(searchCopy.leases).toEqual({
      3: '3 months',
      6: '6 months',
      9: '9 months',
      12: '1 year',
      24: '2 years',
      36: '3 years',
    });
    expect(leaseWords({ maxLease: 6 })).toBe('Lease up to 6 months');
    expect(leaseWords({ maxLease: 12 })).toBe('Lease up to 1 year');
    expect(leaseWords({ minLease: 12 })).toBe('Lease from 1 year');
    expect(leaseWords({ minLease: 36 })).toBe('Lease from 3 years');
    expect(leaseWords({ minLease: 6, maxLease: 24 })).toBe('Lease 6 months to 2 years');
    // The same from and to: that length.
    expect(leaseWords({ minLease: 12, maxLease: 12 })).toBe('Lease 1 year');
    expect(chipLabel('minLease', { minLease: 12 })).toBe('Lease from 1 year');
    expect(chipLabel('maxLease', { minLease: 6, maxLease: 12 })).toBe('Lease 6 months to 1 year');
  });

  it('Q75: one chip for the lease, where its first value in use stands', () => {
    expect(chipsOf({ minLease: 6, maxLease: 24 }, filterKeys, NOW)).toEqual([
      { key: 'minLease', label: 'Lease 6 months to 2 years' },
    ]);
    expect(chipsOf({ maxLease: 12 }, filterKeys, NOW)).toEqual([
      { key: 'maxLease', label: 'Lease up to 1 year' },
    ]);
    expect(chipsOf({ minLease: 24, ber: 'A' }, filterKeys, NOW)).toEqual([
      { key: 'minLease', label: 'Lease from 2 years' },
      { key: 'ber', label: 'BER A' },
    ]);
  });

  it('Q75: the features asked for, on their one chip: its own name, or how many', () => {
    expect(searchCopy.groups.musts).toBe('Features');
    expect(featureWords({ parking: true })).toBe('Parking');
    expect(featureWords({ pets: true })).toBe('Pets considered');
    expect(featureWords({ parking: true, pets: true })).toBe('2 features');
    expect(featureWords({ washer: true, dryer: true, dishwasher: true, beds: 2 })).toBe(
      '3 features',
    );
    const every = Object.fromEntries(musts.map((must) => [must, true])) as SearchFilters;
    expect(featureWords(every)).toBe(`${musts.length} features`);
    // Six are shown before the rest.
    expect(searchCopy.showMore).toBe('Show more');
    expect(searchCopy.showLess).toBe('Show less');
    expect(searchCopy.moreFeatures).toBe('More features');
    expect(JSON.stringify(searchCopy)).not.toMatch(/Must have/);
  });

  it('UX-SR-32: the chips', () => {
    expect(chipLabel('furnishing', { furnishing: ['furnished'] })).toBe('Furnished');
    expect(chipLabel('furnishing', { furnishing: ['part_furnished'] })).toBe('Part furnished');
    expect(chipLabel('furnishing', { furnishing: ['furnished', 'part_furnished'] })).toBe(
      'Furnished or part furnished',
    );
    expect(chipLabel('listed', { listed: 14 })).toBe('Listed in the last 14 days');
    expect(chipLabel('listed', { listed: 30 })).toBe('Listed in the last 30 days');
  });

  it('Q75: the energy rating has its name and its choices, and no line of help', () => {
    expect(searchCopy.labels.ber).toBe('Energy rating');
    expect(Object.keys(searchCopy)).not.toContain('berHint');
    expect(JSON.stringify(searchCopy)).not.toMatch(/cheapest to heat/);
  });

  it('Q75: a close home says the lease it gives, then what was asked, either way', () => {
    expect(missWords({ point: 'lease', minStayMonths: 12, asked: 6 })).toBe(
      'A year or longer. You asked for up to 6 months.',
    );
    expect(missWords({ point: 'lease', minStayMonths: 36, asked: 24 })).toBe(
      '3 years or longer. You asked for up to 2 years.',
    );
    expect(missWords({ point: 'lease', minStayMonths: 6, asked: 12, least: true })).toBe(
      '6 months or longer. You asked for at least 1 year.',
    );
    // UX-SR-23: a home that doesn't say is close, and says so.
    expect(missWords({ point: 'lease', minStayMonths: null, asked: 24, least: true })).toBe(
      'Doesn’t say its shortest lease. You asked for at least 2 years.',
    );
  });

  it('UX-SR-32: a close home says its furnishing, then what was asked', () => {
    expect(
      missWords({ point: 'furnishing', furnished: 'part_furnished', asked: ['unfurnished'] }),
    ).toBe('Part furnished. You asked for unfurnished.');
    expect(missWords({ point: 'furnishing', furnished: null, asked: ['furnished'] })).toBe(
      'Furnishing not given. You asked for furnished.',
    );
  });
});

describe('Q84: keywords, in words', () => {
  it('Q84: one keyword is its own chip, in quotes; several are counted', () => {
    expect(keywordWords({ keywords: ['garage'] })).toBe('‘garage’');
    expect(keywordWords({ keywords: ['garage', 'short term'] })).toBe('2 keywords');
    expect(chipLabel('keywords', { keywords: ['garage'] })).toBe('‘garage’');
    expect(
      chipsOf({ beds: 2, keywords: ['garage'] }, filterKeys).map((chip) => chip.label),
    ).toEqual(['2+ bedrooms', '‘garage’']);
  });

  it('Q84: a close home says which keywords it doesn’t mention', () => {
    expect(missWords({ point: 'keywords', missing: ['garage'] })).toBe(
      'Doesn’t mention ‘garage’. You asked for it.',
    );
    expect(missWords({ point: 'keywords', missing: ['garage', 'short term', 'sauna'] })).toBe(
      'Doesn’t mention ‘garage’, ‘short term’ or ‘sauna’. You asked for them.',
    );
  });

  it('Q84: the bar opens on Price and Bedrooms; moving in is a chip once it is asked', () => {
    expect(searchCopy.pinned).toEqual({ rent: 'Price', beds: 'Bedrooms' });
  });
});
