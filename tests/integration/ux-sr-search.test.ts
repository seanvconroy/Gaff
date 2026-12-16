import { eq, like, sql } from 'drizzle-orm';
import { NextRequest } from 'next/server';
import { describe, expect, it, onTestFinished, vi } from 'vitest';
import { GET as searchCount } from '@/app/api/search/count/route';
import { GET as searchPrices } from '@/app/api/search/prices/route';
import { withOrg, withSystem } from '@/db/client';
import { funnelEvents, lettings, places } from '@/db/schema';
import type { Place } from '@/domain/places/gazetteer';
import { distanceMetres } from '@/domain/places/geo';
import { filtersFromParams } from '@/domain/search/filters';
import { resetEnvForTests } from '@/lib/env';
import { setHomePoint } from '@/server/lettings/location';
import { addPhoto } from '@/server/lettings/photos';
import { rowFromPlace } from '@/server/places/places';
import { countHomes, findHomes, liveHomesOnGaff } from '@/server/search/homes';
import { rentsOnGaff } from '@/server/search/query';
import { countSearch, searchFromWords } from '@/server/search/search';
import { resolveSearch, suggestWhere } from '@/server/search/where';
import { daysFromToday } from '../fixtures/lettings';
import { aPng } from '../fixtures/photos';
import { aLiveLetting, createTestMember, type Member } from './helpers';

const PLACE = 'Dalkey';

/**
 * A live home as search knows it: with a photo, which a home needs to be on Gaff (UX-LT-22),
 * and by its public reference, never its ID (UX-LS-1).
 */
async function aHomeOnGaff(member: Member, facts: Record<string, string>) {
  const { lettingId } = await aLiveLetting(member, facts);
  await addPhoto(member, lettingId, aPng([36, 99, 168]));
  const [row] = await withOrg(member.organisationId, (tx) =>
    tx.select({ ref: lettings.publicRef }).from(lettings).where(eq(lettings.id, lettingId)),
  );
  return { lettingId, ref: row!.ref };
}

/** Every text in every table, as one string: to show a sentence was kept nowhere. */
async function everythingStored(): Promise<string> {
  return withSystem(async (tx) => {
    const { rows } = await tx.execute<{ table_name: string }>(sql`
      select table_name from information_schema.tables
      where table_schema = 'public' and table_type = 'BASE TABLE'`);
    const parts: string[] = [];
    for (const { table_name } of rows) {
      const found = await tx.execute<{ row: string }>(
        sql`select t::text as row from ${sql.identifier(table_name)} t`,
      );
      parts.push(...found.rows.map((r) => r.row));
    }
    return parts.join('\n');
  });
}

const funnelRows = () => withSystem((tx) => tx.select().from(funnelEvents));

