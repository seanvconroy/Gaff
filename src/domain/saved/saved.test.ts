import { describe, expect, it } from 'vitest';
import { fixtureGazetteer } from '@/domain/places/fixture';
import { filterKeys, searchFiltersSchema } from '@/domain/search/filters';
import { parseSearch } from '@/domain/search/parse';
import type { SearchableHome } from '@/domain/search/match';
import {
  alertDueToday,
  alertFrequencySchema,
  type AlertableHome,
  dailyAlertsMayGo,
  nextDailySend,
  savedHomeChanges,
  alertEmailSchema,
  emailSearchRetention,
  filtersToKeep,
  homesForOneEmail,
  KEPT_FILTER_KEYS,
  MAX_HOMES_PER_ALERT,
  NEVER_KEPT,
  newHomesFor,
  savedHomeRefSchema,
  searchKey,
  worthKeeping,
} from './saved';

let n = 0;
function aHome(over: Partial<AlertableHome> = {}): SearchableHome & AlertableHome {
  n += 1;
  return {
    id: n.toString(16).padStart(12, 'a'),
    addressLine1: `${n} Harbour Road`,
    addressLine2: null,
    area: 'Greystones',
    county: 'Wicklow',
    eircode: null,
    rentCents: 1_900_00,
    availableFrom: '2026-12-01',
    propertyType: 'apartment',
    bedrooms: 2,
    bathrooms: 1,
    furnished: 'furnished',
    parking: 'street',
    berRating: 'B2',
    facts: { tour: false },
    criteria: { maxOccupants: 3, noPets: true },
    liveAt: new Date('2026-11-20T12:00:00Z'),
    ...over,
  };
}

const SAVED = new Date('2026-11-17T12:00:00Z');

const g = fixtureGazetteer();

