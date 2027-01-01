import { describe, expect, it } from 'vitest';
import { isSameRenter, matchHome, matchLetting, type MatchableHome } from './match';

const lettings = [
  {
    id: 'ranelagh',
    addressLine1: '12 Ranelagh Road',
    daftUrl: 'https://www.daft.ie/for-rent/12-ranelagh-road/123456',
    myhomeUrl: null,
  },
  {
    id: 'rathmines',
    addressLine1: '112 Ranelagh Road',
    daftUrl: null,
    myhomeUrl: 'https://www.myhome.ie/rentals/brochure/112-ranelagh-road/4567890',
  },
  { id: 'cork', addressLine1: 'Apartment 4, Shandon Court', daftUrl: null, myhomeUrl: null },
];

describe('R6: matching an enquiry to a home', () => {
  it('matches by the advert link first', () => {
    expect(matchLetting({ advertId: '4567890', addressHint: null }, 'Enquiry', lettings)).toBe(
      'rathmines',
    );
  });

  it('matches by address, whole words only (12 is not 112)', () => {
    expect(
      matchLetting({ advertId: null, addressHint: '12 Ranelagh Road, Dublin 6' }, '', lettings),
    ).toBe('ranelagh');
    expect(
      matchLetting({ advertId: null, addressHint: null }, 'Enquiry: 112 Ranelagh Road', lettings),
    ).toBe('rathmines');
  });

  it('ignores accents and punctuation', () => {
    expect(
      matchLetting({ advertId: null, addressHint: 'apartment 4 shandon court' }, '', lettings),
    ).toBe('cork');
  });

  it.each([
    'Apartment 4, 12 Ranelagh Road, Dublin 6',
    'Apt. 4B, 12 Ranelagh Road',
    '4, 12 Ranelagh Road, Dublin 6',
    '4A 12 Ranelagh Road',
    '12 Ranelagh Road, Flat 2, Dublin 6',
  ])('never takes another home in the building for this one: %s', (addressHint) => {
    expect(matchLetting({ advertId: null, addressHint }, '', lettings)).toBeNull();
  });

  it('matches the unit when the home has one, and only that unit', () => {
    const building = [
      { ...lettings[0]!, id: 'two', unitLabel: 'Apartment 2', daftUrl: null },
      { ...lettings[0]!, id: 'four', addressLine2: 'Apt 4', daftUrl: null },
    ];
    const about = (addressHint: string) =>
      matchLetting({ advertId: null, addressHint }, '', building);
    expect(about('Flat 4, 12 Ranelagh Road')).toBe('four');
    expect(about('Apartment 2, 12 Ranelagh Road')).toBe('two');
    expect(about('12 Ranelagh Road')).toBeNull();
  });

  it('a word for the kind of home isn’t a unit', () => {
    expect(
      matchLetting({ advertId: null, addressHint: 'Studio, 12 Ranelagh Road' }, '', lettings),
    ).toBe('ranelagh');
  });

  it('tells two homes under one advert apart by the address', () => {
    const shared = lettings.map((home) => ({
      ...home,
      daftUrl: 'https://www.daft.ie/for-rent/new-homes/5550001',
    }));
    const ask = (addressHint: string) =>
      matchLetting({ advertId: '5550001', addressHint }, '', shared);
    expect(ask('12 Ranelagh Road, Dublin 6')).toBe(
      lettings.find((home) => home.addressLine1 === '12 Ranelagh Road')!.id,
    );
    expect(ask('Somewhere else')).toBeNull();
  });

  it('never matches by address a home whose own advert on that portal is another one', () => {
    const enquiry = { advertId: '999999', addressHint: '12 Ranelagh Road, Dublin 6' };
    expect(matchLetting({ ...enquiry, portal: 'daft' }, '', lettings)).toBeNull();
    // On the other portal, where the home has no advert yet, the address still tells.
    expect(matchLetting({ ...enquiry, portal: 'myhome' }, '', lettings)).toBe('ranelagh');
  });

  it('leaves it for the operator when there is no clear match', () => {
    expect(
      matchLetting({ advertId: '999999', addressHint: 'Somewhere else' }, '', lettings),
    ).toBeNull();
  });
});

describe('R6: the same renter across portals', () => {
  const aoife = { emailNormalised: 'aoife@example.ie', phoneE164: '+353871234567' };
  it('is the same renter by email or by phone', () => {
    expect(isSameRenter(aoife, { emailNormalised: 'aoife@example.ie', phoneE164: null })).toBe(
      true,
    );
    expect(
      isSameRenter(aoife, { emailNormalised: 'a.b@example.ie', phoneE164: '+353871234567' }),
    ).toBe(true);
    expect(isSameRenter(aoife, { emailNormalised: 'other@example.ie', phoneE164: null })).toBe(
      false,
    );
  });
});

describe('When it can’t be told which home an enquiry is about', () => {
  const home = (id: string, over: Partial<MatchableHome> = {}): MatchableHome => ({
    id,
    addressLine1: 'Apartment 9, Linden Court',
    area: 'Dublin 8',
    daftUrl: null,
    myhomeUrl: null,
    ...over,
  });
  const about = (addressHint: string, advertId: string | null = null) => ({
    portal: 'daft' as const,
    addressHint,
    advertId,
  });

  it('says which it might be: the building alone, or a known address under a new advert', () => {
    const homes = [
      home('nine'),
      home('ten', { addressLine1: 'Apartment 10, Linden Court' }),
      home('elsewhere', { addressLine1: '4 Ash Grove' }),
    ];
    expect(matchHome(about('Linden Court, Dublin 8'), '', homes)).toEqual({
      kind: 'which',
      ids: ['nine', 'ten'],
    });
    const advertised = home('nine', { daftUrl: 'https://www.daft.ie/for-rent/linden/1110001' });
    expect(
      matchHome(about('Apartment 9, Linden Court, Dublin 8', '2220002'), '', [advertised]),
    ).toEqual({ kind: 'which', ids: ['nine'] });
    expect(
      matchHome(about('Apartment 9, Linden Court, Dublin 8', '1110001'), '', [advertised]),
    ).toEqual({ kind: 'one', id: 'nine' });
  });

  it('never takes a home in another town, and asks where the two might be one place', () => {
    const main = home('naas', { addressLine1: '12 Main Street', area: 'Naas', county: 'Kildare' });
    expect(matchHome(about('12 Main Street, Kells, Co. Meath'), '', [main])).toEqual({
      kind: 'none',
    });
    expect(matchHome(about('12 Main Street, Sallins'), '', [main])).toMatchObject({
      kind: 'which',
    });
    expect(matchHome(about('12 Main Street, Naas, Co. Kildare'), '', [main])).toMatchObject({
      kind: 'one',
    });
    const dublin = home('d8', { addressLine1: '12 Main Street' });
    expect(matchHome(about('12 Main Street, Dublin 6'), '', [dublin])).toEqual({ kind: 'none' });
  });

  it('knows another flat in the same building is another home', () => {
    expect(matchHome(about('Apartment 19, Linden Court, Dublin 8'), '', [home('nine')])).toEqual({
      kind: 'none',
    });
  });
});