describe('UX-SR-2, UX-SR-6: the homes search reads', () => {
  it('UX-SR-2: every live home on Gaff, and no draft, no home taken off Gaff and nothing about a person', async () => {
    const member = await createTestMember();
    const { lettingId, ref } = await aHomeOnGaff(member, {
      addressLine1: '3 Castle Street',
      area: `${PLACE}, Co. Dublin`,
      eircode: '',
    });
    const { lettingId: offGaffId, ref: offGaff } = await aHomeOnGaff(member, {
      addressLine1: '5 Castle Street',
      area: `${PLACE}, Co. Dublin`,
      eircode: '',
    });
    await withSystem((tx) =>
      tx.update(lettings).set({ onGaff: false }).where(eq(lettings.id, offGaffId)),
    );
    // UX-LT-22: a live home with no photo has no page, so it isn't in search either.
    const noPhoto = await aLiveLetting(member, {
      addressLine1: '7 Castle Street',
      area: `${PLACE}, Co. Dublin`,
      eircode: '',
    });

    const homes = await liveHomesOnGaff();
    const ids = homes.map((home) => home.id);
    expect(ids).toContain(ref);
    expect(ids).not.toContain(offGaff);
    // UX-LS-1: a home is known by its public reference; no internal ID leaves the server.
    expect(JSON.stringify(homes)).not.toContain(lettingId);
    expect(homes.map((home) => home.addressLine1)).not.toContain('7 Castle Street');
    expect(JSON.stringify(homes)).not.toContain(noPhoto.lettingId);
    const home = homes.find((h) => h.id === ref)!;
    expect(Object.keys(home).sort()).toEqual(
      [
        'addressLine1',
        'addressLine2',
        // BA-15: a development's alike homes, by their type's public reference: one card.
        'alike',
        'alikeKey',
        'area',
        'availableFrom',
        // UX-SR-16 (Q65): facts about the home a search can ask for, and nothing about anyone.
        'bathrooms',
        'bedrooms',
        'berRating',
        'county',
        'cover',
        'criteria',
        // Q84: what its lister wrote of it, for keywords. A fact about the home, public already.
        'description',
        'eircode',
        'facts',
        'furnished',
        'id',
        'liveAt',
        // UX-LS-16: the agency's logo for its card, named by the agency; never a person's.
        'logo',
        'parking',
        // UX-SR-6: its first photos, to look through on its card.
        'photos',
        // M125: where renters see it on the map, or null without a pin.
        'point',
        'propertyType',
        'rentCents',
      ].sort(),
    );
    expect(JSON.stringify(home)).not.toContain('mary.byrne@example.ie');

    // UX-SR-32: the home's own terms say no pets, so "Pets considered" is the one point it misses.
    const { filters, g } = await resolveSearch({ where: ['dalkey'], pets: true });
    const { fits, close } = await findHomes(filters, g);
    expect(fits.map((h) => h.id)).not.toContain(ref);
    expect(close.find((c) => c.home.id === ref)?.miss).toEqual({ point: 'pets' });
  });
});

