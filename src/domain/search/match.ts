import type { Criteria } from '@/domain/criteria/criteria';
import type { MoreFacts } from '@/domain/lettings/more-facts';
import type { furnishing, parkingOptions, propertyTypes } from '@/domain/lettings/new-letting';
import { inBBox } from '@/domain/places/geo';
import { normalise } from '@/domain/places/normalise';
import { irishToday } from '@/lib/format';
import {
  aMonthFrom,
  type BerBand,
  berBands,
  type Furnishing,
  type Lease,
  type MoveWhen,
  type Must,
  musts,
  type SearchFilters,
  type SearchType,
} from './filters';
import {
  addressWordsOf,
  type Gazetteer,
  type HomeAddress,
  placeHasHome,
  searchPlaces,
} from './places';
import { inShapes } from './shapes';

/**
 * UX-SR-7, UX-SR-16, UX-MT-14, UX-MT-15: which homes fit a search. It reads a home's own facts
 * and the terms its lister set (the four fixed criteria) against what the renter asked, and
 * nothing else (a home's point, for a map area or a "near" search, is a fact about the home). It
 * ranks homes for a renter, never renters for anyone: nothing about who is searching
 * reaches an operator, and no operator can pay for position (rule 1, rule 3).
 *
 * Homes that fit everything come first, newest first. Homes that miss on one point follow, each
 * with that point, newest first. "Where" isn't a point a home can be close on: a home somewhere
 * else isn't close to what was asked. Nor is "Listed": a home listed earlier isn't new.
 *
 * Q87, Q88: close means close (`farOff`). A home is a close match on its one miss only when the
 * miss is small (its rent within a tenth of what was asked, one room fewer, free within thirty
 * days of the day asked) or the home simply doesn't say. A home at €2,600 isn't close to a
 * search for up to €900, nor a home that says "no pets" to one that asks for pets: neither is
 * shown. So a close match needs no word of explanation on its card, and has none.
 *
 * UX-SR-23: a home fits a fact asked for only when its lister said it has it. One that doesn't
 * say is never hidden for that alone: it misses on that point, and says so.
 */

/**
 * The facts a lister may give that a search can ask for (`more-facts.ts`). A missing one was
 * never given. `tour`: the home has a link to a video or virtual tour.
 */
export type SearchFacts = Pick<
  MoreFacts,
  'outdoorSpace' | 'appliances' | 'ensuites' | 'floor' | 'lift' | 'broadband'
> & {
  tour: boolean;
  listing?: Pick<
    NonNullable<MoreFacts['listing']>,
    'street' | 'bikeStorage' | 'stepFree' | 'gardenPatio' | 'balcony' | 'pets' | 'smoking'
  >;
};

/** What search reads of a home's more facts. */
export function searchFactsOf(more: MoreFacts): SearchFacts {
  const listing = more.listing;
  return {
    ...(listing && {
      listing: {
        street: listing.street,
        bikeStorage: listing.bikeStorage,
        stepFree: listing.stepFree,
        gardenPatio: listing.gardenPatio,
        balcony: listing.balcony,
        pets: listing.pets,
        smoking: listing.smoking,
      },
    }),
    ...(more.outdoorSpace !== undefined ? { outdoorSpace: more.outdoorSpace } : {}),
    ...(more.appliances !== undefined ? { appliances: more.appliances } : {}),
    ...(more.ensuites !== undefined ? { ensuites: more.ensuites } : {}),
    ...(more.floor !== undefined ? { floor: more.floor } : {}),
    ...(more.lift !== undefined ? { lift: more.lift } : {}),
    ...(more.broadband !== undefined ? { broadband: more.broadband } : {}),
    tour: more.tourUrl !== undefined,
  };
}

/** What a search reads of a live home: its facts and its letting's terms. */
export interface SearchableHome extends HomeAddress {
  id: string;
  rentCents: number;
  /** "2026-12-01". */
  availableFrom: string;
  propertyType: keyof typeof propertyTypes | string;
  bedrooms: number;
  /** Null: not said. */
  bathrooms: number | null;
  furnished: keyof typeof furnishing | string | null;
  parking: keyof typeof parkingOptions | string | null;
  /** "B2", "exempt". Null: not said (a home on Gaff always has one). */
  berRating: string | null;
  facts: SearchFacts;
  criteria: Criteria | null;
  /** Q84: what its lister wrote of it, which keywords are looked for in. Missing: nothing. */
  description?: string | null;
  /** When it went live: newest first. */
  liveAt: Date;
}