describe('UX-MT-12, UX-MT-13: a saved search keeps the chips, never the sentence', () => {
  it('UX-MT-13, UX-SR-26: a saved search keeps every chip search has but the two never kept', () => {
    expect([...KEPT_FILTER_KEYS, ...NEVER_KEPT].sort()).toEqual([...filterKeys].sort());
  });

  it('UX-MT-12, UX-SR-26: "Ground floor or a lift" and "Listed" are never kept with a search', () => {
    expect(NEVER_KEPT).toEqual(['access', 'listed']);
    // Q75: the lease is kept, both ends of it; what a search no longer holds is not.
    expect(KEPT_FILTER_KEYS).toContain('minLease');
    expect(KEPT_FILTER_KEYS).toContain('maxLease');
    for (const gone of ['stay', 'maxBeds', 'maxBaths', 'exactBeds', 'people']) {
      expect(KEPT_FILTER_KEYS as readonly string[]).not.toContain(gone);
    }
    for (const fact of NEVER_KEPT) {
      expect(KEPT_FILTER_KEYS as readonly string[]).not.toContain(fact);
    }
    expect(filtersToKeep({ beds: 2, access: true, listed: 3, garden: true })).toEqual({
      beds: 2,
      garden: true,
    });
    // A search that asked only for those has nothing left to keep.
    expect(worthKeeping(filtersToKeep({ access: true, listed: 1 }))).toBe(false);
    // Q82: keywords are kept as the renter made them, but never one that touches a protected
    // ground, or that asks what "Ground floor or a lift" asks (rule 3).
    expect(filtersToKeep({ beds: 2, keywords: ['garage', 'short term'] })).toEqual({
      beds: 2,
      keywords: ['garage', 'short term'],
    });
    expect(
      filtersToKeep({ keywords: ['garage', 'hap', 'students', 'wheelchair', 'ground floor'] }),
    ).toEqual({ keywords: ['garage'] });
    expect(worthKeeping(filtersToKeep({ keywords: ['hap', 'family'] }))).toBe(false);
    // One kind of home, as an older saved search holds it, is still kept.
    expect(filtersToKeep({ type: 'house' })).toEqual({ type: ['house'] });
  });

  it('UX-MT-12: a sentence becomes the allowed values, and only those are kept', () => {
    const { filters } = parseSearch(
      'Hi, 2-bed in Greystones under €2,000 for me and my partner, no pets. I’m a nurse on HAP',
      '2026-11-17',
      g,
    );
    const kept = filtersToKeep(filters);
    // Who is moving in is never read, and "no pets" asks nothing of a home (UX-SR-32).
    expect(kept).toEqual({ where: ['greystones'], beds: 2, maxRent: 2000 });
    const stored = JSON.stringify(kept).toLowerCase();
    for (const word of ['nurse', 'hap', 'partner', 'hi']) expect(stored).not.toContain(word);
  });

  it('UX-MT-13: anything that isn’t one of the chips, or doesn’t parse, is dropped', () => {
    expect(
      filtersToKeep({
        // A place the index doesn't know is dropped on the server (tests/integration/m56-places).
        where: 'Nowhere at all!',
        beds: 2,
        maxRent: 'lots',
        words: 'a sentence',
        aboutMe: 'I am a nurse',
      }),
    ).toEqual({ beds: 2 });
    expect(filtersToKeep(null)).toEqual({});
    expect(filtersToKeep('beds=2')).toEqual({});
    // What is kept still reads as a search.
    expect(searchFiltersSchema.safeParse(filtersToKeep({ beds: 2, pets: true })).success).toBe(
      true,
    );
  });

  it('UX-SR-29 to UX-SR-32, Q75: each value is kept as search holds it', () => {
    const search = {
      where: ['rathgar', 'donnybrook'],
      minRent: 1800,
      maxRent: 2400,
      beds: 2,
      baths: 1,
      moveFrom: '2027-01-15',
      moveTo: '2027-01-30',
      minLease: 6,
      maxLease: 12,
      pets: true,
      furnishing: ['furnished', 'part_furnished'],
      type: ['apartment'],
    };
    expect(filtersToKeep(search)).toEqual(search);
    expect(searchKey(filtersToKeep(search))).toBe(
      'where=rathgar%2Cdonnybrook&min=1800&max=2400&beds=2&baths=1&type=apartment&furnishing=furnished%2Cpart_furnished&earliest=2027-01-15&latest=2027-01-30&minlease=6&maxlease=12&pets=yes',
    );
    // What is kept is made whole, as any search is.
    expect(
      filtersToKeep({ minLease: 24, maxLease: 12, moveWhen: 'now', moveTo: '2027-01-30' }),
    ).toEqual({ maxLease: 12, moveTo: '2027-01-30' });
    // Q75: a distance goes with one place, and is let go with several.
    expect(filtersToKeep({ where: ['rathgar'], within: 2 })).toEqual({
      where: ['rathgar'],
      within: 2,
    });
    expect(filtersToKeep({ where: ['rathgar', 'donnybrook'], within: 2 })).toEqual({
      where: ['rathgar', 'donnybrook'],
    });
    // The order places were named in is part of the search; the same places, the same search.
    expect(searchKey({ where: ['rathgar', 'donnybrook'] })).toBe(
      searchKey({ where: ['rathgar', 'donnybrook', 'rathgar'] }),
    );
  });

  it('UX-SR-32 (Q74, Q75): a search kept before 16 December 2026 is read into today’s values', () => {
    expect(
      filtersToKeep({
        where: 'greystones',
        beds: 2,
        exactBeds: true,
        moveIn: '2027-01-01',
        stay: 'year',
        people: 2,
        pets: false,
        furnished: true,
        parking: true,
      }),
    ).toEqual({
      where: ['greystones'],
      beds: 2,
      moveTo: '2027-01-01',
      maxLease: 12,
      furnishing: ['furnished'],
      parking: true,
    });
    expect(filtersToKeep({ furnished: false, stay: 'under_year', pets: true })).toEqual({
      furnishing: ['part_furnished', 'unfurnished'],
      maxLease: 6,
      pets: true,
    });
    // As a search was kept between 15 and 16 December 2026: the most rooms goes, a stay in
    // months is the most lease, and a duplex is an apartment.
    expect(
      filtersToKeep({
        where: ['rathgar', 'donnybrook'],
        within: 2,
        beds: 2,
        maxBeds: 3,
        baths: 1,
        maxBaths: 2,
        stay: 24,
        type: ['duplex', 'house'],
      }),
    ).toEqual({
      where: ['rathgar', 'donnybrook'],
      beds: 2,
      baths: 1,
      maxLease: 24,
      type: ['apartment', 'house'],
    });
    expect(filtersToKeep({ type: 'duplex' })).toEqual({ type: ['apartment'] });
    // "Longer" fits every home, and "3 people" means nothing now: nothing is left to keep.
    expect(worthKeeping(filtersToKeep({ stay: 'longer', people: 3, pets: false }))).toBe(false);
    // And it still finds homes: the old search reads as a search.
    const older = filtersToKeep({ where: 'greystones', beds: 2, exactBeds: true });
    expect(searchFiltersSchema.safeParse(older).success).toBe(true);
  });

  it('UX-SR-10: a search with no chips asks for every home, so there is nothing to keep', () => {
    expect(worthKeeping({})).toBe(false);
    expect(worthKeeping({ where: ['greystones'] })).toBe(true);
  });

  it('UX-SR-10: the same search saved twice is the same search, whatever order it came in', () => {
    expect(searchKey({ beds: 2, where: ['greystones'] })).toBe(
      searchKey({ where: ['greystones'], beds: 2 }),
    );
    expect(searchKey({ beds: 2, where: ['greystones'] })).toBe('where=greystones&beds=2');
    expect(searchKey({ beds: 2 })).not.toBe(searchKey({ beds: 3 }));
  });
});