describe('UX-SR-29: several places, and a distance round them', () => {
  it('UX-SR-29: a search for two places finds the homes of both, and neither place alone finds the other’s', async () => {
    const member = await createTestMember();
    const dalkey = await aHomeOnGaff(member, {
      addressLine1: '11 Castle Street',
      area: `${PLACE}, Co. Dublin`,
      eircode: '',
    });
    const rush = await aHomeOnGaff(member, {
      addressLine1: '4 Harbour Road',
      area: 'Rush, Co. Dublin',
      eircode: '',
    });
    const found = async (where: string[]) => {
      const resolved = await resolveSearch({ where });
      const { fits } = await findHomes(resolved.filters, resolved.g);
      return { resolved, ids: fits.map((home) => home.id) };
    };
    const both = await found(['dalkey', 'rush']);
    expect(both.ids).toEqual(expect.arrayContaining([dalkey.ref, rush.ref]));
    // The search is named by its places together, and is no one place's.
    expect(both.resolved.placeName).toBe('Dalkey and Rush');
    expect(both.resolved.places.map((place) => place.slug)).toEqual(['dalkey', 'rush']);
    expect(both.resolved.where).toBeNull();
    expect((await found(['dalkey'])).ids).not.toContain(rush.ref);
    expect((await found(['rush'])).ids).not.toContain(dalkey.ref);
    // A place the index doesn't know is left out; the one it knows still finds its homes.
    const one = await found(['rush', 'narnia']);
    expect(one.resolved.filters).toEqual({ where: ['rush'] });
    expect(one.resolved.where?.slug).toBe('rush');
    expect(one.ids).toContain(rush.ref);
    expect(one.ids).not.toContain(dalkey.ref);
  });

  it('UX-SR-29: a distance finds a pinned home just past the place, and no further than was asked', async () => {
    const member = await createTestMember();
    const { g } = await resolveSearch({ where: ['rush'] });
    const place = g.bySlug('rush')!;
    // About 700 m past the town's edge, due north, at an address that says nothing of Rush.
    const past = 700;
    const pin = {
      lat: place.centre.lat + (place.radiusMetres + past) / 111_320,
      lng: place.centre.lng,
    };
    expect(distanceMetres(place.centre, pin) - place.radiusMetres).toBeGreaterThan(past - 50);
    expect(distanceMetres(place.centre, pin) - place.radiusMetres).toBeLessThan(past + 50);
    const outside = await aHomeOnGaff(member, {
      addressLine1: '2 Lighthouse Lane',
      area: 'Loughshinny, Co. Dublin',
      eircode: '',
    });
    expect(await setHomePoint(member, outside.lettingId, pin)).toMatchObject({ ok: true });
    // The same address with no pin: a distance can't reach a home that isn't on the map.
    const unpinned = await aHomeOnGaff(member, {
      addressLine1: '3 Lighthouse Lane',
      area: 'Loughshinny, Co. Dublin',
      eircode: '',
    });
    const found = async (within?: number) => {
      const resolved = await resolveSearch({ where: ['rush'], ...(within ? { within } : {}) });
      const { fits } = await findHomes(resolved.filters, resolved.g);
      return { resolved, ids: fits.map((home) => home.id) };
    };
    // "This area only", and 500 m, stop short of it; a kilometre and more reach it.
    expect((await found()).ids).not.toContain(outside.ref);
    expect((await found(0.5)).ids).not.toContain(outside.ref);
    const km = await found(1);
    expect(km.ids).toContain(outside.ref);
    expect(km.ids).not.toContain(unpinned.ref);
    expect(km.resolved.filters).toEqual({ where: ['rush'], within: 1 });
    expect((await found(5)).ids).toContain(outside.ref);
    // Q75: a distance goes with one place. With another place beside it the search has none,
    // so the home past Rush's edge is no longer in it; with Rush alone it is again.
    const asked = filtersFromParams({ where: 'dalkey,rush', km: '1' });
    expect(asked).toEqual({ where: ['dalkey', 'rush'] });
    const two = await resolveSearch(asked);
    expect(two.filters).toEqual({ where: ['dalkey', 'rush'] });
    expect((await findHomes(two.filters, two.g)).fits.map((home) => home.id)).not.toContain(
      outside.ref,
    );
    expect(filtersFromParams({ where: 'rush', km: '1' })).toEqual({ where: ['rush'], within: 1 });
    // A county is its own edge: a distance means nothing to it, and is left out.
    expect((await resolveSearch({ where: ['mayo'], within: 2 })).filters).toEqual({
      where: ['mayo'],
    });
  });

  it('Q75: the places already in the search box stand, and a place the words name joins them', async () => {
    // Words that name no place: the box's places stand, with what the words ask.
    expect(await searchFromWords({ words: '2 bed under €2,000', places: 'dalkey,rush' })).toEqual({
      href: '/?where=dalkey%2Crush&max=2000&beds=2',
      understood: true,
    });
    // A place's name alone joins them, and so does one picked from the suggestions.
    expect((await searchFromWords({ words: 'Kinsale', places: 'dalkey' })).href).toBe(
      '/?where=dalkey%2Ckinsale',
    );
    expect(
      (await searchFromWords({ words: 'kins', place: 'kinsale', places: 'dalkey,rush' })).href,
    ).toBe('/?where=dalkey%2Crush%2Ckinsale');
    // In a sentence too, and a place already there is there once.
    expect(
      (await searchFromWords({ words: 'house in Kinsale or Dalkey', places: 'dalkey' })).href,
    ).toBe('/?where=dalkey%2Ckinsale&type=house');
    // Nothing typed: the box's places are still the search.
    expect(await searchFromWords({ words: '', places: 'dalkey,rush' })).toEqual({
      href: '/?where=dalkey%2Crush',
      understood: true,
    });
    // Five is the most a search names: a sixth isn't added, and the five stand.
    const five = 'dalkey,rush,kinsale,ranelagh,westport';
    expect((await searchFromWords({ words: 'Clifden', places: five })).href).toBe(
      '/?where=dalkey%2Crush%2Ckinsale%2Cranelagh%2Cwestport',
    );
    // The homes of every place in the box are found, as any search of several places finds them.
    const member = await createTestMember();
    const dalkey = await aHomeOnGaff(member, {
      addressLine1: '21 Castle Street',
      area: `${PLACE}, Co. Dublin`,
      eircode: '',
    });
    const rush = await aHomeOnGaff(member, {
      addressLine1: '6 Harbour Road',
      area: 'Rush, Co. Dublin',
      eircode: '',
    });
    const { href } = await searchFromWords({ words: '2 bed', places: 'dalkey,rush' });
    const query = Object.fromEntries(new URLSearchParams(href.slice(2)));
    const { filters, g } = await resolveSearch(filtersFromParams(query));
    expect((await findHomes(filters, g)).fits.map((home) => home.id)).toEqual(
      expect.arrayContaining([dalkey.ref, rush.ref]),
    );
  });

  it('UX-SR-29: a sentence that joins two places is a search of both', async () => {
    expect(await searchFromWords({ words: '2 bed in Dalkey or Kinsale under €2,000' })).toEqual({
      href: '/?where=dalkey%2Ckinsale&max=2000&beds=2',
      understood: true,
    });
    // A place said with the place it is in is still the one place.
    expect((await searchFromWords({ words: 'Ranelagh, Dublin 6' })).href).toBe('/?where=ranelagh');
  });
});

