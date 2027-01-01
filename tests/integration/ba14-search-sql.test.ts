import { eq, inArray, sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { db, type Tx } from '@/db/client';
import { addedHomes as lettings } from '@/db/added-homes';
import { lettingPhotos } from '@/db/schema';
import type { Criteria } from '@/domain/criteria/criteria';
import { fixtureGazetteer, fixturePlaces } from '@/domain/places/fixture';
import type { Place } from '@/domain/places/gazetteer';
import type { MoreFacts } from '@/domain/lettings/more-facts';
import { countOf } from '@/domain/search/count';
import type { Point } from '@/domain/places/geo';
import {
  berBands,
  furnishings,
  leases,
  LISTED_DAYS,
  moveWhens,
  musts,
  orders,
  type SearchFilters,
  searchFiltersSchema,
  searchTypes,
  wholeSearch,
  WITHIN_KM,
} from '@/domain/search/filters';
import { type SearchResults, searchHomes } from '@/domain/search/match';
import { orderHomes } from '@/domain/search/order';
import {
  addressWordsOf,
  placeHasHome,
  searchPlace,
  searchPlaces,
  takesDistance,
} from '@/domain/search/places';
import { type HomeOnGaff, liveHomesOnGaffIn } from '@/server/search/homes';
import { countHomesInTx, countIn, searchIn } from '@/server/search/query';
import { createTestMember, type Member } from './helpers';

/**
 * M58, M59, M61, M116, M122 (BA-14): search answered by the database returns exactly what the
 * in-memory rule (`searchHomes`, src/domain/search/match.ts) returns, for generated homes and
 * searches: the same homes, in the same order, with the same one-miss "Close to what you asked"
 * group, place and "near" matched in SQL against the place index and the pins. The in-memory
 * rule stays as the spec.
 *
 * UX-SR-29 to UX-SR-32, Q75: the searches name up to three places of every kind, with a
 * distance round a single one (with several, a search made whole has none: the two answers are
 * still held together where one is given all the same); ask bedrooms and bathrooms as a least;
 * ask to move in from a day, by a day, or between two; ask a lease as a range over the shortest
 * one a lister gives, any of the three furnishings and "Pets considered"; and "Listed" up to
 * thirty days back. Some homes sit just inside and just outside a place's edge with each
 * distance added, so the edge itself is held too.
 *
 * Every home here is made inside one transaction that is rolled back, so no other test sees
 * them; both answers are read inside it.
 */

/** A small, seeded random source: the same homes and searches every run. */
function random(seed: number) {
  let state = seed >>> 0;
  const next = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const int = (min: number, max: number) => min + Math.floor(next() * (max - min + 1));
  const pick = <T>(list: readonly T[]): T => list[Math.floor(next() * list.length)]!;
  const chance = (p: number) => next() < p;
  return { next, int, pick, chance };
}
type Random = ReturnType<typeof random>;

const g = fixtureGazetteer();
/**
 * Every place in the fixture: the areas a search can be in (`g.places`), and the roads,
 * landmarks and townland a search is near. Homes are made round any of them, and a search may
 * name any of them.
 */
const anywhere = fixturePlaces;
const TODAY = new Date();
/** One moment for both answers: "Now", "Within a month" and "Listed" are counted from it. */
const NOW = TODAY;
const day = (offset: number) =>
  new Date(TODAY.getTime() + offset * 86_400_000).toISOString().slice(0, 10);

class Rollback extends Error {}

/** Runs `fn` as the system in a transaction that is always rolled back. */
async function inRolledBack<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  let result: T | undefined;
  try {
    // One snapshot for the whole comparison: other tests add homes meanwhile.
    await db().transaction(
      async (tx) => {
        await tx.execute(sql`select set_config('app.rls_bypass', 'on', true)`);
        result = await fn(tx);
        throw new Rollback();
      },
      { isolationLevel: 'repeatable read' },
    );
  } catch (error) {
    if (!(error instanceof Rollback)) throw error;
  }
  return result as T;
}