describe('UX-SR-10: saving a search asks for an email, and nothing more', () => {
  it('UX-SR-10: an email address is read, tidied and checked', () => {
    expect(alertEmailSchema.parse('  Aoife.Byrne@Example.ie ')).toBe('aoife.byrne@example.ie');
    expect(alertEmailSchema.safeParse('not an email').success).toBe(false);
    expect(alertEmailSchema.safeParse('').success).toBe(false);
  });
});

describe('Saved homes are held by the home’s public reference', () => {
  it('UX-LS-1: only a public reference is a saved home, never an internal ID', () => {
    expect(savedHomeRefSchema.safeParse('0a1b2c3d4e5f').success).toBe(true);
    expect(savedHomeRefSchema.safeParse('00000000-0000-4000-8000-000000000001').success).toBe(
      false,
    );
    expect(savedHomeRefSchema.safeParse('../admin').success).toBe(false);
  });
});

describe('UX-SR-10, UX-MT-16: which homes a saved search tells its renter about', () => {
  const search = { filters: { where: ['greystones'], beds: 2, maxRent: 2000 }, since: SAVED };

  it('UX-SR-10: a new home that fits everything asked is told', () => {
    const home = aHome();
    expect(newHomesFor({ ...search, told: [] }, [home], g)).toEqual([home]);
  });

  it('UX-SR-10: each home once: a home already told about is not told again', () => {
    const home = aHome();
    expect(newHomesFor({ ...search, told: [home.id] }, [home], g)).toEqual([]);
  });

  it('UX-SR-10: only new homes: one live before the search was saved isn’t news', () => {
    const before = aHome({ liveAt: new Date('2026-11-16T12:00:00Z') });
    expect(newHomesFor({ ...search, told: [] }, [before], g)).toEqual([]);
  });

  it('UX-SR-10: a home that is only close is not sent, and one elsewhere is not either', () => {
    const dear = aHome({ rentCents: 2_400_00 });
    const elsewhere = aHome({ area: 'Kinsale', county: 'Cork' });
    expect(newHomesFor({ ...search, told: [] }, [dear, elsewhere], g)).toEqual([]);
  });

  it('UX-MT-16, rule 3: who is told turns on the search and the home alone', () => {
    // The matcher is search's own: the same homes fit here as in results.
    const homes = [aHome(), aHome({ bedrooms: 1 }), aHome({ rentCents: 1_800_00 })];
    const told = newHomesFor({ ...search, told: [] }, homes, g).map((h) => h.id);
    expect(told.sort()).toEqual([homes[0]!.id, homes[2]!.id].sort());
  });
});

describe('M86: a home whose rent came down is news again, once', () => {
  const search = { filters: { where: ['greystones'], beds: 2, maxRent: 2000 }, since: SAVED };

  it('M86: a home live before the search, whose rent came down after it, is told', () => {
    const cheaper = aHome({
      liveAt: new Date('2026-11-10T12:00:00Z'),
      newsAt: new Date('2026-11-18T12:00:00Z'),
    });
    expect(newHomesFor({ ...search, told: [] }, [cheaper], g)).toEqual([cheaper]);
    expect(newHomesFor({ ...search, told: [cheaper.id] }, [cheaper], g)).toEqual([]);
  });

  it('M86: a rent that came down before the search was saved is not news to it', () => {
    const old = aHome({
      liveAt: new Date('2026-11-10T12:00:00Z'),
      newsAt: new Date('2026-11-12T12:00:00Z'),
    });
    expect(newHomesFor({ ...search, told: [] }, [old], g)).toEqual([]);
  });
});

describe('M86 (Q51): as soon as a home is listed, or once a day at 8am', () => {
  it('M86: the two choices, and nothing else', () => {
    expect(alertFrequencySchema.options).toEqual(['instant', 'daily']);
    expect(alertFrequencySchema.safeParse('weekly').success).toBe(false);
  });

  it('M86: the daily email goes at 8am Irish time, in winter and in summer', () => {
    expect(nextDailySend(new Date('2026-11-20T07:59:00Z'))).toEqual(
      new Date('2026-11-20T08:00:00Z'),
    );
    expect(nextDailySend(new Date('2026-11-20T08:00:00Z'))).toEqual(
      new Date('2026-11-21T08:00:00Z'),
    );
    // Irish summer time: 8am is 07:00 UTC.
    expect(nextDailySend(new Date('2026-07-20T06:30:00Z'))).toEqual(
      new Date('2026-07-20T07:00:00Z'),
    );
    expect(dailyAlertsMayGo(new Date('2026-07-20T07:00:00Z'))).toBe(true);
    expect(dailyAlertsMayGo(new Date('2026-11-20T07:30:00Z'))).toBe(false);
  });
});