describe('UX-SR-30 to UX-SR-32, Q75: the rooms, move-in dates, and the terms of the let', () => {
  it('UX-SR-31: a home fits when the day it’s free from is between the days asked, and is close on either side', async () => {
    const member = await createTestMember();
    // Free from thirty days from today.
    const { ref } = await aHomeOnGaff(member, {
      addressLine1: '15 Castle Street',
      area: `${PLACE}, Co. Dublin`,
      eircode: '',
      availableFrom: daysFromToday(30),
    });
    const search = async (asked: { moveFrom?: string; moveTo?: string }) => {
      const { filters, g } = await resolveSearch({ where: ['dalkey'], ...asked });
      const { fits, close } = await findHomes(filters, g);
      return fits.some((home) => home.id === ref)
        ? 'fits'
        : (close.find((each) => each.home.id === ref)?.miss ?? 'left out');
    };
    expect(await search({ moveFrom: daysFromToday(20), moveTo: daysFromToday(40) })).toBe('fits');
    expect(await search({ moveFrom: daysFromToday(30), moveTo: daysFromToday(30) })).toBe('fits');
    expect(await search({ moveTo: daysFromToday(30) })).toBe('fits');
    expect(await search({ moveFrom: daysFromToday(30) })).toBe('fits');
    // Free a day later than the latest day asked for.
    expect(await search({ moveTo: daysFromToday(29) })).toEqual({
      point: 'moveIn',
      availableFrom: daysFromToday(30),
      asked: daysFromToday(29),
    });
    // Free a day before the renter can come: the pain point this filter is for.
    expect(await search({ moveFrom: daysFromToday(31) })).toEqual({
      point: 'moveFrom',
      availableFrom: daysFromToday(30),
      asked: daysFromToday(31),
    });
    expect(await search({ moveFrom: daysFromToday(31), moveTo: daysFromToday(60) })).toEqual({
      point: 'moveFrom',
      availableFrom: daysFromToday(30),
      asked: daysFromToday(31),
    });
  });

  it('Q75, UX-SR-32: bedrooms and bathrooms as a least, the furnishing as the lister gave it, and the lease as a range', async () => {
    const member = await createTestMember();
    // Two bedrooms, one bathroom, furnished; its terms say nothing of the shortest lease.
    const { ref, lettingId } = await aHomeOnGaff(member, {
      addressLine1: '17 Castle Street',
      area: `${PLACE}, Co. Dublin`,
      eircode: '',
    });
    const search = async (asked: Parameters<typeof resolveSearch>[0]) => {
      const { filters, g } = await resolveSearch({ where: ['dalkey'], ...asked });
      const { fits, close } = await findHomes(filters, g);
      return fits.some((home) => home.id === ref)
        ? 'fits'
        : (close.find((each) => each.home.id === ref)?.miss ?? 'left out');
    };
    // The number asked for is the least: one or two bedrooms is this home, three isn't.
    expect(await search({ beds: 2, baths: 1 })).toBe('fits');
    expect(await search({ beds: 1 })).toBe('fits');
    expect(await search({ beds: 3 })).toEqual({ point: 'beds', bedrooms: 2, asked: 3 });
    expect(await search({ baths: 2 })).toEqual({ point: 'baths', bathrooms: 1, asked: 2 });
    expect(await search({ furnishing: ['furnished', 'part_furnished'] })).toBe('fits');
    expect(await search({ furnishing: ['part_furnished', 'unfurnished'] })).toEqual({
      point: 'furnishing',
      furnished: 'furnished',
      asked: ['part_furnished', 'unfurnished'],
    });
    // A home that doesn't say its shortest lease asks for none, so it fits any "Max"; it can't
    // be said to give a least, so it is close on any "Min", saying that it doesn't say.
    expect(await search({ maxLease: 6 })).toBe('fits');
    expect(await search({ minLease: 6 })).toEqual({
      point: 'lease',
      minStayMonths: null,
      asked: 6,
      least: true,
    });
    // The lister now gives two years as the shortest lease.
    await withSystem((tx) =>
      tx
        .update(lettings)
        .set({ criteria: { noPets: true, maxOccupants: 3, minStayMonths: 24 } })
        .where(eq(lettings.id, lettingId)),
    );
    // "Max": no longer than this. Two and three years take it; six months and a year don't.
    expect(await search({ maxLease: 24 })).toBe('fits');
    expect(await search({ maxLease: 36 })).toBe('fits');
    expect(await search({ maxLease: 12 })).toEqual({
      point: 'lease',
      minStayMonths: 24,
      asked: 12,
    });
    expect(await search({ maxLease: 6 })).toEqual({ point: 'lease', minStayMonths: 24, asked: 6 });
    // "Min": at least this long. A year and two years take it; three years doesn't.
    expect(await search({ minLease: 12 })).toBe('fits');
    expect(await search({ minLease: 24 })).toBe('fits');
    expect(await search({ minLease: 36 })).toEqual({
      point: 'lease',
      minStayMonths: 24,
      asked: 36,
      least: true,
    });
    // Both ends: inside the range it fits; past either end it is close, on the one point.
    expect(await search({ minLease: 12, maxLease: 24 })).toBe('fits');
    expect(await search({ minLease: 24, maxLease: 24 })).toBe('fits');
    expect(await search({ minLease: 6, maxLease: 12 })).toEqual({
      point: 'lease',
      minStayMonths: 24,
      asked: 12,
    });
    // The count the Filters button shows is the same answer, counted.
    const counted = async (asked: Parameters<typeof resolveSearch>[0]) => {
      const { filters, g } = await resolveSearch({ where: ['dalkey'], ...asked });
      const [count, found] = [await countHomes(filters, g), await findHomes(filters, g)];
      expect(count.fits).toBe(found.fits.length);
      expect(count.close.lease ?? 0).toBe(
        found.close.filter((each) => each.miss.point === 'lease').length,
      );
      return count;
    };
    expect((await counted({ minLease: 36 })).close.lease).toBeGreaterThan(0);
    expect((await counted({ maxLease: 12 })).close.lease).toBeGreaterThan(0);
  });

  it('Q75, UX-SR-19: the count the Filters button asks for is one number, and nothing more when no home fits', async () => {
    const member = await createTestMember();
    await aHomeOnGaff(member, {
      addressLine1: '23 Castle Street',
      area: `${PLACE}, Co. Dublin`,
      eircode: '',
    });
    const count = async (query: string) => {
      const response = await searchCount(
        new NextRequest(`http://localhost:3000/api/search/count?${query}`),
      );
      expect(response.status).toBe(200);
      return (await response.json()) as Record<string, unknown>;
    };
    const some = await count('where=dalkey&beds=2');
    expect(Object.keys(some)).toEqual(['fits']);
    expect(some.fits).toBeGreaterThan(0);
    // No home in Dalkey gives a three-year lease at least: the answer is nought, with no
    // filter offered to drop (that offer was taken out).
    expect(await count('where=dalkey&beds=2&minlease=36&maxlease=36')).toEqual({ fits: 0 });
    // The count reads an older address as a search does.
    expect(await count('where=dalkey&beds=2&exact=yes&maxbeds=2&stay=year')).toEqual(
      await count('where=dalkey&beds=2&maxlease=12'),
    );
  });

  it('Q74, Q75: an address written before 16 December 2026 opens as the search it was, or the nearest there is now', async () => {
    const member = await createTestMember();
    const { ref } = await aHomeOnGaff(member, {
      addressLine1: '19 Castle Street',
      area: `${PLACE}, Co. Dublin`,
      eircode: '',
    });
    const by = daysFromToday(45);
    const older = filtersFromParams({
      where: 'dalkey',
      beds: '2',
      exact: 'yes',
      maxbeds: '2',
      maxbaths: '1',
      from: by,
      stay: 'year',
      furnished: 'yes',
      type: 'duplex',
      people: '2',
      pets: 'no',
    });
    // The one date was the day to be in by; a stay of a year is a lease of a year at most; a
    // duplex is an apartment. "Exactly" and the most bedrooms or bathrooms are gone, so two
    // bedrooms is two or more. "2 people" and "no pets" ask nothing of a home, and are gone.
    expect(older).toEqual({
      where: ['dalkey'],
      beds: 2,
      moveTo: by,
      type: ['apartment'],
      furnishing: ['furnished'],
      maxLease: 12,
    });
    const { filters, g } = await resolveSearch(older);
    expect((await findHomes(filters, g)).fits.map((home) => home.id)).toContain(ref);
    // A stay in months, and "under a year", read the same way; "longer" asked nothing; and
    // today's name wins where an address holds both.
    expect(filtersFromParams({ stay: '24' })).toEqual({ maxLease: 24 });
    expect(filtersFromParams({ stay: 'under_year' })).toEqual({ maxLease: 6 });
    expect(filtersFromParams({ stay: 'longer' })).toEqual({});
    expect(filtersFromParams({ stay: 'year', maxlease: '36' })).toEqual({ maxLease: 36 });
    expect(filtersFromParams({ type: 'house,duplex' })).toEqual({ type: ['apartment', 'house'] });
    // "Furnished: no" was part furnished or unfurnished: this furnished home is close to it.
    const unfurnished = await resolveSearch(
      filtersFromParams({ where: 'dalkey', furnished: 'no' }),
    );
    expect(unfurnished.filters).toEqual({
      where: ['dalkey'],
      furnishing: ['part_furnished', 'unfurnished'],
    });
    const { close } = await findHomes(unfurnished.filters, unfurnished.g);
    expect(close.find((each) => each.home.id === ref)?.miss.point).toBe('furnishing');
  });
});

