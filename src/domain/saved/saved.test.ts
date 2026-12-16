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
  emailingFrequencySchema,
  homesKnownTo,
  weeklyAlertsMayGo,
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
  openingSearch,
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
    for (const fact of NEVER_KEPT) {
      expect(KEPT_FILTER_KEYS as readonly string[]).not.toContain(fact);
    }
    expect(filtersToKeep({ beds: 2, access: true, listed: 3, garden: true })).toEqual({
      beds: 2,
      garden: true,
    });
    // A search that asked only for those has nothing left to keep.
    expect(worthKeeping(filtersToKeep({ access: true, listed: 1 }))).toBe(false);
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
    expect(kept).toEqual({ where: 'greystones', beds: 2, maxRent: 2000, people: 2, pets: false });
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
    expect(searchFiltersSchema.safeParse(filtersToKeep({ beds: 2, pets: false })).success).toBe(
      true,
    );
  });

  it('UX-SR-10: a search with no chips asks for every home, so there is nothing to keep', () => {
    expect(worthKeeping({})).toBe(false);
    expect(worthKeeping({ where: 'greystones' })).toBe(true);
  });

  it('UX-SR-10: the same search saved twice is the same search, whatever order it came in', () => {
    expect(searchKey({ beds: 2, where: 'greystones' })).toBe(
      searchKey({ where: 'greystones', beds: 2 }),
    );
    expect(searchKey({ beds: 2, where: 'greystones' })).toBe('where=greystones&beds=2');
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
  const search = {
    filters: { where: 'greystones', beds: 2, maxRent: 2000 },
    since: SAVED,
    known: null,
  };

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
  const search = {
    filters: { where: 'greystones', beds: 2, maxRent: 2000 },
    since: SAVED,
    known: null,
  };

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
  it('UX-SR-32: four choices, and nothing else; a search held by an email alone has the three that email', () => {
    expect(alertFrequencySchema.options).toEqual(['instant', 'daily', 'weekly', 'off']);
    expect(alertFrequencySchema.safeParse('hourly').success).toBe(false);
    expect(emailingFrequencySchema.options).toEqual(['instant', 'daily', 'weekly']);
    expect(emailingFrequencySchema.safeParse('off').success).toBe(false);
  });

  it('UX-SR-32: the weekly email goes on a Monday, at 8am Irish time', () => {
    // 23 November 2026 is a Monday.
    expect(weeklyAlertsMayGo(new Date('2026-11-23T08:00:00Z'))).toBe(true);
    expect(weeklyAlertsMayGo(new Date('2026-11-23T07:59:00Z'))).toBe(false);
    expect(weeklyAlertsMayGo(new Date('2026-11-24T08:00:00Z'))).toBe(false);
    // Late on a Sunday in UTC is already Monday in Ireland's summer, but not yet 8am.
    expect(weeklyAlertsMayGo(new Date('2026-07-19T23:30:00Z'))).toBe(false);
    expect(weeklyAlertsMayGo(new Date('2026-07-20T07:00:00Z'))).toBe(true);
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

  it('UX-SR-34: a long list is one email: ten are shown, the rest are counted, and all are told', () => {
    const many = Array.from({ length: MAX_HOMES_PER_ALERT + 2 }, (_, i) =>
      aHome({ liveAt: new Date(Date.UTC(2026, 10, 20, i)) }),
    );
    const { homes, more, told } = homesForOneEmail([{ searchId: 's1', homes: many }]);
    expect(homes).toHaveLength(MAX_HOMES_PER_ALERT);
    expect(more).toBe(2);
    expect(told.get('s1')).toHaveLength(MAX_HOMES_PER_ALERT + 2);
    // A search that found nothing has nothing to mark.
    expect(homesForOneEmail([{ searchId: 's2', homes: [] }]).told.has('s2')).toBe(false);
  });
});

describe('UX-SR-30: a home is news however it came to be public', () => {
  const filters = { where: 'greystones', beds: 2, maxRent: 2000 };

  it('UX-SR-30: a search knows the homes that fit as it is saved, and only those', () => {
    const fits = aHome();
    const dear = aHome({ rentCents: 2_400_00 });
    expect(homesKnownTo(filters, [fits, dear], g)).toEqual([fits.id]);
  });

  it('UX-SR-30: a home that went live before the search was saved, and public after, is told', () => {
    // Live on the 10th, switched on to gaff.ie after the search was saved on the 17th.
    const late = aHome({ liveAt: new Date('2026-11-10T12:00:00Z') });
    const search = { filters, since: SAVED, told: [], known: [] };
    expect(newHomesFor(search, [late], g)).toEqual([late]);
    expect(newHomesFor({ ...search, told: [late.id] }, [late], g)).toEqual([]);
  });

  it('UX-SR-30: a home the renter was shown as they saved isn’t news, until its rent comes down', () => {
    const shown = aHome({ liveAt: new Date('2026-11-10T12:00:00Z') });
    const search = { filters, since: SAVED, told: [], known: [shown.id] };
    expect(newHomesFor(search, [shown], g)).toEqual([]);
    const cheaper = { ...shown, newsAt: new Date('2026-11-18T12:00:00Z'), rentWasCents: 1_950_00 };
    expect(newHomesFor(search, [cheaper], g)).toEqual([cheaper]);
    // A rent that came down before the search was saved is what they were shown.
    const before = { ...shown, newsAt: new Date('2026-11-12T12:00:00Z') };
    expect(newHomesFor(search, [before], g)).toEqual([]);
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

describe('UX-SR-35: looking at a saved search', () => {
  const since = new Date('2026-11-17T12:00:00Z');

  it('UX-SR-35: the first look is new against when it was saved', () => {
    const now = new Date('2026-11-20T09:00:00Z');
    expect(openingSearch({ lastSeenAt: null, seenBeforeAt: null, since }, now)).toEqual({
      lastSeenAt: now,
      seenBeforeAt: since,
    });
  });

  it('UX-SR-35: opening it again within half an hour is seeing it again, and the same look: what was new stays new', () => {
    const first = new Date('2026-11-20T09:00:00Z');
    const again = new Date('2026-11-20T09:20:00Z');
    expect(openingSearch({ lastSeenAt: first, seenBeforeAt: since, since }, again)).toEqual({
      lastSeenAt: again,
      seenBeforeAt: since,
    });
  });

  it('UX-SR-35: a later look is new against the look before it', () => {
    const first = new Date('2026-11-20T09:00:00Z');
    const later = new Date('2026-11-21T09:00:00Z');
    expect(openingSearch({ lastSeenAt: first, seenBeforeAt: since, since }, later)).toEqual({
      lastSeenAt: later,
      seenBeforeAt: first,
    });
  });
});