/** A fact asked for that isn't the home's parking or its pets answer, which say more of themselves. */
export type FactPoint = Exclude<Must, 'parking' | 'pets'>;

/** The one point a home misses on, with what the home offers and what was asked. */
export type Miss =
  | { point: 'minRent'; rentCents: number; asked: number }
  | { point: 'maxRent'; rentCents: number; asked: number }
  | { point: 'beds'; bedrooms: number; asked: number }
  | { point: 'baths'; bathrooms: number | null; asked: number }
  /** Free later than the latest day asked for. */
  | { point: 'moveIn'; availableFrom: string; asked: string }
  /** UX-SR-31: free earlier than the earliest day asked for. */
  | { point: 'moveFrom'; availableFrom: string; asked: string }
  | { point: 'moveInBy'; moveInBy: string; asked: string }
  | { point: 'moveWhen'; availableFrom: string; asked: MoveWhen }
  /** `least`: what was asked is the least lease, and the home's is shorter, or isn't said. */
  | { point: 'lease'; minStayMonths: number | null; asked: Lease; least?: true }
  | { point: 'pets' }
  | { point: 'furnishing'; furnished: string | null; asked: Furnishing[] }
  | { point: 'parking'; parking: string | null }
  | { point: 'type'; propertyType: string; asked: SearchType[] }
  /** `said`: the lister said the home doesn't have it. Otherwise the home doesn't say. */
  | { point: FactPoint; said: boolean }
  | { point: 'ber'; berRating: string | null; asked: BerBand }
  /** Q84: the keywords asked for that the home's description and address don't say. */
  | { point: 'keywords'; missing: string[] };

export type MissPoint = Miss['point'];

/** Q87: how far past the rent asked a home may be and still be close: a tenth, as a share of ten. */
export const CLOSE_RENT_TENTHS = 1;
/** Q87: how many rooms fewer than asked a home may have and still be close. */
export const CLOSE_ROOMS_FEWER = 1;
/** Q88: how many days past the day asked a home's own day may be and still be close. */
export const CLOSE_DAYS = 30;

/** A day this many days after (or, with a minus, before) another: "2027-01-15". */
export function daysFrom(day: string, days: number): string {
  return new Date(Date.parse(`${day}T12:00:00Z`) + days * 86_400_000).toISOString().slice(0, 10);
}

/**
 * Q87, Q88: a miss that leaves the home no close match. A close match is shown with no word of
 * what it misses (Q88), so it has to be one in fact. A home is close on its one miss only when:
 *
 * - the miss has a size, and is small: the rent within a tenth of what was asked, one bedroom
 *   or bathroom fewer, or free within thirty days of the day asked; or
 * - the home simply doesn't say (UX-SR-23): it may well have what was asked.
 *
 * A home whose lister has said otherwise is far off, however good it is: no pets, no parking,
 * another type of home, another furnishing, a lower energy rating, a lease that doesn't suit.
 * `today` is today in Ireland, for "Now" and "Within a month".
 */
