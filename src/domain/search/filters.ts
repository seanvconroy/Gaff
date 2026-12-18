import { z } from 'zod';
import { type furnishing, type propertyTypes } from '@/domain/lettings/new-letting';
import { bboxAreaKm2, inIreland, type BBox } from '@/domain/places/geo';
import { normalise } from '@/domain/places/normalise';
import { canonicalPlaceSlug, MAX_PLACE_SLUG, PLACE_SLUG } from './place-slug';
import { readShapes, shapesSchema, writeShapes } from './shapes';

/**
 * UX-SR-16, UX-MT-12: everything a search can hold, and nothing else. These are facts about a
 * home and the terms of its let: where, the rent, bedrooms and bathrooms, when it's free, how
 * long a stay it asks for, whether pets are considered, and the home's own facts (its type, its
 * furnishing, what it has, its energy rating, when it was listed). There is no field for
 * anything about who the renter is: whatever else a sentence typed in the search box says has
 * nowhere to go (rule 3). The one thing a renter types that is kept as typed is a keyword
 * (Q84): a word or a phrase looked for in what a home's lister wrote of it.
 *
 * UX-SR-29 to UX-SR-32 (Q74, Q75, December 2026): a search may name up to five places, with a
 * distance round a single one; the rent is asked from and to, the bedrooms and bathrooms as a
 * least; moving in is asked between two dates; the lease as a range; furnishing is the
 * lister's own three answers. "How many people" and "Exactly this many" are gone, and an
 * address or a saved search that still holds an older value is read into today's
 * (`olderParams`, `fromOlderSearch`).
 *
 * "Ground floor or a lift" is used for the search it is in and never kept with a saved one
 * (UX-MT-12, UX-SR-26; `KEPT_FILTER_KEYS` in src/domain/saved).
 */

/**
 * Q75: "Lease length" is asked as a range, Min and Max, over the one thing a lister says: the
 * shortest lease they'll give, in months (`minimumStays` in the criteria), in the lengths Daft
 * asks it in (Q84): 3, 6 and 9 months, and 1, 2 and 3 years.
 * `minLease`: the home's shortest lease is at least this long. `maxLease`: it is no longer than
 * this, so a home that asks for no shortest lease fits.
 */
export const leases = [3, 6, 9, 12, 24, 36] as const;
export type Lease = (typeof leases)[number];

/**
 * Q84: keywords. A word or a phrase ("garage", "short term") that a home's description or its
 * address must say, whole word for whole word, in any case. Each is kept as `normalise` writes
 * it: lower case, no fadas, single spaces. A home that doesn't say one misses on that point,
 * and is shown as close like any other (UX-SR-23).
 */
export const MAX_KEYWORDS = 5;
export const MAX_KEYWORD_LENGTH = 40;
const keywordSchema = z
  .string()
  .max(MAX_KEYWORD_LENGTH * 2)
  .transform(normalise)
  .pipe(z.string().min(2).max(MAX_KEYWORD_LENGTH));

/** What was typed in "Keywords", as the keywords it holds: parted by commas, each checked. */
export function keywordsOf(typed: string): string[] {
  const found: string[] = [];
  for (const part of typed.slice(0, MAX_KEYWORDS * MAX_KEYWORD_LENGTH * 3).split(',')) {
    const checked = keywordSchema.safeParse(part);
    if (checked.success && !found.includes(checked.data)) found.push(checked.data);
  }
  return found.slice(0, MAX_KEYWORDS);
}

/**
 * Q87: a search looks in one place, as Rightmove, Zoopla and Airbnb have it, with a distance
 * round it for the places next door. It could name five until 16 December 2026 (UX-SR-29). A
 * search is still kept as a list of places, of one, so nothing kept before needs rewriting: an
 * address or a saved search that names several is read as its first.
 */
export const MAX_PLACES = 1;

/** The kinds of home a renter can ask for. "Other" is a lister's answer, not a renter's. */
export const searchTypes = ['apartment', 'studio', 'house'] as const satisfies ReadonlyArray<
  keyof typeof propertyTypes
>;
export type SearchType = (typeof searchTypes)[number];

