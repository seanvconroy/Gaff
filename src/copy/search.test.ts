import { describe, expect, it } from 'vitest';
import { filterKeys, type SearchFilters } from '@/domain/search/filters';
import { searchWords } from './saved';
import {
  awayWords,
  cardLine,
  chipLabel,
  chipsOf,
  dropWords,
  fitHeading,
  freeFrom,
  homesHeading,
  missWords,
  placeDescription,
  rentWords,
  searchCopy,
} from './search';

const NOW = new Date('2026-11-17T12:00:00Z');

describe('UX-SR-3: the chips say what Gaff understood', () => {
  it('UX-SR-3: as the PRD writes them', () => {
    const filters: SearchFilters = {
      where: 'ranelagh',
      beds: 2,
      maxRent: 2400,
      moveIn: '2027-01-01',
      stay: 'year',
      people: 2,
      pets: false,
      type: ['apartment'],
      furnished: true,
      parking: true,
    };
    // The place's name comes from Gaff's place index, looked up on the server.
    const shown = filterKeys.filter((key) => filters[key] !== undefined);
    expect(shown.map((key) => chipLabel(key, filters, NOW, 'Ranelagh, Dublin 6'))).toEqual([
      'Ranelagh, Dublin 6',
      '2+ bedrooms',
      'Up to €2,400 a month',
      'From Friday 1 January 2027',
      'A year',
      '2 people',
      'No pets',
      'Apartment',
      'Furnished',
      'Parking',
    ]);
    expect(chipLabel('beds', { beds: 4 })).toBe('4+ bedrooms');
    expect(chipLabel('pets', { pets: true })).toBe('With a pet');
  });

  it('M113, M57: says how far a "near" search reaches, and a map area', () => {
    expect(chipLabel('within', { where: 'highfield-road', within: 0.5 })).toBe('Within 500 m');
    expect(chipLabel('within', { where: 'highfield-road', within: 2 })).toBe('Within 2 km');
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
  it('UX-SR-7: "Up to 2 people. You asked for 3."', () => {
    expect(missWords({ point: 'people', maxOccupants: 2, asked: 3 })).toBe(
      'Up to 2 people. You asked for 3.',
    );
    expect(missWords({ point: 'maxRent', rentCents: 2_600_00, asked: 2400 })).toBe(
      '€2,600 a month. You asked for up to €2,400.',
    );
    expect(missWords({ point: 'beds', bedrooms: 1, asked: 2 })).toBe(
      '1 bedroom. You asked for 2 or more.',
    );
    expect(
      missWords({ point: 'moveIn', availableFrom: '2027-02-01', asked: '2027-01-15' }, NOW),
    ).toBe('Free from Monday 1 February 2027. You asked for Friday 15 January 2027.');
    expect(missWords({ point: 'stay', minStayMonths: 24, asked: 'year' })).toBe(
      '2 years or longer. You asked for a year.',
    );
    expect(missWords({ point: 'pets' })).toBe(
      'No pets (assistance dogs always welcome). You said you have a pet.',
    );
    expect(missWords({ point: 'type', propertyType: 'house', asked: ['apartment'] })).toBe(
      'A house. You asked for an apartment.',
    );
    expect(missWords({ point: 'furnished', furnished: 'unfurnished' })).toBe(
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
  it('UX-SR-17: the rent is one chip, and so are the bedrooms with "exactly"', () => {
    const filters: SearchFilters = {
      beds: 2,
      exactBeds: true,
      baths: 2,
      minRent: 1800,
      maxRent: 2400,
      moveWhen: 'month',
      type: ['apartment', 'house', 'duplex'],
      furnished: false,
      garden: true,
      dishwasher: true,
      access: true,
      ber: 'B',
      listed: 3,
    };
    expect(chipsOf(filters, filterKeys, NOW).map((chip) => chip.label)).toEqual([
      '2 bedrooms',
      '2+ bathrooms',
      '€1,800 to €2,400 a month',
      'Move in within a month',
      'Apartment, house or duplex',
      'Unfurnished',
      'Private garden',
      'Dishwasher',
      'Ground floor or a lift',
      'BER B or better',
      'Listed in the last 3 days',
    ]);
    expect(searchWords({ where: 'bray', minRent: 1500 }, NOW, 'Bray, Co. Wicklow')).toBe(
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
    expect(missWords({ point: 'beds', bedrooms: 3, asked: 2, exact: true })).toBe(
      '3 bedrooms. You asked for exactly 2.',
    );
    expect(missWords({ point: 'baths', bathrooms: 1, asked: 2 })).toBe(
      '1 bathroom. You asked for 2 or more.',
    );
    expect(missWords({ point: 'moveWhen', availableFrom: '2027-02-01', asked: 'month' }, NOW)).toBe(
      'Free from Monday 1 February 2027. You asked for within a month.',
    );
    expect(missWords({ point: 'furnished', furnished: 'furnished', asked: 'unfurnished' })).toBe(
      'Furnished. You asked for unfurnished.',
    );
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