export function farOff(miss: Miss, today: string): boolean {
  switch (miss.point) {
    case 'maxRent':
      return miss.rentCents * 10 > miss.asked * 100 * (10 + CLOSE_RENT_TENTHS);
    case 'minRent':
      return miss.rentCents * 10 < miss.asked * 100 * (10 - CLOSE_RENT_TENTHS);
    case 'beds':
      return miss.bedrooms < miss.asked - CLOSE_ROOMS_FEWER;
    case 'baths':
      return miss.bathrooms !== null && miss.bathrooms < miss.asked - CLOSE_ROOMS_FEWER;
    case 'moveIn':
      return miss.availableFrom > daysFrom(miss.asked, CLOSE_DAYS);
    case 'moveWhen':
      return (
        miss.availableFrom > daysFrom(miss.asked === 'now' ? today : aMonthFrom(today), CLOSE_DAYS)
      );
    case 'moveInBy':
      return miss.moveInBy < daysFrom(miss.asked, -CLOSE_DAYS);
    // Free before the renter can come, with a lister who hasn't said how long they'd wait.
    case 'moveFrom':
      return false;
    case 'lease':
      return Boolean(miss.minStayMonths);
    case 'furnishing':
      return miss.furnished !== null;
    case 'parking':
      return miss.parking !== null;
    case 'ber':
      return miss.berRating !== null;
    case 'pets':
    case 'type':
      return true;
    // The description doesn't say the word, which isn't the home saying no.
    case 'keywords':
      return false;
    default:
      // A fact asked for: far off only when the lister said the home hasn't it.
      return miss.said;
  }
}

/** What a home says of a fact: it has it, it hasn't, or it doesn't say. */
export type Said = 'yes' | 'no' | 'not_said';

const includes = (list: readonly string[] | undefined, item: string): Said =>
  list === undefined ? 'not_said' : list.includes(item) ? 'yes' : 'no';

/** UX-SR-23: what a home says of each fact a search can ask for. */
export function saysOf(home: SearchableHome, fact: FactPoint): Said {
  const { outdoorSpace, appliances, ensuites, floor, lift, broadband, tour } = home.facts;
  const { listing } = home.facts;
  switch (fact) {
    case 'bikeStorage':
    case 'stepFree':
      return listing?.[fact] ? 'yes' : 'not_said';
    case 'smoking':
      return listing?.smoking ? 'yes' : listing?.smoking === false ? 'no' : 'not_said';
    case 'lift':
      return lift === undefined ? 'not_said' : lift ? 'yes' : 'no';
    case 'broadband':
      return broadband ? 'yes' : 'not_said';
    case 'gardenPatio':
      if (
        listing?.gardenPatio ||
        outdoorSpace === 'garden' ||
        outdoorSpace === 'shared_garden' ||
        outdoorSpace === 'patio'
      )
        return 'yes';
      return outdoorSpace === undefined ? 'not_said' : 'no';
    case 'balcony':
      if (listing?.balcony || outdoorSpace === 'balcony') return 'yes';
      return outdoorSpace === undefined ? 'not_said' : 'no';
    case 'outdoor':
      if (listing?.gardenPatio || listing?.balcony) return 'yes';
      return outdoorSpace === undefined ? 'not_said' : outdoorSpace === 'none' ? 'no' : 'yes';
    case 'garden':
      return outdoorSpace === undefined ? 'not_said' : outdoorSpace === 'garden' ? 'yes' : 'no';
    case 'washer':
      return includes(appliances, 'washing_machine');
    case 'dishwasher':
      return includes(appliances, 'dishwasher');
    case 'dryer':
      return includes(appliances, 'dryer');
    case 'ensuite':
      return ensuites === undefined ? 'not_said' : 'yes';
    case 'access':
      // On the ground floor, or with a lift. Upstairs with no lift said: it doesn't say.
      if (floor === 0 || lift === true) return 'yes';
      return floor !== undefined && lift === false ? 'no' : 'not_said';
    case 'fibre':
      return broadband === undefined ? 'not_said' : broadband === 'fibre' ? 'yes' : 'no';
    case 'tour':
      return tour ? 'yes' : 'no';
  }
}

/**
 * Q84: the words keywords are looked for in: the home's description and its address, as
 * `normalise` writes them, with a space at each end so a whole word can be found.
 */
export function keywordTextOf(
  home: Pick<SearchableHome, 'description' | 'addressLine1' | 'addressLine2' | 'area'>,
): string {
  return ` ${normalise(home.description ?? '')} ${addressWordsOf(home)} `;
}

/** Q84: the keywords a home doesn't say. A keyword is found as whole words, in its order. */
export function keywordsMissing(
  home: Pick<SearchableHome, 'description' | 'addressLine1' | 'addressLine2' | 'area'>,
  keywords: readonly string[],
): string[] {
  const text = keywordTextOf(home);
  return keywords.filter((keyword) => !text.includes(` ${keyword} `));
}