/** Q75: bedrooms are asked as a least, from 1 to 5: "5" is five or more. */
export const MAX_BEDS = 5;
/** Bathrooms as a least, from 1 to 3: "3" is three or more. */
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
  'bikeStorage',
  'broadband',
  'lift',
  'stepFree',
  'gardenPatio',
  'balcony',
  'smoking',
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
     * Q87: the search's place, by its slug in Gaff's own place index (places.ts, ADR-0018), as a
     * list of one (`MAX_PLACES`). Its shape is checked here; whether the index knows it is
     * checked where the index is, on the server, and a place it doesn't know is left out of the
     * search (src/server/places).
     */
    where: z
      .preprocess(
        // One place on its own, as an older search holds it, is a list of one; several, as a
        // search could name until Q87, are read as the first.
        (value) =>
          typeof value === 'string'
            ? [value]
            : Array.isArray(value)
              ? value.slice(0, MAX_PLACES)
              : value,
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
    /** At least this many bedrooms: "5" is five or more. */
    beds: z.number().int().min(1).max(MAX_BEDS).optional(),
    /** At least this many bathrooms: "3" is three or more. */
    baths: z.number().int().min(1).max(MAX_BATHS).optional(),
    /**
     * UX-SR-31: the earliest and the latest day the renter can move in: "2027-01-15". A home
     * fits when the day it's free from is between them. Without an earliest, from today.
     */
    moveFrom: z.iso.date().optional(),
    moveTo: z.iso.date().optional(),
    /** Or, with no date in mind: now, or within a month. A date takes its place. */
    moveWhen: z.enum(moveWhens).optional(),
    minLease: z.union(leases.map((months) => z.literal(months))).optional(),
    maxLease: z.union(leases.map((months) => z.literal(months))).optional(),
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
    bikeStorage: z.literal(true).optional(),
    broadband: z.literal(true).optional(),
    lift: z.literal(true).optional(),
    stepFree: z.literal(true).optional(),
    gardenPatio: z.literal(true).optional(),
    balcony: z.literal(true).optional(),
    smoking: z.literal(true).optional(),

    /** Q84: every one of these is said in the home's description or its address. */
    keywords: z
      .array(keywordSchema)
      .min(1)
      .max(MAX_KEYWORDS)
      .transform((words) => [...new Set(words)])
      .optional(),
    ber: z.enum(berBands).optional(),
    listed: z
      .number()
      .refine((days) => (LISTED_DAYS as readonly number[]).includes(days))
      .optional(),
  })
  .strict();

export type SearchFilters = z.infer<typeof searchFiltersSchema>;
export type FilterKey = keyof SearchFilters;

/**
 * The order filters are shown in, as chips and in the Filters sheet (UX-SR-42, Q78): what a home must be (its
 * rent, rooms, type and furnishing), then whether it can be got in time (moving in, when it was
 * listed, the lease), then what it is like (its features and energy rating).
 */