/** The ways an address writes a place's name: as it is, in capitals, short forms, no fadas. */
function written(name: string, r: Random): string {
  const first = name.split(' / ')[0]!;
  return r.pick([
    first,
    first.toUpperCase(),
    first
      .replace(/\bRoad\b/, 'Rd')
      .replace(/\bStreet\b/, 'St.')
      .replace(/\bAvenue\b/, 'Ave'),
    first.normalize('NFD').replace(/[̀-ͯ]/g, ''),
    first.replace(/\bSt\b/, 'Saint'),
    first.replace(/'/g, '’'),
  ]);
}

const descriptions = [
  null,
  null,
  '',
  'A bright flat with a south-facing Balcony.\nGarage & garden; short-term lets considered.',
  'Beside the café — with a CONSERVATORY, and a garage at the back.',
  'Quiet house. No balcony, no garage: a garden, and O’Brien’s shop on the main street.',
  'Short term only. Parking (off-street), sauna.',
];
/** Q84: some said by a description, some by an address, some by neither; and parts of words. */
const someKeywords = [
  'balcony',
  'garage',
  'short term',
  'cafe',
  'conservatory',
  'garage and garden',
  'obriens shop',
  'main street',
  'church road',
  'park',
  'term short',
  'sauna',
  'swimming pool',
];

const streets = ['Main Street', 'Church Rd', 'St. Patrick’s Tce', 'Dún Laoghaire Ave', 'The Mall'];
const counties = ['Dublin', 'Cork', 'Galway', 'Wicklow', 'Kerry', 'Waterford'];
const keys = ['D06', 'D04', 'D14', 'D02', 'T12', 'P17', 'A94', 'H91', 'X91'];

interface Made {
  row: typeof lettings.$inferInsert;
  words: string;
}

/** One made-up home, somewhere near a place from the fixture, or somewhere else. */
function aHome(r: Random, place: Place, members: { agency: Member; private: Member }): Made {
  const lister = r.chance(0.3) ? members.private : members.agency;
  const said = written(place.name, r);
  const street = r.pick(streets);
  const n = r.int(1, 120);
  const countyWords = r.pick([`Co. ${place.county}`, `County ${place.county}`, place.county]);
  let addressLine1: string;
  let area: string;
  let addressLine2: string | null = null;
  if (place.kind === 'street') {
    addressLine1 = `${n} ${said}`;
    area = place.context ? place.context.split(',')[0]!.replace(/^Street in /, '') : said;
  } else if (place.kind === 'landmark') {
    addressLine1 = `${n} ${street}`;
    area = (place.context ?? place.name).split(',')[0]!.replace(/^\w+ (in|near) /, '');
  } else {
    addressLine1 = `${n} ${street}`;
    area = r.chance(0.8) ? `${said}, ${countyWords}` : said;
  }
  if (r.chance(0.2)) addressLine2 = r.pick(['Upper', 'Apt 4', `Near ${said}`, 'Lr Rd']);
  const county = r.chance(0.85) ? place.county : r.pick(counties);
  const key = r.chance(0.5) ? (place.routingKey ?? r.pick(keys)) : r.pick(keys);
  const eircode = r.chance(0.2)
    ? null
    : r.pick([`${key} X1Y2`, `${key.toLowerCase()}x1y2`, `${key}  W2F4`]);
  const pinned = r.chance(0.55);
  const lat = place.centre.lat + (r.next() - 0.5) * 0.08;
  const lng = place.centre.lng + (r.next() - 0.5) * 0.12;
  const criteria: Criteria | null = r.chance(0.2)
    ? null
    : {
        noPets: r.chance(0.4),
        // Some already past, as a letting left live a while has it.
        ...(r.chance(0.3) ? { moveInBy: day(r.int(-10, 90)) } : {}),
        ...(r.chance(0.5) ? { minStayMonths: r.pick([3, 6, 9, 12, 24, 36] as const) } : {}),
        ...(r.chance(0.4) ? { maxOccupants: r.int(1, 6) } : {}),
      };
  // UX-SR-16: the facts a lister may give, each given or left out; some as a lister can't
  // have written them, which both answers must read as not said.
  const moreFacts: MoreFacts | null = r.chance(0.25)
    ? null
    : {
        ...(r.chance(0.6)
          ? { outdoorSpace: r.pick(['none', 'balcony', 'patio', 'garden', 'shared_garden']) }
          : {}),
        ...(r.chance(0.6)
          ? {
              appliances: (['washing_machine', 'dryer', 'dishwasher'] as const).filter(() =>
                r.chance(0.5),
              ),
            }
          : {}),
        ...(r.chance(0.3) ? { ensuites: r.int(1, 3) } : {}),
        ...(r.chance(0.5) ? { floor: r.int(-1, 6) } : {}),
        ...(r.chance(0.5) ? { lift: r.chance(0.5) } : {}),
        ...(r.chance(0.5) ? { broadband: r.pick(['fibre', 'other']) } : {}),
        ...(r.chance(0.2) ? { tourUrl: 'https://youtu.be/abcdefghijk' } : {}),
      };
  const odd = r.chance(0.04)
    ? r.pick([
        { outdoorSpace: 'roof' },
        { appliances: 'dryer' },
        { appliances: ['dryer', 'kettle'] },
        { floor: 2.5 },
        { floor: 'top' },
        { lift: 'yes' },
        { ensuites: 0 },
        { broadband: 'dial-up' },
      ])
    : null;
  const row: typeof lettings.$inferInsert = {
    organisationId: lister.organisationId,
    createdBy: lister.userId,
    leadUserId: lister.userId,
    addressLine1,
    addressLine2,
    area,
    county,
    eircode,
    ...(pinned
      ? {
          latitude: Number(lat.toFixed(6)),
          longitude: Number(lng.toFixed(6)),
          pointSource: 'letter',
        }
      : {}),
    monthlyRentCents: r.int(8, 35) * 10_000 + r.pick([0, 5_000]),
    // Some free already: "Free now", which a search for a later day must miss (UX-SR-31).
    availableFrom: day(r.int(-15, 120)),
    // "Other" is a lister's answer that no search asks for.
    propertyType: r.pick(['apartment', 'house', 'studio', 'other']),
    bedrooms: r.int(0, 6),
    bathrooms: r.pick([null, 1, 1, 2, 3]),
    furnished: r.pick([null, 'furnished', 'part_furnished', 'unfurnished']),
    parking: r.pick([null, 'none', 'street', 'space']),
    berRating: r.pick(['A2', 'A3', 'B1', 'B3', 'C1', 'C3', 'D2', 'G', 'exempt']),
    moreFacts: (odd ?? moreFacts) as MoreFacts | null,
    // Q84: what keywords are looked for in, written as listers write: capitals, fadas,
    // hyphens, an ampersand, a line break; or nothing at all.
    description: r.pick(descriptions),
    criteria,
    status: 'live',
    // Ties on purpose: homes that went live at the same moment are ordered by reference.
    // Up to forty days back, so "Listed" has homes on both sides of each of its answers.
    liveAt: new Date(TODAY.getTime() - r.pick([r.int(0, 220), r.int(0, 960)]) * 3_600_000),
  };
  return { row, words: addressWordsOf({ addressLine1, addressLine2, area }) };
}

/** A point so many metres north and east of another. */
const moved = (from: Point, north: number, east: number): Point => ({
  lat: from.lat + north / 111_320,
  lng: from.lng + east / (111_320 * Math.cos((from.lat * Math.PI) / 180)),
});

/**
 * UX-SR-29: homes at a place's edge with a distance added: a pin a little inside and a little
 * outside `radiusMetres + km`, in some direction, with an address that says nothing of the
 * place. Only the distance can put them in the search, and only when it is far enough.
 */
function edgeHomes(r: Random, members: { agency: Member; private: Member }): Made[] {
  const made: Made[] = [];
  const places = g.places.filter((place) => takesDistance(place));
  for (const km of WITHIN_KM) {
    for (let i = 0; i < 6; i++) {
      const place = r.pick(places);
      const reach = place.radiusMetres + km * 1000;
      const angle = r.next() * 2 * Math.PI;
      for (const off of [-60, 60]) {
        const at = moved(
          place.centre,
          Math.sin(angle) * (reach + off),
          Math.cos(angle) * (reach + off),
        );
        const home = aHome(r, place, members);
        const addressLine1 = `${r.int(1, 90)} Edge Lane`;
        made.push({
          row: {
            ...home.row,
            // An agency's home: its point is its pin, not one moved for a private landlord.
            organisationId: members.agency.organisationId,
            createdBy: members.agency.userId,
            leadUserId: members.agency.userId,
            addressLine1,
            addressLine2: null,
            area: 'Elsewhere',
            eircode: null,
            latitude: Number(at.lat.toFixed(6)),
            longitude: Number(at.lng.toFixed(6)),
            pointSource: 'letter',
          },
          words: addressWordsOf({ addressLine1, addressLine2: null, area: 'Elsewhere' }),
        });
      }
    }
  }
  return made;
}

/**
 * A made-up search: one to three places (any kind), a map area or drawn areas, and any of the
 * filters.
 */
function aSearch(r: Random): SearchFilters {
  const raw: Record<string, unknown> = {};
  if (r.chance(0.7)) {
    // UX-SR-29: usually one place, often two or three, of any kind, known or not.
    const aPlace = () =>
      r.chance(0.08)
        ? r.pick(['d06', 'p17', 't12', 'nowhere-at-all'])
        : // Half the time a road, a landmark or the townland: there are far fewer of them.
          r.pick(r.chance(0.5) ? anywhere.filter((place) => !g.places.includes(place)) : g.places)
            .slug;
    raw.where = [...new Set(Array.from({ length: r.pick([1, 1, 1, 2, 2, 3]) }, aPlace))];
    // Q75: a distance goes with one place. It is asked for with several too, and a search made
    // whole lets it go.
    if (r.chance(0.4)) raw.within = r.pick(WITHIN_KM);
  } else if (r.chance(0.3)) {
    const centre = r.pick(g.places).centre;
    const half = r.pick([0.02, 0.05, 0.2]);
    raw.box = {
      minLat: centre.lat - half,
      maxLat: centre.lat + half,
      minLng: centre.lng - half * 1.5,
      maxLng: centre.lng + half * 1.5,
    };
  } else if (r.chance(0.6)) {
    // UX-SR-13: one or two drawn areas, each a ring of corners at uneven distances (so some
    // sides bend inwards) round a place homes are near.
    raw.shapes = Array.from({ length: r.int(1, 2) }, () => {
      const centre = r.pick(g.places).centre;
      const reach = r.pick([0.01, 0.03, 0.1]);
      const corners = r.int(3, 9);
      return Array.from({ length: corners }, (_, i) => {
        const angle = ((i + r.next() * 0.8) / corners) * 2 * Math.PI;
        const far = reach * (0.4 + r.next() * 0.6);
        return {
          lat: centre.lat + Math.sin(angle) * far,
          lng: centre.lng + Math.cos(angle) * far * 1.5,
        };
      });
    });
  }
  if (r.chance(0.35)) raw.maxRent = r.int(10, 30) * 100;
  if (r.chance(0.15)) raw.minRent = r.int(8, 25) * 100;
  // Q75: bedrooms and bathrooms are a least.
  if (r.chance(0.3)) raw.beds = r.int(1, 5);
  if (r.chance(0.15)) raw.baths = r.int(1, 3);
  // UX-SR-31: an earliest day (some already past), a latest day, both, or "now" and "a month".
  if (r.chance(0.2)) raw.moveFrom = day(r.int(-5, 100));
  if (r.chance(0.2)) raw.moveTo = day(r.int(0, 110));
  if (r.chance(0.15)) raw.moveWhen = r.pick(moveWhens);
  // Q75: the lease as a range, either end or both; where they cross, the search is made whole.
  if (r.chance(0.2)) raw.minLease = r.pick(leases);
  if (r.chance(0.2)) raw.maxLease = r.pick(leases);
  if (r.chance(0.2)) raw.furnishing = furnishings.filter(() => r.chance(0.45));
  if (Array.isArray(raw.furnishing) && raw.furnishing.length === 0) delete raw.furnishing;
  if (r.chance(0.2)) raw.type = searchTypes.filter(() => r.chance(0.4));
  if (Array.isArray(raw.type) && raw.type.length === 0) delete raw.type;
  // UX-SR-16, UX-SR-32: usually no fact is asked for ("Pets considered" is one of them);
  // sometimes one, now and then two.
  for (const must of musts) if (r.chance(0.07)) raw[must] = true;
  if (r.chance(0.12)) raw.ber = r.pick(berBands);
  if (r.chance(0.12)) raw.listed = r.pick(LISTED_DAYS);
  // Q84: one keyword, now and then two or three.
  if (r.chance(0.2)) {
    raw.keywords = [
      ...new Set(Array.from({ length: r.pick([1, 1, 2, 3]) }, () => r.pick(someKeywords))),
    ];
  }
  return wholeSearch(searchFiltersSchema.parse(raw));
}

/** Only the homes this test made, in the order each answer gave them. */
function ours(results: SearchResults<HomeOnGaff>, refs: ReadonlySet<string>) {
  return {
    fits: results.fits.filter((h) => refs.has(h.id)).map((h) => h.id),
    close: results.close
      .filter((c) => refs.has(c.home.id))
      .map((c) => ({ id: c.home.id, miss: c.miss })),
  };
}

async function makeHomes(tx: Tx, made: readonly Made[]): Promise<Set<string>> {
  const refs = new Set<string>();
  for (let at = 0; at < made.length; at += 500) {
    const rows = await tx
      .insert(lettings)
      .values(made.slice(at, at + 500).map((m) => m.row))
      .returning({
        id: lettings.id,
        ref: lettings.publicRef,
        organisationId: lettings.organisationId,
      });
    await tx.insert(lettingPhotos).values(
      rows.map((row) => ({
        organisationId: row.organisationId,
        lettingId: row.id,
        position: 0,
        storageKey: `test/${row.id}.png`,
        contentType: 'image/png',
        bytes: 100,
        kind: 'photo' as const,
      })),
    );
    for (const row of rows) refs.add(row.ref);
  }
  return refs;
}

describe('M58, M59, M61: search answered by the database', () => {
  it('BA-14: an address reads the same in Postgres (`gaff_address_words`) as in Gaff’s own rule', async () => {
    const agency = await createTestMember();
    const landlord = await createTestMember({ kind: 'private_landlord' });
    const r = random(14);
    const made = Array.from({ length: 300 }, () =>
      aHome(r, r.pick(g.places), { agency, private: landlord }),
    );
    const stored = await inRolledBack(async (tx) => {
      const refs = await makeHomes(tx, made);
      return tx
        .select({
          ref: lettings.publicRef,
          words: sql<string>`gaff_address_words(${lettings.addressLine1}, ${lettings.addressLine2}, ${lettings.area})`,
          line1: lettings.addressLine1,
          line2: lettings.addressLine2,
          area: lettings.area,
        })
        .from(lettings)
        .where(inArray(lettings.publicRef, [...refs]));
    });
    expect(stored).toHaveLength(made.length);
    for (const row of stored) {
      expect(row.words, `${row.line1} | ${row.line2} | ${row.area}`).toBe(
        addressWordsOf({ addressLine1: row.line1, addressLine2: row.line2, area: row.area }),
      );
    }
  });

  it('M58, M59, M61: the same homes, order, one-miss group and places as the in-memory rule', async () => {
    const agency = await createTestMember();
    const landlord = await createTestMember({ kind: 'private_landlord' });
    const r = random(2026);
    const made = [
      ...Array.from({ length: 700 }, () =>
        aHome(r, r.pick(r.chance(0.25) ? anywhere : g.places), { agency, private: landlord }),
      ),
      ...edgeHomes(r, { agency, private: landlord }),
    ];
    const searches = Array.from({ length: 300 }, () => aSearch(r));
    // UX-SR-16: each fact on its own, each energy rating and each "Listed", always.
    for (const must of musts) searches.push({ [must]: true });
    for (const ber of berBands) searches.push({ ber });
    for (const listed of LISTED_DAYS) searches.push({ listed });
    for (const moveWhen of moveWhens) searches.push({ moveWhen });
    for (const type of searchTypes) searches.push({ type: [type] });
    searches.push({ type: ['studio', 'house'] }, { minRent: 1500, maxRent: 2500 });
    // Q75: bedrooms and bathrooms, each number as the least.
    for (let n = 1; n <= 5; n++) searches.push({ beds: n });
    for (let n = 1; n <= 3; n++) searches.push({ baths: n });
    searches.push({ beds: 2, baths: 2 });
    // UX-SR-31: from a day, by a day, between two, and an earliest day that has already come.
    for (const from of [-3, 0, 1, 20, 60]) {
      searches.push({ moveFrom: day(from) });
      searches.push({ moveFrom: day(from), moveTo: day(from + 30) });
    }
    for (const to of [0, 1, 20, 60, 110]) searches.push({ moveTo: day(to) });
    searches.push({ moveFrom: day(20), moveTo: day(20) });
    // Q75: each lease as the least, as the most, and as both ends of a range (a home that
    // doesn't say its shortest lease misses a least and fits a most). UX-SR-32: every choice of
    // furnishing but all three (which asks nothing, and is taken out as a search is made whole).
    for (const months of leases) {
      searches.push({ minLease: months }, { maxLease: months });
      searches.push({ minLease: months, maxLease: months });
    }
    searches.push({ minLease: 6, maxLease: 12 }, { minLease: 12, maxLease: 36 });
    for (const one of furnishings) {
      searches.push({ furnishing: [one] });
      searches.push({ furnishing: furnishings.filter((each) => each !== one) });
    }
    searches.push({ pets: true, furnishing: ['furnished'], maxLease: 12 });
    // The searches that ask nothing, a place alone, and "near" with each "Within", always.
    for (const place of g.places) searches.push({ where: [place.slug] });
    for (const within of WITHIN_KM) {
      searches.push({ where: ['highfield-road-rathgar-dublin-6'], within });
      searches.push({ where: ['heuston-station-dublin-8'], within, maxRent: 2000 });
    }
    // UX-SR-29: every place that takes a distance, with one distance or another, and one place
    // of each kind with every distance, so each edge is held; and places together: two areas,
    // a town with a road and a district, a county with a landmark, a place with one the index
    // doesn't know, and an Eircode area with districts. Q75: together they have no distance
    // once the search is made whole; the same places with one are held apart (`unwhole`), so
    // the two answers are known to agree on whatever they are handed.
    const distanced = g.places.filter((each) => takesDistance(each));
    for (const [i, place] of distanced.entries()) {
      searches.push({ where: [place.slug], within: WITHIN_KM[i % WITHIN_KM.length]! });
    }
    for (const kind of ['area', 'town', 'village', 'district', 'city'] as const) {
      const place = distanced.find((each) => each.kind === kind)!;
      for (const within of WITHIN_KM) searches.push({ where: [place.slug], within });
    }
    const slugs = (kind: Place['kind']) =>
      anywhere.filter((place) => place.kind === kind).map((place) => place.slug);
    const [areas, towns, districts, roads, landmarks, countySlugs] = [
      slugs('area'),
      slugs('town'),
      slugs('district'),
      slugs('street'),
      slugs('landmark'),
      slugs('county'),
    ];
    const together: SearchFilters[] = [
      { where: [areas[0]!, areas[1]!] },
      { where: [towns[0]!, roads[0]!, districts[0]!] },
      { where: [countySlugs[0]!, landmarks[0]!] },
      { where: [areas[2]!, 'nowhere-at-all'] },
      { where: ['p17', districts[1]!, 'd06'] },
      { where: [roads[1]!, landmarks[1]!], beds: 2 },
    ];
    searches.push(...together);
    searches.push({ where: ['nowhere-at-all', 'nor-here'] });
    searches.push({});
    for (const filters of searches) {
      // Every search here is one a search's address could hold. Q87: but for those of several
      // places, which an address no longer holds: the two answers are still handed them, and
      // held to agree on whatever they are handed.
      if ((filters.where?.length ?? 0) > 1) {
        expect(searchFiltersSchema.parse(filters).where, JSON.stringify(filters)).toEqual([
          filters.where![0],
        ]);
        continue;
      }
      expect(wholeSearch(searchFiltersSchema.parse(filters)), JSON.stringify(filters)).toEqual(
        filters,
      );
    }
    // Several places with a distance: both answers apply it to each place alike.
    const unwhole = WITHIN_KM.flatMap((within) => together.map((each) => ({ ...each, within })));
    searches.push(...unwhole);

    const outcome = await inRolledBack(async (tx) => {
      const refs = await makeHomes(tx, made);
      // A home that has stopped taking enquiries is in neither (UX-LP-5).
      const [closed] = [...refs];
      await tx
        .update(lettings)
        .set({ enquiriesCloseAt: new Date(Date.now() - 60_000) })
        .where(eq(lettings.publicRef, closed!));
      const all = await liveHomesOnGaffIn(tx);
      const compared: Array<{ filters: SearchFilters; sql: unknown; memory: unknown }> = [];
      const counted: Array<{ filters: SearchFilters; sql: unknown; memory: unknown }> = [];
      let found = 0;
      let close = 0;
      // UX-SR-29: how often a home at a place's edge was found by a distance, and how often not.
      const edge = { found: 0, left: 0 };
      // Every point a close home missed on, and how many places the searches that found homes
      // named: so the comparison is known to have reached each new rule.
      const missed = new Set<string>();
      const leaseMissed = new Set<string>();
      const placesNamed = new Set<number>();
      const atAnEdge = new Set(
        all.filter((h) => refs.has(h.id) && /Edge Lane$/.test(h.addressLine1)).map((h) => h.id),
      );
      const others = all.filter((h) => !refs.has(h.id));
      for (const [i, filters] of searches.entries()) {
        // UX-SR-22: every order in turn, so each is held to the domain's own.
        const order = orders[i % orders.length]!;
        // "Nearest first" measures from the one road or landmark a search is near.
        const places = filters.where ? searchPlaces(filters.where, g, filters.within) : [];
        const [where] = places.length === 1 ? places : [];
        const centre = where?.kind === 'near' ? where.place.centre : null;
        const sql = ours(await searchIn(tx, filters, g, { now: NOW, order }), refs);
        const inMemory = searchHomes(all, filters, g, NOW);
        const memory = ours(orderHomes(inMemory, order, centre, NOW), refs);
        found += sql.fits.length;
        close += sql.close.length;
        for (const each of sql.close) {
          missed.add(each.miss.point);
          // Q75: which way a lease was missed: too long, too short, or not said at all.
          if (each.miss.point === 'lease') {
            leaseMissed.add(
              !each.miss.least ? 'long' : each.miss.minStayMonths === null ? 'unsaid' : 'short',
            );
          }
        }
        if (sql.fits.length > 0) placesNamed.add(filters.where?.length ?? 0);
        if (filters.within !== undefined && Object.keys(filters).length === 2) {
          const here = sql.fits.filter((id) => atAnEdge.has(id)).length;
          edge.found += here;
          edge.left += atAnEdge.size - here;
        }
        compared.push({ filters, sql, memory });
        // UX-SR-19: the count is the same answer, counted. Other tests' homes are in the
        // database too, so compare what this test's homes add to each.
        const all2 = await countIn(tx, filters, g, NOW);
        const without = countOf(searchHomes(others, filters, g, NOW));
        const mine = countOf(
          searchHomes(
            all.filter((h) => refs.has(h.id)),
            filters,
            g,
            NOW,
          ),
        );
        const points = new Set([...Object.keys(all2.close), ...Object.keys(without.close)]);
        const added: Record<string, number> = {};
        for (const point of points) {
          const n =
            (all2.close[point as keyof typeof all2.close] ?? 0) -
            (without.close[point as keyof typeof without.close] ?? 0);
          if (n !== 0) added[point] = n;
        }
        counted.push({
          filters,
          sql: { fits: all2.fits - without.fits, close: added },
          memory: mine,
        });
      }
      const areas = g.places.filter((p) => searchPlace(p.slug, g)?.kind === 'area');
      const counts = await countHomesInTx(tx, areas, g);
      const mine = all.filter((h) => refs.has(h.id));
      // Every home in the database is counted; those of other tests' too, so compare the
      // difference this test's homes make: count with them, minus without.
      const without = all.filter((h) => !refs.has(h.id));
      const countDiffs = areas.map((place) => {
        const where = searchPlace(place.slug, g)!;
        return {
          slug: place.slug,
          sql: (counts.get(place.slug) ?? 0) - without.filter((h) => placeHasHome(where, h)).length,
          memory: mine.filter((h) => placeHasHome(where, h)).length,
        };
      });
      return {
        compared,
        counted,
        found,
        close,
        edge,
        points: [...missed],
        leaseMissed: [...leaseMissed].sort(),
        placesNamed: [...placesNamed],
        closed: closed!,
        all,
        countDiffs,
      };
    });

    for (const { filters, sql, memory } of outcome.compared) {
      expect(sql, JSON.stringify(filters)).toEqual(memory);
    }
    for (const { filters, sql, memory } of outcome.counted) {
      expect(sql, `count ${JSON.stringify(filters)}`).toEqual(memory);
    }
    for (const count of outcome.countDiffs) expect(count.sql, count.slug).toBe(count.memory);
    // The searches found plenty, of both kinds, so the comparison means something.
    expect(outcome.found).toBeGreaterThan(1000);
    expect(outcome.close).toBeGreaterThan(300);
    // Every point a search can be close on was reached, the new ones among them, and so were
    // searches of one, two and three places. Q88: a home is close only by a little, or because
    // it doesn't say, so "pets" and "type" are never among them (a lister always says both),
    // nor "ber" (a home on Gaff always has one). The two answers agreeing on every search
    // above is what holds `farOff` to its twin in the query.
    expect(outcome.points).toEqual(
      expect.arrayContaining([
        // Q84.
        'keywords',
        'minRent',
        'maxRent',
        'beds',
        'baths',
        'moveIn',
        'moveFrom',
        'moveInBy',
        'moveWhen',
        'lease',
        'furnishing',
        'parking',
      ]),
    );
    expect(outcome.points).not.toContain('pets');
    expect(outcome.points).not.toContain('type');
    // Q75, Q88: a lease is close only where the home doesn't say one. A lease the lister said,
    // longer than the most asked for or shorter than the least, is no close match.
    expect(outcome.leaseMissed).toEqual(['unsaid']);
    expect(outcome.placesNamed).toEqual(expect.arrayContaining([0, 1, 2, 3]));
    // A distance found homes past a place's edge, and left others just beyond it.
    expect(outcome.edge.found).toBeGreaterThan(50);
    expect(outcome.edge.left).toBeGreaterThan(50);
    expect(outcome.all.map((h) => h.id)).not.toContain(outcome.closed);
  }, 120_000);

  it('BA-14: stays fast with several thousand homes', async () => {
    const agency = await createTestMember();
    const landlord = await createTestMember({ kind: 'private_landlord' });
    const r = random(5000);
    const made = Array.from({ length: 4000 }, () =>
      aHome(r, r.pick(g.places), { agency, private: landlord }),
    );
    const searches = Array.from({ length: 20 }, () => aSearch(r));
    const timings = await inRolledBack(async (tx) => {
      await makeHomes(tx, made);
      const times: number[] = [];
      for (const filters of searches) {
        const started = performance.now();
        await searchIn(tx, filters, g);
        times.push(performance.now() - started);
      }
      const started = performance.now();
      await countHomesInTx(tx, g.places, g);
      return { times, counts: performance.now() - started };
    });
    const sorted = [...timings.times].sort((a, b) => a - b);
    const median = sorted[Math.floor(sorted.length / 2)]!;
    // Generous bounds for a shared machine: in practice far under them.
    expect(median).toBeLessThan(1000);
    expect(timings.counts).toBeLessThan(3000);
  }, 120_000);
});