/** "B" is any A or B: the bands at or above the one asked. */
export function berFits(berRating: string | null, asked: BerBand): boolean {
  if (!berRating) return false;
  const band = berRating.charAt(0);
  return berBands.slice(0, berBands.indexOf(asked) + 1).some((letter) => letter === band);
}

/**
 * UX-SR-31: the days a search asks a home to be free between, from what it holds and today in
 * Ireland. An earliest day that has come is today; "now" is free today, and "within a month" by
 * a month from today. Null: the search doesn't ask when.
 */
export function moveWindow(
  filters: Pick<SearchFilters, 'moveFrom' | 'moveTo' | 'moveWhen'>,
  today: string,
): { from: string | null; to: string | null } | null {
  const { moveFrom, moveTo, moveWhen } = filters;
  if (moveFrom === undefined && moveTo === undefined && moveWhen === undefined) return null;
  const dated = moveFrom !== undefined || moveTo !== undefined;
  return {
    from: moveFrom !== undefined && moveFrom > today ? moveFrom : null,
    to: dated ? (moveTo ?? null) : moveWhen === 'now' ? today : aMonthFrom(today),
  };
}

/**
 * Every point on which a home misses what was asked. Empty: it fits. `now` is for "Now" and
 * "Within a month", which are counted from today in Ireland.
 */
export function missesOf(
  home: SearchableHome,
  filters: SearchFilters,
  now: Date = new Date(),
): Miss[] {
  const misses: Miss[] = [];
  if (filters.minRent !== undefined && home.rentCents < filters.minRent * 100) {
    misses.push({ point: 'minRent', rentCents: home.rentCents, asked: filters.minRent });
  }
  if (filters.maxRent !== undefined && home.rentCents > filters.maxRent * 100) {
    misses.push({ point: 'maxRent', rentCents: home.rentCents, asked: filters.maxRent });
  }
  if (filters.beds !== undefined && home.bedrooms < filters.beds) {
    misses.push({ point: 'beds', bedrooms: home.bedrooms, asked: filters.beds });
  }
  // A home that doesn't say how many bathrooms it has can't be said to fit (UX-SR-23).
  if (filters.baths !== undefined && (home.bathrooms === null || home.bathrooms < filters.baths)) {
    misses.push({ point: 'baths', bathrooms: home.bathrooms, asked: filters.baths });
  }
  // UX-SR-31: one point, when the home is free, whichever side of what was asked it is on.
  const today = irishToday(now);
  const moving = moveWindow(filters, today);
  if (moving) {
    const dated = filters.moveFrom !== undefined || filters.moveTo !== undefined;
    if (moving.to !== null && home.availableFrom > moving.to) {
      misses.push(
        dated
          ? { point: 'moveIn', availableFrom: home.availableFrom, asked: moving.to }
          : { point: 'moveWhen', availableFrom: home.availableFrom, asked: filters.moveWhen! },
      );
    } else {
      const by = home.criteria?.moveInBy;
      const early = moving.from !== null && home.availableFrom < moving.from;
      if (early && !by) {
        // Free before the renter can come, and its lister hasn't said how long it would wait.
        misses.push({ point: 'moveFrom', availableFrom: home.availableFrom, asked: moving.from! });
      } else if (by && by < (moving.from ?? today)) {
        // The lister wants someone in before the renter can come.
        misses.push({ point: 'moveInBy', moveInBy: by, asked: moving.from ?? today });
      }
      // Free before the renter's earliest day, with a lister who takes someone moving in on or
      // after it ("move in by" that day or later): it fits.
    }
  }
  // Q75: the lease, as a range over the shortest one the lister gives. One point either way.
  const lease = home.criteria?.minStayMonths;
  if (filters.maxLease !== undefined && lease && lease > filters.maxLease) {
    misses.push({ point: 'lease', minStayMonths: lease, asked: filters.maxLease });
  } else if (filters.minLease !== undefined && (!lease || lease < filters.minLease)) {
    // A home that doesn't say its shortest lease can't be said to give this one (UX-SR-23).
    misses.push({
      point: 'lease',
      minStayMonths: lease ?? null,
      asked: filters.minLease,
      least: true,
    });
  }
  // Assistance dogs are never pets (rule 3): "Pets allowed" asks only about pets.
  if (
    filters.pets === true &&
    (home.criteria?.noPets || (home.facts.listing && !home.facts.listing.pets))
  )
    misses.push({ point: 'pets' });
  if (filters.type !== undefined && !filters.type.some((type) => type === home.propertyType)) {
    misses.push({ point: 'type', propertyType: home.propertyType, asked: filters.type });
  }
  if (
    filters.furnishing !== undefined &&
    !filters.furnishing.some((each) => each === home.furnished)
  ) {
    misses.push({ point: 'furnishing', furnished: home.furnished, asked: filters.furnishing });
  }
  if (filters.parking && home.parking !== 'space' && home.parking !== 'street') {
    misses.push({ point: 'parking', parking: home.parking });
  }
  for (const must of musts) {
    if (must === 'parking' || must === 'pets' || !filters[must]) continue;
    const said = saysOf(home, must);
    if (said !== 'yes') misses.push({ point: must, said: said === 'no' });
  }
  if (filters.keywords !== undefined) {
    const missing = keywordsMissing(home, filters.keywords);
    if (missing.length > 0) misses.push({ point: 'keywords', missing });
  }
  if (filters.ber !== undefined && !berFits(home.berRating, filters.ber)) {
    misses.push({ point: 'ber', berRating: home.berRating, asked: filters.ber });
  }
  return misses;
}

