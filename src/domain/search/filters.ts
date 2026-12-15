import { z } from 'zod';
import { type furnishing, type propertyTypes } from '@/domain/lettings/new-letting';
import { bboxAreaKm2, inIreland, type BBox } from '@/domain/places/geo';
import { canonicalPlaceSlug, MAX_PLACE_SLUG, PLACE_SLUG } from './place-slug';
import { readShapes, shapesSchema, writeShapes } from './shapes';

/**
 * UX-SR-16, UX-MT-12: everything a search can hold, and nothing else. These are facts about a
 * home and the terms of its let: where, the rent, bedrooms and bathrooms, when it's free, how
 * long a stay it asks for, whether pets are considered, and the home's own facts (its type, its
 * furnishing, what it has, its energy rating, when it was listed). There is no field for
 * anything about who the renter is, and no free text: whatever else a sentence says has nowhere
 * to go (rule 3).
 *
 * UX-SR-29 to UX-SR-32 (Q73, 15 December 2026): a search may name up to five places, with one
 * distance round them; rent, bedrooms and bathrooms are each asked from and to; moving in is
 * asked between two dates; furnishing is the lister's own three answers. "How many people" and
 * "Exactly this many" are gone, and an address or a saved search that still holds an older
 * value is read into today's (`olderParams`, `fromOlderSearch`).
 *
 * "Ground floor or a lift" is used for the search it is in and never kept with a saved one
 * (UX-MT-12, UX-SR-26; `KEPT_FILTER_KEYS` in src/domain/saved).
 */

/**
 * UX-SR-32: "Lease length": how long the renter plans to stay, in months. A home fits when the
 * shortest stay its lister asks for is no longer than this (`minimumStays` in the criteria).
 * Three years or more fits every home, so it isn't a choice: it is "Any".
 */
export const stays = [6, 12, 24] as const;
export type Stay = (typeof stays)[number];
/**
 * Q74: "Lease length" is asked as a range over the one thing a lister says, the shortest lease
 * they'll give (as Daft does). `stay` is the most: the home's shortest lease is no longer than
 * this. `minLease` is the least: it is at least this long, in months.
 */
export const leases = [6, 12, 24, 36] as const;
export type Lease = (typeof leases)[number];

/** UX-SR-29: the most places one search may name. */
export const MAX_PLACES = 5;

/** The kinds of home a renter can ask for. "Other" is a lister's answer, not a renter's. */
export const searchTypes = [
  'apartment',
  'house',
  'duplex',
  'studio',
] as const satisfies ReadonlyArray<keyof typeof propertyTypes>;
export type SearchType = (typeof searchTypes)[number];

/** UX-SR-30: bedrooms are asked from 1 to 5. As the least, "5" is five or more. */
export const MAX_BEDS = 5;
/** Bathrooms from 1 to 3. As the least, "3" is three or more. */
export const MAX_BATHS = 3;
/** UX-SR-32: the lister's own three answers; a search may ask for any of them. */
export const furnishings = [
  'furnished',
  'part_furnished',
  'unfurnished',
] as const satisfies ReadonlyArray<keyof typeof furnishing>;
export type Furnishing = (typeof furnishings)[number];
/** UX-SR-16: "Now", or "Within a month": for a renter with no date in mind. */
export const moveWhens = ['now', 'month'] as const;
export type MoveWhen = (typeof moveWhens)[number];
/**
 * UX-SR-16, UX-SR-32: what a home must have. Each is an answer its lister gave: whether pets
 * are considered (the letting's own terms), the home's parking, and the facts in
 * `src/domain/lettings/more-facts.ts`. A home fits only when its lister said so (UX-SR-23).
 */
export const musts = [
  'pets',
  'parking',
  'outdoor',
  'garden',
  'washer',
  'dryer',
  'dishwasher',
  'ensuite',
  'access',
  'fibre',
  'tour',
] as const;
export type Must = (typeof musts)[number];
/** UX-SR-16: the energy rating asked for, or better: "B" is any A or B. */
export const berBands = ['A', 'B', 'C'] as const;
export type BerBand = (typeof berBands)[number];
/** UX-SR-16, UX-SR-32: "Listed": the last 24 hours, or the last 3, 7, 14 or 30 days. */
export const LISTED_DAYS = [1, 3, 7, 14, 30] as const;
export type ListedDays = (typeof LISTED_DAYS)[number];
/**
 * UX-SR-22: the order of the results. Not a filter: it changes no home's place among the homes
 * that fit or are close, only the order inside each. "Nearest" is for a search near a road or
 * a landmark, and is "newest" anywhere else.
 */