describe('UX-SR-41, Q77: the chart of rents a price is chosen on', () => {
  it('UX-SR-41, Q79: the chart counts the homes that fit everything else asked, whatever their rent, says nothing else, and is off unless turned on', async () => {
    const member = await createTestMember();
    // Three homes in Balbriggan, which no other test uses: two with two bedrooms, one with one.
    const home = async (addressLine1: string, rentCents: number, bedrooms: string) => {
      const { lettingId } = await aHomeOnGaff(member, {
        addressLine1,
        area: 'Balbriggan, Co. Dublin',
        eircode: '',
        bedrooms,
      });
      // Going live sets a test home's rent, so each is given its own here.
      await withOrg(member.organisationId, (tx) =>
        tx.update(lettings).set({ monthlyRentCents: rentCents }).where(eq(lettings.id, lettingId)),
      );
    };
    await home('1 Strand Street', 145_000, '2');
    await home('2 Strand Street', 215_000, '2');
    await home('3 Strand Street', 120_000, '1');
    // A draft is no part of it.
    const { createLetting } = await import('@/server/lettings/create-letting');
    const { aLetting } = await import('../fixtures/lettings');
    await createLetting(
      member,
      aLetting({ addressLine1: '4 Strand Street', area: 'Balbriggan, Co. Dublin', rent: '900' }),
    );

    const rents = async (asked: Parameters<typeof resolveSearch>[0]) => {
      const { filters, g } = await resolveSearch(asked);
      return (await rentsOnGaff(filters, g)).sort((a, b) => a - b);
    };
    expect(await rents({ where: ['balbriggan'] })).toEqual([120_000, 145_000, 215_000]);
    // The price asked for is left out of it: the bars show what moving a handle would bring in.
    expect(await rents({ where: ['balbriggan'], minRent: 1400, maxRent: 1500 })).toEqual([
      120_000, 145_000, 215_000,
    ]);
    // Everything else asked is kept to.
    expect(await rents({ where: ['balbriggan'], beds: 2 })).toEqual([145_000, 215_000]);
    expect(await rents({ where: ['balbriggan'], beds: 2, maxRent: 1500 })).toEqual([
      145_000, 215_000,
    ]);
    expect(await rents({ where: ['balbriggan'], beds: 4 })).toEqual([]);

    const chart = async (query: string) => {
      const response = await searchPrices(
        new NextRequest(`http://localhost:3000/api/search/prices?${query}`),
      );
      expect(response.status).toBe(200);
      return (await response.json()) as Record<string, unknown>;
    };
    // Q79: the chart is off unless a copy turns it on, and then nothing is counted for it.
    expect(await chart('where=balbriggan&beds=2')).toEqual({ chart: null });
    vi.stubEnv('SEARCH_PRICE_CHART', 'on');
    resetEnvForTests();
    onTestFinished(() => {
      vi.unstubAllEnvs();
      resetEnvForTests();
    });
    const answer = await chart('where=balbriggan&beds=2&min=1400&max=1500');
    // The line's ends, a step, and a count for each bar: no home, and nothing about anyone.
    expect(Object.keys(answer)).toEqual(['chart']);
    expect(Object.keys(answer.chart as object).sort()).toEqual(['bars', 'max', 'min', 'step']);
    expect(answer.chart).toMatchObject({ min: 1300, max: 2300, step: 50 });
    const bars = (answer.chart as { bars: number[] }).bars;
    expect(bars).toHaveLength(20);
    expect(bars.reduce((sum, bar) => sum + bar, 0)).toBe(2);
    expect(bars[3]).toBe(1); // €1,450
    expect(bars[17]).toBe(1); // €2,150
    // Nothing fits the rest: no chart, and the two boxes do the job alone.
    expect(await chart('where=balbriggan&beds=4')).toEqual({ chart: null });
  });
});

