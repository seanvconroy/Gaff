import { z } from 'zod';
import { type propertyTypes } from '@/domain/lettings/new-letting';
import { bboxAreaKm2, inIreland, type BBox } from '@/domain/places/geo';
import { canonicalPlaceSlug, MAX_PLACE_SLUG, PLACE_SLUG } from './place-slug';
import { readShapes, shapesSchema, writeShapes } from './shapes';

/**
 * UX-SR-16, UX-MT-12: everything a search can hold, and nothing else. These are facts about a
 * home and the terms of its let: where, the rent, bedrooms and bathrooms, when it's free, how
 * long, how many people, pets, and the home's own facts (its type, its furnishing, what it has,
 * its energy rating, when it was listed). There is no field for anything about who the renter
 * is, and no free text: whatever else a sentence says has nowhere to go (rule 3).
 *
 * "Ground floor or a lift" is used for the search it is in and never kept with a saved one
 * (UX-MT-12, UX-SR-26; `KEPT_FILTER_KEYS` in src/domain/saved).
 */

export const stays = ['under_year', 'year', 'longer'] as const;
export type Stay = (typeof stays)[number];

/** The kinds of home a renter can ask for. "Other" is a lister's answer, not a renter's. */
export const searchTypes = [
  'apartment',
  'house',
  'duplex',
  'studio',
] as const satisfies ReadonlyArray<keyof typeof propertyTypes>;
export type SearchType = (typeof searchTypes)[number];

/** "4" means four or more. */
export const MAX_BEDS = 4;
/** "3" means three or more. */
export const MAX_BATHS = 3;
/** UX-SR-16: "Now", or "Within a month": for a renter with no date in mind. */
export const moveWhens = ['now', 'month'] as const;
export type MoveWhen = (typeof moveWhens)[number];
/**
 * UX-SR-16: what a home must have. Each is a fact its lister gave (the home's parking, and
 * `src/domain/lettings/more-facts.ts`), and a home fits only when its lister said so (UX-SR-23).
 */
export const musts = [
  'parking',
  'outdoor',
  'garden',
  'washer',
  'dishwasher',
  'dryer',
  'ensuite',
  'access',
  'fibre',
  'tour',
] as const;
export type Must = (typeof musts)[number];
/** UX-SR-16: the energy rating asked for, or better: "B" is any A or B. */
export const berBands = ['A', 'B', 'C'] as const;
export type BerBand = (typeof berBands)[number];
/** UX-SR-16: "Listed": today (the last 24 hours), the last 3 days, the last 7. */
export const LISTED_DAYS = [1, 3, 7] as const;
export type ListedDays = (typeof LISTED_DAYS)[number];
/**
 * UX-SR-22: the order of the results. Not a filter: it changes no home's place among the homes
 * that fit or are close, only the order inside each. "Nearest" is for a search near a road or
 * a landmark, and is "newest" anywhere else.
 */
export const orders = ['newest', 'rent', 'rent_desc', 'soonest', 'nearest'] as const;
export type SearchOrder = (typeof orders)[number];
export const MAX_PEOPLE = 10;
/**
 * M113: how far a "near" search reaches, in kilometres, when the renter changes it ("Within").
 * The default is 1 km in Dublin or a city and 3 km elsewhere (places.ts).
 */
export const WITHIN_KM = [0.5, 1, 2, 3, 5] as const;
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

