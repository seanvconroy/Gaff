import { describe, expect, it } from 'vitest';
import {
  filterKeys,
  furnishings,
  LISTED_DAYS,
  type SearchFilters,
  stays,
} from '@/domain/search/filters';
import { searchWords } from './saved';
import {
  awayWords,
  bathWords,
  bedWords,
  cardLine,
  chipLabel,
  chipsOf,
  dropWords,
  fitHeading,
  freeFrom,
  homesHeading,
  missWords,
  moveWords,
  placeDescription,
  plusWords,
  rentWords,
  roomWords,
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
      stay: 12,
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
      'Move in by 1 January 2027',
      'Apartment',
      'Furnished',
      'Pets considered',
      'Parking',
      'Staying a year',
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

  it('UX-SR-6: and the date it’s free', () => {
    expect(freeFrom('2026-12-01', '2026-11-17', NOW)).toBe('Free from Tuesday 1 December');
    expect(freeFrom('2026-11-01', '2026-11-17', NOW)).toBe('Free now');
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
    ).toBe('Free from Monday 1 February 2027. You asked for Friday 15 January 2027 at the latest.');
    expect(missWords({ point: 'stay', minStayMonths: 24, asked: 12 })).toBe(
      '2 years or longer. You asked for a year.',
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
  it('UX-SR-17: what is asked from and to is one chip: the rent, the bedrooms', () => {
    const filters: SearchFilters = {
      beds: 2,
      maxBeds: 2,
      baths: 2,
      minRent: 1800,
      maxRent: 2400,
      moveWhen: 'month',
      type: ['apartment', 'house', 'duplex'],
      furnishing: ['part_furnished', 'unfurnished'],
      garden: true,
      dishwasher: true,
      access: true,
      ber: 'B',
      listed: 3,
    };
    expect(chipsOf(filters, filterKeys, NOW).map((chip) => chip.label)).toEqual([
      '€1,800 to €2,400 a month',
      '2 bedrooms',
      '2+ bathrooms',
      'Move in within a month',
      'Apartment, house or duplex',
      'Part furnished or unfurnished',
      'Private garden',
      'Dishwasher',
      'Ground floor or a lift',
      'BER B or better',
      'Listed in the last 3 days',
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
    expect(missWords({ point: 'beds', bedrooms: 3, asked: 2, most: true })).toBe(
      '3 bedrooms. You asked for 2 at most.',
    );
    expect(missWords({ point: 'baths', bathrooms: 1, asked: 2 })).toBe(
      '1 bathroom. You asked for 2 or more.',
    );
    expect(missWords({ point: 'moveWhen', availableFrom: '2027-02-01', asked: 'month' }, NOW)).toBe(
      'Free from Monday 1 February 2027. You asked for within a month.',
    );
    expect(
      missWords({
        point: 'furnishing',
        furnished: 'furnished',
        asked: ['part_furnished', 'unfurnished'],
      }),
    ).toBe('Furnished. You asked for part furnished or unfurnished.');
    expect(
      missWords({ point: 'type', propertyType: 'house', asked: ['apartment', 'duplex'] }),
    ).toBe('A house. You asked for an apartment or a duplex.');
    expect(missWords({ point: 'ber', berRating: 'D2', asked: 'B' })).toBe(
      'BER D2. You asked for B or better.',
    );
    expect(missWords({ point: 'ber', berRating: 'exempt', asked: 'A' })).toBe(
      'Exempt from a BER. You asked for A.',
    );
  });
});

describe('UX-SR-19, UX-SR-20: the count on the button, and what to drop', () => {
  it('UX-SR-19: "Show 10 homes"', () => {
    expect(searchCopy.sheet.showCount(1)).toBe('Show 1 home');
    expect(searchCopy.sheet.showCount(10)).toBe('Show 10 homes');
    expect(searchCopy.sheet.showCount(1459)).toBe('Show 1,459 homes');
  });

  it('UX-SR-20: "Without ‘Dryer’: 3 homes"', () => {
    expect(dropWords({ key: 'dryer', homes: 3 })).toBe('Without ‘Dryer’: 3 homes');
    expect(dropWords({ key: 'maxRent', homes: 1 })).toBe('Without the most rent: 1 home');
    expect(dropWords({ key: 'beds', homes: 12 })).toBe('Without bedrooms: 12 homes');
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

  it('Q68: the list’s two groups before typing are named as people expect', () => {
    expect(searchCopy.where.groups.recent).toBe('Recent searches');
    expect(searchCopy.where.groups.popular).toBe('Suggested');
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

  it('UX-SR-29: the sheet’s words for places', () => {
    expect(searchCopy.places.remove('Ranelagh, Dublin 6')).toBe('Remove Ranelagh, Dublin 6');
    expect(searchCopy.places.only).toBe('This area only');
    expect(searchCopy.labels.within).toBe('Distance');
  });
});

describe('UX-SR-30: a number of rooms asked from and to, in words', () => {
  it('UX-SR-30: or more, at most, a range, and exactly', () => {
    expect(bedWords({ beds: 2 })).toBe('2+ bedrooms');
    expect(bedWords({ maxBeds: 3 })).toBe('Up to 3 bedrooms');
    expect(bedWords({ maxBeds: 1 })).toBe('Up to 1 bedroom');
    expect(bedWords({ beds: 2, maxBeds: 3 })).toBe('2 to 3 bedrooms');
    expect(bedWords({ beds: 2, maxBeds: 2 })).toBe('2 bedrooms');
    expect(bedWords({ beds: 1, maxBeds: 1 })).toBe('1 bedroom');
    expect(bathWords({ baths: 2 })).toBe('2+ bathrooms');
    expect(bathWords({ maxBaths: 2 })).toBe('Up to 2 bathrooms');
    expect(bathWords({ baths: 1, maxBaths: 2 })).toBe('1 to 2 bathrooms');
    expect(bathWords({ baths: 1, maxBaths: 1 })).toBe('1 bathroom');
    expect(roomWords(1, undefined, 'room', 'rooms')).toBe('1+ rooms');
  });

  it('UX-SR-30: a chip says it whichever of the two was asked', () => {
    expect(chipLabel('maxBeds', { maxBeds: 3 })).toBe('Up to 3 bedrooms');
    expect(chipLabel('beds', { beds: 2, maxBeds: 3 })).toBe('2 to 3 bedrooms');
    expect(chipLabel('maxBaths', { baths: 1, maxBaths: 2 })).toBe('1 to 2 bathrooms');
    expect(chipLabel('maxRent', { minRent: 1800, maxRent: 2400 })).toBe('€1,800 to €2,400 a month');
  });

  it('UX-SR-30: one chip for each pair, where its first value in use stands', () => {
    const most = chipsOf({ maxRent: 2400, maxBeds: 3, maxBaths: 2 }, filterKeys, NOW);
    expect(most).toEqual([
      { key: 'maxRent', label: 'Up to €2,400 a month' },
      { key: 'maxBeds', label: 'Up to 3 bedrooms' },
      { key: 'maxBaths', label: 'Up to 2 bathrooms' },
    ]);
    const both = chipsOf(
      { minRent: 1800, maxRent: 2400, beds: 2, maxBeds: 3, baths: 1, maxBaths: 2 },
      filterKeys,
      NOW,
    );
    expect(both).toEqual([
      { key: 'minRent', label: '€1,800 to €2,400 a month' },
      { key: 'beds', label: '2 to 3 bedrooms' },
      { key: 'baths', label: '1 to 2 bathrooms' },
    ]);
  });

  it('UX-SR-30: a close home says which side of the number it is on', () => {
    expect(missWords({ point: 'beds', bedrooms: 0, asked: 1 })).toBe(
      'A studio. You asked for 1 or more.',
    );
    expect(missWords({ point: 'beds', bedrooms: 6, asked: 5, most: true })).toBe(
      '6 bedrooms. You asked for 5 at most.',
    );
    expect(missWords({ point: 'baths', bathrooms: 3, asked: 2, most: true })).toBe(
      '3 bathrooms. You asked for 2 at most.',
    );
    expect(missWords({ point: 'baths', bathrooms: null, asked: 2, most: true })).toBe(
      'Doesn’t say how many bathrooms. You asked for 2 at most.',
    );
  });

  it('UX-SR-30: the two lists’ own words', () => {
    expect(searchCopy.least).toBe('At least');
    expect(searchCopy.most).toBe('At most');
    expect(searchCopy.noLeast).toBe('No min');
    expect(searchCopy.noMost).toBe('No max');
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
    ).toBe('Free now. You asked to move in from Friday 15 January 2027.');
    expect(
      missWords({ point: 'moveFrom', availableFrom: '2026-12-01', asked: '2027-01-15' }, NOW),
    ).toBe('Free from Tuesday 1 December. You asked to move in from Friday 15 January 2027.');
    expect(missWords({ point: 'moveInBy', moveInBy: '2026-12-05', asked: '2026-12-12' }, NOW)).toBe(
      'Move in by Saturday 5 December. You asked for Saturday 12 December.',
    );
  });

  it('UX-SR-31: the two dates’ own words', () => {
    expect(searchCopy.labels.moveFrom).toBe('Earliest');
    expect(searchCopy.labels.moveTo).toBe('Latest');
    expect(searchCopy.moveOptions.map((option) => option.label)).toEqual([
      'Now',
      'Within a month',
      'Choose dates',
    ]);
  });
});

describe('UX-SR-32: lease length, furnishing, pets considered and "Listed", in words', () => {
  it('UX-SR-32: every filter has a name, and every choice has its words', () => {
    for (const key of filterKeys) expect(searchCopy.labels[key]).toBeTruthy();
    for (const months of stays) expect(searchCopy.stays[months]).toBeTruthy();
    for (const each of furnishings) expect(searchCopy.furnishings[each]).toBeTruthy();
    for (const days of LISTED_DAYS) expect(searchCopy.listedOptions[days]).toBeTruthy();
    expect(searchCopy.labels.stay).toBe('Lease length');
    expect(searchCopy.stayQuestion).toBe('How long you plan to stay');
    expect(searchCopy.labels.pets).toBe('Pets considered');
    // Nothing asks who the renter is: no "people", and no "Do you have a pet?".
    expect(JSON.stringify(searchCopy)).not.toMatch(
      /Do you have a pet|"People"|"How long"|Exactly this many/,
    );
  });

  it('UX-SR-32: the chips', () => {
    expect(chipLabel('stay', { stay: 6 })).toBe('Staying 6 months');
    expect(chipLabel('stay', { stay: 12 })).toBe('Staying a year');
    expect(chipLabel('stay', { stay: 24 })).toBe('Staying 2 years');
    expect(chipLabel('furnishing', { furnishing: ['furnished'] })).toBe('Furnished');
    expect(chipLabel('furnishing', { furnishing: ['part_furnished'] })).toBe('Part furnished');
    expect(chipLabel('furnishing', { furnishing: ['furnished', 'part_furnished'] })).toBe(
      'Furnished or part furnished',
    );
    expect(chipLabel('listed', { listed: 14 })).toBe('Listed in the last 14 days');
    expect(chipLabel('listed', { listed: 30 })).toBe('Listed in the last 30 days');
  });

  it('UX-SR-32: a close home says what it offers, then what was asked', () => {
    expect(missWords({ point: 'stay', minStayMonths: 12, asked: 6 })).toBe(
      'A year or longer. You asked for 6 months.',
    );
    expect(missWords({ point: 'stay', minStayMonths: 36, asked: 24 })).toBe(
      '3 years or longer. You asked for 2 years.',
    );
    expect(
      missWords({ point: 'furnishing', furnished: 'part_furnished', asked: ['unfurnished'] }),
    ).toBe('Part furnished. You asked for unfurnished.');
    expect(missWords({ point: 'furnishing', furnished: null, asked: ['furnished'] })).toBe(
      'Furnishing not given. You asked for furnished.',
    );
  });

  it('UX-SR-20: what dropping each would give', () => {
    expect(dropWords({ key: 'moveFrom', homes: 2 })).toBe('Without the move-in dates: 2 homes');
    expect(dropWords({ key: 'moveTo', homes: 1 })).toBe('Without the move-in dates: 1 home');
    expect(dropWords({ key: 'moveWhen', homes: 1 })).toBe('Without the move-in date: 1 home');
    expect(dropWords({ key: 'stay', homes: 4 })).toBe('Without the lease length: 4 homes');
    expect(dropWords({ key: 'furnishing', homes: 4 })).toBe('Without furnishing: 4 homes');
    expect(dropWords({ key: 'maxBeds', homes: 4 })).toBe('Without bedrooms: 4 homes');
    expect(dropWords({ key: 'baths', homes: 4 })).toBe('Without bathrooms: 4 homes');
    expect(dropWords({ key: 'pets', homes: 3 })).toBe('Without ‘Pets considered’: 3 homes');
  });
});