export const orders = ['newest', 'rent', 'rent_desc', 'soonest', 'nearest'] as const;
export type SearchOrder = (typeof orders)[number];
/**
 * M113, UX-SR-29: the distance a renter may add to where a search looks, in kilometres. Round a
 * road or landmark it is how far "near" reaches (1 km by default in Dublin or a city, 3 km
 * elsewhere: places.ts). Round a town, village, district or neighbourhood it is how far past
 * the place itself: without it, "this area only".
 */
export const WITHIN_KM = [0.5, 1, 2, 3, 5, 10] as const;
export type WithinKm = (typeof WITHIN_KM)[number];

/** M57: the largest map area a search may ask for: all of Ireland and a margin around it. */
export const MAX_BBOX_KM2 = 600_000;

const round5 = (n: number) => Number(n.toFixed(5));

/** M57: a map area as its address carries it, "west,south,east,north"; null if it isn't one. */
export function readBBox(value: string | null | undefined): BBox | null {
  if (!value || value.length > 80) return null;
  const parts = value.split(',').map(Number);
  if (parts.length !== 4 || parts.some((n) => !Number.isFinite(n))) return null;
  const [minLng, minLat, maxLng, maxLat] = parts.map(round5) as [number, number, number, number];
  const box = { minLat, minLng, maxLat, maxLng };
  return sensibleBox(box) ? box : null;
}

export function writeBBox(box: BBox): string {
  return [box.minLng, box.minLat, box.maxLng, box.maxLat].map(round5).join(',');
}

/** A box with its corners the right way round, centred over Ireland, and not too big. */
function sensibleBox(box: BBox): boolean {
  if (box.minLng >= box.maxLng || box.minLat >= box.maxLat) return false;
  const centre = { lat: (box.minLat + box.maxLat) / 2, lng: (box.minLng + box.maxLng) / 2 };
  return inIreland(centre) && bboxAreaKm2(box) <= MAX_BBOX_KM2;
}

const bboxSchema = z
  .object({ minLat: z.number(), minLng: z.number(), maxLat: z.number(), maxLng: z.number() })
  .strict()
  .refine(sensibleBox)
  .transform((box) => ({
    minLat: round5(box.minLat),
    minLng: round5(box.minLng),
    maxLat: round5(box.maxLat),
    maxLng: round5(box.maxLng),
  }));

/** Euros a month: the same bounds as a letting's rent (MIN_RENT_CENTS, MAX_RENT_CENTS). */
export const MIN_SEARCH_RENT = 100;
export const MAX_SEARCH_RENT = 20_000;

const steps = (from: number, to: number, by: number): number[] =>
  Array.from({ length: (to - from) / by + 1 }, (_, i) => from + i * by);

/**
 * UX-SR-30: the rents offered to choose from, in euro a month: every €100 to €3,000, every €250
 * to €5,000, then a few above. A search may still hold any rent in its bounds (a sentence can
 * say "under €2,350"); these are only what the two lists offer.
 */
export const RENT_STEPS: readonly number[] = [
  ...steps(500, 3000, 100),
  ...steps(3250, 5000, 250),
  6000,
  7000,
  8000,
  10_000,
];

/** A place's slug, as the index writes it. */
const placeSlugSchema = z
  .string()
  .max(MAX_PLACE_SLUG)
  .transform(canonicalPlaceSlug)
  .pipe(z.string().regex(PLACE_SLUG));