export const searchFiltersSchema = z
  .object({
    /**
     * A place's slug in Gaff's own place index (places.ts, ADR-0018). Its shape is checked here;
     * whether the index knows it is checked where the index is, on the server, and a place it
     * doesn't know is left out of the search (src/server/places).
     */
    where: z
      .string()
      .max(MAX_PLACE_SLUG)
      .transform(canonicalPlaceSlug)
      .pipe(z.string().regex(PLACE_SLUG))
      .optional(),
    /**
     * M113: "Within", for a street, landmark or townland to search near. It means nothing for an
     * area, and is left out where the place isn't one to search near (src/server/search).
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
    /** At least this many bedrooms; with `exactBeds`, exactly this many ("4" is still 4 or more). */
    beds: z.number().int().min(1).max(MAX_BEDS).optional(),
    exactBeds: z.literal(true).optional(),
    /** At least this many bathrooms. */
    baths: z.number().int().min(1).max(MAX_BATHS).optional(),
    /** When the renter wants to move in: "2027-01-01". */
    moveIn: z.iso.date().optional(),
    /** Or, with no date in mind: now, or within a month. A date takes its place. */
    moveWhen: z.enum(moveWhens).optional(),
    stay: z.enum(stays).optional(),
    people: z.number().int().min(1).max(MAX_PEOPLE).optional(),
    /** True: the renter has a pet. False: they don't, which asks nothing of a home. */
    pets: z.boolean().optional(),
    /** Any of these kinds of home. One on its own, as an older search holds it, is a list of one. */
    type: z
      .preprocess(
        (value) => (typeof value === 'string' ? [value] : value),
        z.array(z.enum(searchTypes)).min(1).max(searchTypes.length),
      )
      .transform((asked) => searchTypes.filter((type) => asked.includes(type)))
      .optional(),
    /** True: furnished. False: unfurnished or part furnished. */
    furnished: z.boolean().optional(),
    parking: z.literal(true).optional(),
    /** Any outdoor space: a balcony, a patio or yard, or a garden of its own or shared. */
    outdoor: z.literal(true).optional(),
    /** A garden of its own. */
    garden: z.literal(true).optional(),
    washer: z.literal(true).optional(),
    dishwasher: z.literal(true).optional(),
    dryer: z.literal(true).optional(),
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
  'beds',
  'exactBeds',
  'baths',
  'minRent',
  'maxRent',
  'moveIn',
  'moveWhen',
  'stay',
  'people',
  'pets',
  'type',
  'furnished',
  'parking',
  'outdoor',
  'garden',
  'washer',
  'dishwasher',
  'dryer',
  'ensuite',
  'access',
  'fibre',
  'tour',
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
  exactBeds: 'exact',
  baths: 'baths',
  moveIn: 'from',
  moveWhen: 'when',
  stay: 'stay',
  people: 'people',
  pets: 'pets',
  furnished: 'furnished',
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
 * A search has a place, a map area or drawn areas, and only one of them (what was drawn first,
 * then a map area); and "Within" only with a place. "Exactly" needs a number of bedrooms; a
 * move-in date takes the place of "now" or "within a month"; a garden of its own is outdoor
 * space already; and a least rent above the most is left out. Whatever an address or a saved
 * search holds, the search is made whole by these rules.
 */
export function wholeSearch(filters: SearchFilters): SearchFilters {
  const whole = { ...filters };
  if (whole.shapes) delete whole.box;
  if (whole.box || whole.shapes) delete whole.where;
  if (!whole.where) delete whole.within;
  if (whole.beds === undefined) delete whole.exactBeds;
  if (whole.moveIn !== undefined) delete whole.moveWhen;
  if (whole.garden) delete whole.outdoor;
  if (whole.minRent !== undefined && whole.maxRent !== undefined && whole.minRent > whole.maxRent) {
    delete whole.minRent;
  }
  return whole;
}

const yes = (value: string | undefined): true | undefined => (value === 'yes' ? true : undefined);
const yesNo = (value: string | undefined): boolean | undefined =>
  ({ yes: true, no: false })[value ?? ''];

/**
 * A search from its address. Each value is checked on its own: one that isn't allowed is left
 * out, and the rest of the search still works. Unknown names are ignored.
 */
export function filtersFromParams(params: Params): SearchFilters {
  const raw: Record<string, unknown> = {
    where: first(params[paramNames.where]),
    within: decimal(first(params[paramNames.within])),
    box: readBBox(first(params[paramNames.box])) ?? undefined,
    shapes: readShapes(first(params[paramNames.shapes])) ?? undefined,
    minRent: wholeNumber(first(params[paramNames.minRent])),
    maxRent: wholeNumber(first(params[paramNames.maxRent])),
    beds: wholeNumber(first(params[paramNames.beds])),
    exactBeds: yes(first(params[paramNames.exactBeds])),
    baths: wholeNumber(first(params[paramNames.baths])),
    moveIn: first(params[paramNames.moveIn]),
    moveWhen: first(params[paramNames.moveWhen]),
    stay: first(params[paramNames.stay]),
    people: wholeNumber(first(params[paramNames.people])),
    pets: yesNo(first(params[paramNames.pets])),
    // Each kind is checked on its own, so one that isn't a kind doesn't lose the others.
    type: first(params[paramNames.type])
      ?.slice(0, 80)
      .split(',')
      .filter((kind) => (searchTypes as readonly string[]).includes(kind)),
    furnished: yesNo(first(params[paramNames.furnished])),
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
    case 'type':
      return filters.type?.join(',');
    case 'pets':
    case 'furnished': {
      const value = filters[key];
      return value === undefined ? undefined : value ? 'yes' : 'no';
    }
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