/** UX-SR-16: "Listed": the home went live within this many days of now. */
export function listedWithin(liveAt: Date, days: number, now: Date): boolean {
  return liveAt.getTime() > listedSince(days, now).getTime();
}

/** The moment "Listed" counts from. */
export function listedSince(days: number, now: Date): Date {
  return new Date(now.getTime() - days * 86_400_000);
}

export interface SearchResults<H extends SearchableHome> {
  /** Homes that fit everything asked, newest first. */
  fits: H[];
  /** Homes that miss on one point, and not by far (`farOff`), newest first, each with the point. */
  close: Array<{ home: H; miss: Miss }>;
}

const newestFirst = (a: SearchableHome, b: SearchableHome): number =>
  b.liveAt.getTime() - a.liveAt.getTime() || a.id.localeCompare(b.id);

/**
 * UX-SR-7: the homes for a search. With no filters, every home fits: the first screen shows all
 * of them, newest first (UX-SR-2). `g` holds the search's place (src/server/places); a place it
 * doesn't know finds no homes, as a search of nowhere should.
 */
export function searchHomes<H extends SearchableHome>(
  homes: readonly H[],
  filters: SearchFilters,
  g: Gazetteer,
  now: Date = new Date(),
): SearchResults<H> {
  // UX-SR-29: a home is where the search looks when it is in any of its places.
  const places = filters.where ? searchPlaces(filters.where, g, filters.within) : [];
  if (filters.where && places.length === 0) return { fits: [], close: [] };
  const fits: H[] = [];
  const close: Array<{ home: H; miss: Miss }> = [];
  const today = irishToday(now);
  for (const home of [...homes].sort(newestFirst)) {
    if (places.length > 0 && !places.some((place) => placeHasHome(place, home))) continue;
    // M57: a map area holds the homes whose pin is in it. A home without one can't be in it.
    if (filters.box && !(home.point && inBBox(home.point, filters.box))) continue;
    // UX-SR-13: drawn areas hold the homes whose pin is in any of them, by the same rule.
    if (filters.shapes && !(home.point && inShapes(home.point, filters.shapes))) continue;
    // UX-SR-16: a home listed earlier than was asked isn't close to "new".
    if (filters.listed !== undefined && !listedWithin(home.liveAt, filters.listed, now)) continue;
    const misses = missesOf(home, filters, now);
    if (misses.length === 0) fits.push(home);
    else if (misses.length === 1 && !farOff(misses[0]!, today)) {
      close.push({ home, miss: misses[0]! });
    }
  }
  return { fits, close };
}