export const searchFiltersSchema = z
  .object({
    /**
     * UX-SR-29: up to five places, each by its slug in Gaff's own place index (places.ts, ADR-0018). Its shape is checked here;
     * whether the index knows it is checked where the index is, on the server, and a place it
     * doesn't know is left out of the search (src/server/places).
     */
    where: z
      .preprocess(
        // One place on its own, as an older search holds it, is a list of one.
        (value) => (typeof value === 'string' ? [value] : value),
        z.array(placeSlugSchema).min(1).max(MAX_PLACES),
      )
      .transform((slugs) => [...new Set(slugs)])
      .optional(),
    /**
     * M113, UX-SR-29: the distance round the search's places. It means nothing for a county or
     * an Eircode area, and is left out where no place can use it (src/server/search).
     */
    within: z
      .number()
      .refine((km) => (WITHIN_KM as readonly number[]).includes(km))
      .optional(),
    /**
     * M57: "Search this area" on the map: the homes whose point is in this box. It takes the
     * place's role: a search has a place or a map area, never both.
     */
    box: bboxSchema.optional(),
    /**
     * UX-SR-13 (Q60): areas the renter drew on the map: the homes whose point is in any of them.
     * Like a map area, it takes the place's role: a search has a place, a map area or drawn
     * areas, and only one of the three.
     */
    shapes: shapesSchema.optional(),
    /** The least and the most rent a month, in whole euros. */
    minRent: z.number().int().min(MIN_SEARCH_RENT).max(MAX_SEARCH_RENT).optional(),
    maxRent: z.number().int().min(MIN_SEARCH_RENT).max(MAX_SEARCH_RENT).optional(),
    /** UX-SR-30: at least this many bedrooms ("5" is five or more), and at most this many. */
    beds: z.number().int().min(1).max(MAX_BEDS).optional(),
    maxBeds: z.number().int().min(1).max(MAX_BEDS).optional(),
    /** At least this many bathrooms ("3" is three or more), and at most this many. */
    baths: z.number().int().min(1).max(MAX_BATHS).optional(),
    maxBaths: z.number().int().min(1).max(MAX_BATHS).optional(),
    /**
     * UX-SR-31: the earliest and the latest day the renter can move in: "2027-01-15". A home
     * fits when the day it's free from is between them. Without an earliest, from today.
     */
    moveFrom: z.iso.date().optional(),
    moveTo: z.iso.date().optional(),
    /** Or, with no date in mind: now, or within a month. A date takes its place. */
    moveWhen: z.enum(moveWhens).optional(),
    stay: z.union(stays.map((months) => z.literal(months))).optional(),
    minLease: z.union(leases.map((months) => z.literal(months))).optional(),
    /** UX-SR-32: pets are considered. A must-have like the rest, from the letting's own terms. */
    pets: z.literal(true).optional(),
    /** Any of these kinds of home. One on its own, as an older search holds it, is a list of one. */
    type: z
      .preprocess(
        (value) => (typeof value === 'string' ? [value] : value),
        z.array(z.enum(searchTypes)).min(1).max(searchTypes.length),
      )
      .transform((asked) => searchTypes.filter((type) => asked.includes(type)))
      .optional(),
    /** UX-SR-32: any of these, as the lister answered. */
    furnishing: z
      .preprocess(
        (value) => (typeof value === 'string' ? [value] : value),
        z.array(z.enum(furnishings)).min(1).max(furnishings.length),
      )
      .transform((asked) => furnishings.filter((each) => asked.includes(each)))
      .optional(),
    parking: z.literal(true).optional(),
    /** Any outdoor space: a balcony, a patio or yard, or a garden of its own or shared. */
    outdoor: z.literal(true).optional(),
    /** A garden of its own. */
    garden: z.literal(true).optional(),
    washer: z.literal(true).optional(),
    dryer: z.literal(true).optional(),
    dishwasher: z.literal(true).optional(),
    ensuite: z.literal(true).optional(),
    /** On the ground floor, or in a building with a lift. Never kept with a saved search. */
    access: z.literal(true).optional(),
    fibre: z.literal(true).optional(),
    /** A link to a video or virtual tour. */
    tour: z.literal(true).optional(),
    ber: z.enum(berBands).optional(),
    listed: z
      .number()
      .refine((days) => (LISTED_DAYS as readonly number[]).includes(days))
      .optional(),
  })
  .strict();

export type SearchFilters = z.infer<typeof searchFiltersSchema>;
export type FilterKey = keyof SearchFilters;