describe('UX-SR-11, UX-MT-12: a search is not kept', () => {
  it('UX-MT-12: the words become an address of allowed filters, and are stored and logged nowhere', async () => {
    const said = vi.spyOn(console, 'log');
    const warned = vi.spyOn(console, 'warn');
    const failed = vi.spyOn(console, 'error');
    const words = '2-bed in Dalkey for me and my partner, I’m a Zorblax nurse on HAP, no pets';
    const outcome = await searchFromWords({ words }, new Date('2026-11-17T12:00:00Z'));
    // UX-SR-32: who is moving in and "no pets" ask nothing of a home, so they go nowhere either.
    expect(outcome).toEqual({ href: '/?where=dalkey&beds=2', understood: true });
    await countSearch({ fits: 0, close: 0 });
    const stored = await everythingStored();
    expect(stored).not.toMatch(/zorblax/i);
    expect(stored).not.toMatch(/nurse/i);
    for (const spy of [said, warned, failed]) {
      expect(JSON.stringify(spy.mock.calls)).not.toMatch(/zorblax|nurse/i);
    }
  });

  it('UX-ME-4: a search is counted under an ID of its own, with codes only', async () => {
    const before = await funnelRows();
    await countSearch({ fits: 2, close: 1 });
    const after = await funnelRows();
    // Other files record funnel steps at the same time: only searches are this test's.
    const added = after.filter(
      (row) => row.step.startsWith('search.') && !before.some((old) => old.id === row.id),
    );
    expect(added).toHaveLength(1);
    expect(added[0]).toMatchObject({ step: 'search.search_made', variant: 'fit', data: {} });
  });

  it('UX-SR-3 states: words with nothing understood leave only a flag in the address', async () => {
    expect(await searchFromWords({ words: 'somewhere lovely please' })).toEqual({
      href: '/?unclear=1',
      understood: false,
    });
    expect((await searchFromWords({ words: 'somewhere lovely please', rent: '1' })).href).toBe(
      '/?unclear=1&rent=1',
    );
  });

  it('M56: words that were nearly a place offer it, by its slug alone', async () => {
    expect(await searchFromWords({ words: 'Kinsael' })).toEqual({
      href: '/?unclear=1&maybe=kinsale',
      understood: false,
    });
  });
});