describe('M85: what changed on a saved home', () => {
  it('M85: a lower rent, and new viewing times, since it was saved', () => {
    expect(
      savedHomeChanges(
        { rentCentsWhenSaved: 1_950_00 },
        { state: 'live', rentCents: 1_850_00, newViewings: true },
      ),
    ).toEqual([
      { kind: 'rent_down', fromCents: 1_950_00, toCents: 1_850_00 },
      { kind: 'new_viewings' },
    ]);
  });

  it('M85: a rent that went up, or stayed, says nothing; nor does a home saved before rents were kept', () => {
    const live = { state: 'live' as const, newViewings: false };
    expect(
      savedHomeChanges({ rentCentsWhenSaved: 1_950_00 }, { ...live, rentCents: 2_000_00 }),
    ).toEqual([]);
    expect(
      savedHomeChanges({ rentCentsWhenSaved: 1_950_00 }, { ...live, rentCents: 1_950_00 }),
    ).toEqual([]);
    expect(
      savedHomeChanges({ rentCentsWhenSaved: null }, { ...live, rentCents: 1_000_00 }),
    ).toEqual([]);
  });

  it('M85: a let home says it has been let, and a home gone from Gaff says nothing more', () => {
    expect(
      savedHomeChanges(
        { rentCentsWhenSaved: 1 },
        { state: 'let', rentCents: null, newViewings: false },
      ),
    ).toEqual([{ kind: 'let' }]);
    expect(
      savedHomeChanges(
        { rentCentsWhenSaved: 1 },
        { state: 'gone', rentCents: null, newViewings: false },
      ),
    ).toEqual([]);
  });
});

describe('UX-SR-10: one email a day at most', () => {
  it('UX-SR-10: nobody sent one today gets one; someone sent one today waits', () => {
    const now = new Date('2026-11-20T08:00:00Z');
    expect(alertDueToday(null, now)).toBe(true);
    expect(alertDueToday(new Date('2026-11-19T08:00:00Z'), now)).toBe(true);
    expect(alertDueToday(new Date('2026-11-20T00:30:00Z'), now)).toBe(false);
  });

  it('UX-SR-10: a day is an Irish day', () => {
    // 23:30 UTC on 19 November is already 20 November in Ireland's summer, not in its winter.
    expect(alertDueToday(new Date('2026-07-19T23:30:00Z'), new Date('2026-07-20T08:00:00Z'))).toBe(
      false,
    );
    expect(alertDueToday(new Date('2026-11-19T23:30:00Z'), new Date('2026-11-20T08:00:00Z'))).toBe(
      true,
    );
  });

  it('UX-SR-10: one email holds each home once, across every search, newest first', () => {
    const a = aHome({ liveAt: new Date('2026-11-20T09:00:00Z') });
    const b = aHome({ liveAt: new Date('2026-11-21T09:00:00Z') });
    const { homes, told } = homesForOneEmail([
      { searchId: 's1', homes: [a, b] },
      { searchId: 's2', homes: [b] },
    ]);
    expect(homes.map((h) => h.id)).toEqual([b.id, a.id]);
    expect(told.get('s1')).toEqual([a.id, b.id]);
    expect(told.get('s2')).toEqual([b.id]);
  });

  it('UX-SR-10: a long list waits: only the homes sent are marked told', () => {
    const many = Array.from({ length: MAX_HOMES_PER_ALERT + 2 }, (_, i) =>
      aHome({ liveAt: new Date(Date.UTC(2026, 10, 20, i)) }),
    );
    const { homes, told } = homesForOneEmail([{ searchId: 's1', homes: many }]);
    expect(homes).toHaveLength(MAX_HOMES_PER_ALERT);
    expect(told.get('s1')).toHaveLength(MAX_HOMES_PER_ALERT);
  });
});

describe('Rule 9: a saved search held by an email alone', () => {
  const created = new Date('2026-11-17T12:00:00Z');

  it('UX-SR-10: one not confirmed within a day is dropped', () => {
    const search = { createdAt: created, confirmedAt: null };
    expect(emailSearchRetention(search, new Date('2026-11-18T11:00:00Z'))).toBe('keep');
    expect(emailSearchRetention(search, new Date('2026-11-18T12:00:00Z'))).toBe('delete');
  });

  it('Q25: a confirmed one lasts two years, then is deleted by the job', () => {
    const search = { createdAt: created, confirmedAt: created };
    expect(emailSearchRetention(search, new Date('2028-11-16T12:00:00Z'))).toBe('keep');
    expect(emailSearchRetention(search, new Date('2028-11-17T12:00:00Z'))).toBe('delete');
  });
});