/** The order filters are shown in, as chips and in the Filters sheet. */
export const filterKeys = [
  'where',
  'within',
  'box',
  'shapes',
  'minRent',
  'maxRent',
  'beds',
  'maxBeds',
  'baths',
  'maxBaths',
  'moveFrom',
  'moveTo',
  'moveWhen',
  'type',
  'furnishing',
  'pets',
  'parking',
  'outdoor',
  'garden',
  'washer',
  'dryer',
  'dishwasher',
  'ensuite',
  'access',
  'fibre',
  'tour',
  'minLease',
  'stay',
  'ber',
  'listed',
] as const satisfies readonly FilterKey[];

/**
 * UX-SR-12: the names the filters carry in a search's address. The address holds these values
 * and nothing else: never the sentence that was typed, and nothing about a person (rule 8).
 */
export const paramNames: Record<FilterKey, string> = {
  where: 'where',
  within: 'km',
  box: 'area',
  shapes: 'draw',
  minRent: 'min',
  maxRent: 'max',
  beds: 'beds',
  maxBeds: 'maxbeds',
  baths: 'baths',
  maxBaths: 'maxbaths',
  moveFrom: 'earliest',
  moveTo: 'latest',
  moveWhen: 'when',
  stay: 'stay',
  minLease: 'minlease',
  pets: 'pets',
  furnishing: 'furnishing',
  parking: 'parking',
  outdoor: 'outdoor',
  garden: 'garden',
  washer: 'washer',
  dishwasher: 'dishwasher',
  dryer: 'dryer',
  ensuite: 'ensuite',
  access: 'access',
  fibre: 'fibre',
  tour: 'tour',
  ber: 'ber',
  listed: 'new',
  type: 'type',
};

/** UX-SR-22: the order's name in a search's address. "Newest" is said by leaving it out. */
export const ORDER_PARAM = 'sort';

type Params = Record<string, string | string[] | undefined>;

const first = (value: string | string[] | undefined): string | undefined =>
  Array.isArray(value) ? value[0] : value;

const wholeNumber = (value: string | undefined): number | undefined =>
  value && /^\d{1,6}$/.test(value) ? Number(value) : undefined;

const decimal = (value: string | undefined): number | undefined =>
  value && /^\d{1,2}(?:\.\d)?$/.test(value) ? Number(value) : undefined;

/**
 * A search has places, a map area or drawn areas, and only one of them (what was drawn first,
 * then a map area); and a distance only with a place. A date to move in takes the place of
 * "now" or "within a month"; a garden of its own is outdoor space already; all three kinds of
 * furnishing ask nothing; and of each pair asked from and to (the rent, the bedrooms, the
 * bathrooms, the dates), a least above the most is left out. Whatever an address or a saved
 * search holds, the search is made whole by these rules.
 */
export function wholeSearch(filters: SearchFilters): SearchFilters {
  const whole = { ...filters };
  if (whole.shapes) delete whole.box;
  if (whole.box || whole.shapes) delete whole.where;
  if (!whole.where) delete whole.within;
  // Q74: a distance goes with one place. With several, each is searched as it is.
  if ((whole.where?.length ?? 0) > 1) delete whole.within;
  if (whole.moveFrom !== undefined || whole.moveTo !== undefined) delete whole.moveWhen;
  if (whole.garden) delete whole.outdoor;
  if (whole.furnishing?.length === furnishings.length) delete whole.furnishing;
  const pairs = [
    ['minRent', 'maxRent'],
    ['beds', 'maxBeds'],
    ['baths', 'maxBaths'],
    ['moveFrom', 'moveTo'],
    ['minLease', 'stay'],
  ] as const;
  for (const [least, most] of pairs) {
    const [low, high] = [whole[least], whole[most]];
    if (low !== undefined && high !== undefined && low > high) delete whole[least];
  }
  return whole;
}

const yes = (value: string | undefined): true | undefined => (value === 'yes' ? true : undefined);

/** A list as an address writes it, "a,b": the ones that are allowed, each checked on its own. */
const listOf = (value: string | undefined, allowed: readonly string[]): string[] | undefined =>
  value
    ?.slice(0, 120)
    .split(',')
    .filter((each) => allowed.includes(each));

/**
 * An address written before 15 December 2026 (Q73), read into today's names, so a link someone
 * kept still opens the search it was. "Exactly 2 bedrooms" is from 2 to 2; the one move-in date
 * was the day to be in by; "under a year" is six months and "a year" twelve; "furnished: no" was
 * part furnished or unfurnished. Today's names win where an address holds both.
 */