describe('UX-SR-14: a road, a landmark or a townland typed in the search box', () => {
  it('UX-SR-14: a road’s name alone is the road, from the whole place index', async () => {
    expect(await searchFromWords({ words: 'Highfield Road' })).toEqual({
      href: '/?where=highfield-road-rathgar-dublin-6',
      understood: true,
    });
    // Short forms, and the town it is in.
    expect((await searchFromWords({ words: 'highfield rd' })).href).toBe(
      '/?where=highfield-road-rathgar-dublin-6',
    );
    expect((await searchFromWords({ words: 'Highfield Road, Cork' })).href).toBe(
      '/?where=highfield-road-ballintemple-cork',
    );
    expect((await searchFromWords({ words: 'Highfield Road, Rathgar' })).href).toBe(
      '/?where=highfield-road-rathgar-dublin-6',
    );
    // An area's own name is still the area.
    expect((await searchFromWords({ words: 'Dalkey' })).href).toBe('/?where=dalkey');
  });

  it('UX-SR-14: a road in a sentence is its place, with everything else the sentence asks', async () => {
    const outcome = await searchFromWords({
      words: '2 bed near Highfield Road under €2,000, pet friendly',
    });
    expect(outcome).toEqual({
      href: '/?where=highfield-road-rathgar-dublin-6&max=2000&beds=2&pets=yes',
      understood: true,
    });
    // With an area said too, only a road found in that area counts.
    expect((await searchFromWords({ words: 'house on Highfield Road in Cork' })).href).toBe(
      '/?where=highfield-road-ballintemple-cork&type=house',
    );
    expect((await searchFromWords({ words: 'house on Highfield Road in Dalkey' })).href).toBe(
      '/?where=dalkey&type=house',
    );
  });

  it('Q60: "O Connell Street Limerick" is the street, not the county, however the surname is typed', async () => {
    const oconnell: Place = {
      slug: 'zz-test-oconnell-street-limerick',
      name: "O'Connell Street",
      kind: 'street',
      county: 'Limerick',
      context: 'Limerick city',
      centre: { lat: 52.661, lng: -8.63 },
      radiusMetres: 0,
    };
    await withSystem((tx) => tx.insert(places).values(rowFromPlace(oconnell, 1, 'test')));
    try {
      for (const words of [
        'O Connell Street Limerick',
        "O'Connell Street Limerick",
        'OConnell Street Limerick',
        'o connell st',
      ]) {
        expect(await searchFromWords({ words }), words).toEqual({
          href: '/?where=zz-test-oconnell-street-limerick',
          understood: true,
        });
      }
      // In a sentence, alone and with its town said.
      expect((await searchFromWords({ words: '2 bed near O Connell Street' })).href).toBe(
        '/?where=zz-test-oconnell-street-limerick&beds=2',
      );
      expect((await searchFromWords({ words: 'house on O Connell Street in Limerick' })).href).toBe(
        '/?where=zz-test-oconnell-street-limerick&type=house',
      );
      // An acronym alone is the landmark that goes by it (the fixture's Trinity College).
      expect((await searchFromWords({ words: 'tcd' })).href).toBe(
        '/?where=trinity-college-dublin-dublin-2',
      );
    } finally {
      await withSystem((tx) => tx.delete(places).where(like(places.slug, 'zz-test-%')));
    }
  });

  it('UX-SR-14: a place picked from the suggestions is the place, whatever the words say', async () => {
    const outcome = await searchFromWords({
      words: '2 bed near highf',
      place: 'highfield-road-ballintemple-cork',
    });
    expect(outcome.href).toBe('/?where=highfield-road-ballintemple-cork&beds=2');
    // A slug the index doesn't know is no place at all: the words are read as they are.
    expect((await searchFromWords({ words: '2 bed', place: 'nowhere-at-all' })).href).toBe(
      '/?beds=2',
    );
  });

  it('UX-SR-11, rule 3: what a renter says about themselves never names a place', async () => {
    const outcome = await searchFromWords({
      words: 'I’m a nurse on HAP with a baby, looking for a 2 bed',
    });
    expect(outcome.href).toBe('/?beds=2');
  });
});

describe('UX-SR-11, UX-SR-14: what the search bar looks up is never kept', () => {
  it('UX-SR-14: a word that finds no place is counted from "Where", and never from the search bar', async () => {
    const misses = () =>
      withSystem(async (tx) => {
        const found = await tx.execute<{ text: string }>(sql`select text from place_misses`);
        return found.rows.map((row) => row.text);
      });
    await suggestWhere('zorblaxtown', { countMisses: false });
    expect(await misses()).not.toContain('zorblaxtown');
    await suggestWhere('quillonford');
    expect(await misses()).toContain('quillonford');
  });
});