export const filterKeys = [
  'where',
  'within',
  'box',
  'shapes',
  'minRent',
  'maxRent',
  'beds',
  'baths',
  'type',
  'furnishing',
  'moveFrom',
  'moveTo',
  'moveWhen',
  'listed',
  'minLease',
  'maxLease',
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
  'bikeStorage',
  'broadband',
  'lift',
  'stepFree',
  'gardenPatio',
  'balcony',
  'smoking',

  'keywords',
  'ber',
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
  baths: 'baths',
  moveFrom: 'earliest',
  moveTo: 'latest',
  moveWhen: 'when',
  minLease: 'minlease',
  maxLease: 'maxlease',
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
  bikeStorage: 'bikestorage',
  broadband: 'broadband',
  lift: 'lift',
  stepFree: 'stepfree',
  gardenPatio: 'gardenpatio',
  balcony: 'balcony',
  smoking: 'smoking',

  keywords: 'kw',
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
  if (whole.moveFrom !== undefined || whole.moveTo !== undefined) delete whole.moveWhen;
  if (whole.garden || whole.gardenPatio || whole.balcony) delete whole.outdoor;
  if (whole.garden) delete whole.gardenPatio;
  if (whole.fibre) delete whole.broadband;
  if (whole.lift) delete whole.access;
  if (whole.furnishing?.length === furnishings.length) delete whole.furnishing;
  const pairs = [
    ['minRent', 'maxRent'],
    ['moveFrom', 'moveTo'],
    ['minLease', 'maxLease'],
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
 * An address written before 16 December 2026 (Q74, Q75), read into today's names, so a link
 * someone kept still opens the search it was, or the nearest search there is now. The one
 * move-in date was the day to be in by; a stay of "under a year", "a year" or so many months is
 * the longest shortest-lease a home may ask for; "furnished: no" was part furnished or
 * unfurnished; a duplex is an apartment. "Exactly" and the most bedrooms or bathrooms are gone:
 * the number asked for is the least. Today's names win where an address holds both.
 */
export function olderParams(params: Params): Params {
  const read = { ...params };
  const old = (name: string) => first(params[name]);
  if (old('from') !== undefined && read[paramNames.moveTo] === undefined) {
    read[paramNames.moveTo] = old('from');
  }
  if (old('stay') !== undefined && read[paramNames.maxLease] === undefined) {
    const months = { under_year: '6', year: '12' }[old('stay')!];
    read[paramNames.maxLease] = months ?? (/^\d+$/.test(old('stay')!) ? old('stay') : undefined);
  }
  if (read[paramNames.furnishing] === undefined) {
    const furnished = { yes: 'furnished', no: 'part_furnished,unfurnished' }[
      old('furnished') ?? ''
    ];
    if (furnished) read[paramNames.furnishing] = furnished;
  }
  const type = old(paramNames.type);
  if (type?.includes('duplex')) read[paramNames.type] = type.replace(/\bduplex\b/g, 'apartment');
  return read;
}

/**
 * A search kept before 16 December 2026 (a saved search's own values), read the same way: see
 * `olderParams`. Values that mean nothing now ("3 people", "no pets", "exactly") are left out.
 */
export function fromOlderSearch(kept: Record<string, unknown>): Record<string, unknown> {
  const read: Record<string, unknown> = { ...kept };
  if (typeof kept.moveIn === 'string') read.moveTo ??= kept.moveIn;
  if (kept.stay !== undefined) {
    const months =
      typeof kept.stay === 'string'
        ? ({ under_year: 6, year: 12 } as Record<string, number>)[kept.stay]
        : kept.stay;
    if (months !== undefined) read.maxLease ??= months;
  }
  if (typeof kept.furnished === 'boolean') {
    read.furnishing ??= kept.furnished ? ['furnished'] : ['part_furnished', 'unfurnished'];
  }
  if (kept.pets !== true) delete read.pets;
  const types = typeof kept.type === 'string' ? [kept.type] : kept.type;
  if (Array.isArray(types) && types.includes('duplex')) {
    read.type = [...new Set(types.map((type) => (type === 'duplex' ? 'apartment' : type)))];
  }
  const gone = ['exactBeds', 'maxBeds', 'maxBaths', 'moveIn', 'stay', 'furnished', 'people'];
  for (const key of gone) delete read[key];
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
    baths: wholeNumber(first(params[paramNames.baths])),
    moveFrom: first(params[paramNames.moveFrom]),
    moveTo: first(params[paramNames.moveTo]),
    moveWhen: first(params[paramNames.moveWhen]),
    minLease: wholeNumber(first(params[paramNames.minLease])),
    maxLease: wholeNumber(first(params[paramNames.maxLease])),
    // Each kind is checked on its own, so one that isn't a kind doesn't lose the others.
    type: listOf(first(params[paramNames.type]), searchTypes),
    furnishing: listOf(first(params[paramNames.furnishing]), furnishings),
    keywords: keywordsOf(first(params[paramNames.keywords]) ?? ''),
    ber: first(params[paramNames.ber]),
    listed: wholeNumber(first(params[paramNames.listed])),
  };
  for (const must of musts) raw[must] = yes(first(params[paramNames[must]]));
  const filters: Record<string, unknown> = {};
  for (const key of filterKeys) {
    const value = raw[key];
    if (value === undefined || (Array.isArray(value) && value.length === 0)) continue;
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
    case 'keywords':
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
  /** Presentation only. Never part of matching, pin queries or a saved search. */
  map?: boolean;
  /** `rent=1`, for someone who chose renting without finishing first run. */
  rent?: boolean;
  /** UX-SR-22: the order, when it isn't newest first. */
  order?: SearchOrder;
}

/**
 * The address of a search (UX-SR-12), to share or reopen. `keep` carries the settings that
 * aren't filters: the view, the order of the results (UX-SR-22), and `rent=1`, for someone who chose
 * renting without finishing first run (src/domain/navigation/context.ts).
 */
export function searchHref(filters: SearchFilters, keep: SearchKeep = {}): string {
  const params = new URLSearchParams(filtersToParams(filters));
  if (keep.order && keep.order !== 'newest') params.set(ORDER_PARAM, keep.order);
  if (keep.map) params.set('view', 'map');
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