export function olderParams(params: Params): Params {
  const read = { ...params };
  const old = (name: string) => first(params[name]);
  if (old('exact') === 'yes' && read[paramNames.maxBeds] === undefined) {
    const beds = wholeNumber(old(paramNames.beds));
    // "4" was four or more, exactly or not.
    if (beds !== undefined && beds < 4) read[paramNames.maxBeds] = String(beds);
  }
  if (old('from') !== undefined && read[paramNames.moveTo] === undefined) {
    read[paramNames.moveTo] = old('from');
  }
  const stay = { under_year: '6', year: '12', longer: undefined }[old(paramNames.stay) ?? ''];
  if (old(paramNames.stay) !== undefined && !/^\d+$/.test(old(paramNames.stay)!)) {
    read[paramNames.stay] = stay;
  }
  if (read[paramNames.furnishing] === undefined) {
    const furnished = { yes: 'furnished', no: 'part_furnished,unfurnished' }[
      old('furnished') ?? ''
    ];
    if (furnished) read[paramNames.furnishing] = furnished;
  }
  return read;
}

/**
 * A search kept before 15 December 2026 (a saved search's own values), read the same way: see
 * `olderParams`. Values that mean nothing now ("3 people", "no pets") are left out.
 */
export function fromOlderSearch(kept: Record<string, unknown>): Record<string, unknown> {
  const read: Record<string, unknown> = { ...kept };
  if (kept.exactBeds === true && typeof kept.beds === 'number' && kept.beds < 4) {
    read.maxBeds ??= kept.beds;
  }
  if (typeof kept.moveIn === 'string') read.moveTo ??= kept.moveIn;
  if (typeof kept.stay === 'string') {
    const months = ({ under_year: 6, year: 12 } as Record<string, number>)[kept.stay];
    if (months) read.stay = months;
    else delete read.stay;
  }
  if (typeof kept.furnished === 'boolean') {
    read.furnishing ??= kept.furnished ? ['furnished'] : ['part_furnished', 'unfurnished'];
  }
  if (kept.pets !== true) delete read.pets;
  for (const gone of ['exactBeds', 'moveIn', 'furnished', 'people']) delete read[gone];
  return read;
}

/**
 * A search from its address. Each value is checked on its own: one that isn't allowed is left
 * out, and the rest of the search still works. Unknown names are ignored.
 */
export function filtersFromParams(given: Params): SearchFilters {
  const params = olderParams(given);
  const raw: Record<string, unknown> = {
    // Each place is checked on its own, so one that isn't a place doesn't lose the others.
    where: [
      ...new Set(
        (first(params[paramNames.where]) ?? '')
          .slice(0, MAX_PLACES * (MAX_PLACE_SLUG + 1))
          .split(',')
          .flatMap((slug) => {
            const checked = placeSlugSchema.safeParse(slug);
            return checked.success ? [checked.data] : [];
          }),
      ),
    ].slice(0, MAX_PLACES),
    within: decimal(first(params[paramNames.within])),
    box: readBBox(first(params[paramNames.box])) ?? undefined,
    shapes: readShapes(first(params[paramNames.shapes])) ?? undefined,
    minRent: wholeNumber(first(params[paramNames.minRent])),
    maxRent: wholeNumber(first(params[paramNames.maxRent])),
    beds: wholeNumber(first(params[paramNames.beds])),
    maxBeds: wholeNumber(first(params[paramNames.maxBeds])),
    baths: wholeNumber(first(params[paramNames.baths])),
    maxBaths: wholeNumber(first(params[paramNames.maxBaths])),
    moveFrom: first(params[paramNames.moveFrom]),
    moveTo: first(params[paramNames.moveTo]),
    moveWhen: first(params[paramNames.moveWhen]),
    stay: wholeNumber(first(params[paramNames.stay])),
    minLease: wholeNumber(first(params[paramNames.minLease])),
    // Each kind is checked on its own, so one that isn't a kind doesn't lose the others.
    type: listOf(first(params[paramNames.type]), searchTypes),
    furnishing: listOf(first(params[paramNames.furnishing]), furnishings),
    ber: first(params[paramNames.ber]),
    listed: wholeNumber(first(params[paramNames.listed])),
  };
  for (const must of musts) raw[must] = yes(first(params[paramNames[must]]));
  const filters: Record<string, unknown> = {};
  for (const key of filterKeys) {
    const value = raw[key];
    if (value === undefined) continue;
    const checked = searchFiltersSchema.shape[key].safeParse(value);
    if (checked.success && checked.data !== undefined) filters[key] = checked.data;
  }
  return wholeSearch(filters as SearchFilters);
}

/** One value as a search's address writes it. */
function written(key: FilterKey, filters: SearchFilters): string | undefined {
  switch (key) {
    case 'box':
      return filters.box && writeBBox(filters.box);
    case 'shapes':
      return filters.shapes && writeShapes(filters.shapes);
    case 'where':
    case 'type':
    case 'furnishing':
      return filters[key]?.join(',');
    default: {
      const value = filters[key];
      if (value === undefined) return undefined;
      return value === true ? 'yes' : String(value);
    }
  }
}

/** A search's values as its address carries them, in the order of `filterKeys`. */
export function filtersToParams(filters: SearchFilters): Array<[string, string]> {
  const safe = wholeSearch(searchFiltersSchema.parse(filters));
  const pairs: Array<[string, string]> = [];
  for (const key of filterKeys) {
    const text = written(key, safe);
    if (text !== undefined) pairs.push([paramNames[key], text]);
  }
  return pairs;
}

/** UX-SR-22: the order a search's address asks for; "newest" when it asks for none. */
export function orderFromParams(params: Params): SearchOrder {
  const asked = first(params[ORDER_PARAM]);
  return (orders as readonly string[]).includes(asked ?? '') ? (asked as SearchOrder) : 'newest';
}

/** What a search's address carries beside its filters. */
export interface SearchKeep {
  /** `rent=1`, for someone who chose renting without finishing first run. */
  rent?: boolean;
  /** UX-SR-22: the order, when it isn't newest first. */
  order?: SearchOrder;
}

/**
 * The address of a search (UX-SR-12), to share or reopen. `keep` carries the two settings that
 * aren't filters: the order of the results (UX-SR-22), and `rent=1`, for someone who chose
 * renting without finishing first run (src/domain/navigation/context.ts).
 */
export function searchHref(filters: SearchFilters, keep: SearchKeep = {}): string {
  const params = new URLSearchParams(filtersToParams(filters));
  if (keep.order && keep.order !== 'newest') params.set(ORDER_PARAM, keep.order);
  if (keep.rent) params.set('rent', '1');
  const query = params.toString();
  return query ? `/?${query}` : '/';
}

export function hasFilters(filters: SearchFilters): boolean {
  return filterKeys.some((key) => filters[key] !== undefined);
}

/** Where a search looks: a place and the distance round it, a map area, or drawn areas. */
export const whereKeys = [
  'where',
  'within',
  'box',
  'shapes',
] as const satisfies readonly FilterKey[];

/** The search says where to look. Without that, Search may open near the renter (UX-SR-28). */
export function saysWhere(filters: SearchFilters): boolean {
  return whereKeys.some((key) => filters[key] !== undefined);
}

/**
 * The search asks something of a home itself (its rent, its rooms, its terms), which a home can
 * fit or miss. A search that only says where asks nothing a home could miss.
 */
export function asksOfHomes(filters: SearchFilters): boolean {
  return filterKeys.some(
    (key) => filters[key] !== undefined && !(whereKeys as readonly FilterKey[]).includes(key),
  );
}

/** The search without one of its filters: what a chip's "Remove" leads to. */
export function without(filters: SearchFilters, key: FilterKey): SearchFilters {
  const rest = { ...filters };
  delete rest[key];
  return rest;
}

/** UX-SR-16: "within a month" of today: the same day next month, or that month's last. */
export function aMonthFrom(today: string): string {
  const [year, month, day] = today.split('-').map(Number) as [number, number, number];
  const lastDay = new Date(Date.UTC(year, month + 1, 0)).getUTCDate();
  const date = new Date(Date.UTC(year, month, Math.min(day, lastDay)));
  return date.toISOString().slice(0, 10);
}
