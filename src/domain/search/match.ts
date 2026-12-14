import type { Criteria } from '@/domain/criteria/criteria';
import type { MoreFacts } from '@/domain/lettings/more-facts';
import type { furnishing, parkingOptions, propertyTypes } from '@/domain/lettings/new-letting';
import { inBBox } from '@/domain/places/geo';
import { irishToday } from '@/lib/format';
import {
  aMonthFrom,
  type BerBand,
  berBands,
  type MoveWhen,
  type Must,
  musts,
  type SearchFilters,
  type SearchType,
  type Stay,
} from './filters';
import { type Gazetteer, type HomeAddress, placeHasHome, searchPlace } from './places';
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
> & { tour: boolean };

/** What search reads of a home's more facts. */
export function searchFactsOf(more: MoreFacts): SearchFacts {
  return {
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
  /** When it went live: newest first. */
  liveAt: Date;
}

/** A fact asked for that isn't the home's parking, which says more of itself. */
export type FactPoint = Exclude<Must, 'parking'>;

/** The one point a home misses on, with what the home offers and what was asked. */
export type Miss =
  | { point: 'minRent'; rentCents: number; asked: number }
  | { point: 'maxRent'; rentCents: number; asked: number }
  | { point: 'beds'; bedrooms: number; asked: number; exact?: true }
  | { point: 'baths'; bathrooms: number | null; asked: number }
  | { point: 'moveIn'; availableFrom: string; asked: string }
  | { point: 'moveInBy'; moveInBy: string; asked: string }
  | { point: 'moveWhen'; availableFrom: string; asked: MoveWhen }
  | { point: 'stay'; minStayMonths: number; asked: Stay }
  | { point: 'people'; maxOccupants: number; asked: number }
  | { point: 'pets' }
  | { point: 'furnished'; furnished: string | null; asked?: 'unfurnished' }
  | { point: 'parking'; parking: string | null }
  | { point: 'type'; propertyType: string; asked: SearchType[] }
  /** `said`: the lister said the home doesn't have it. Otherwise the home doesn't say. */
  | { point: FactPoint; said: boolean }
  | { point: 'ber'; berRating: string | null; asked: BerBand };

export type MissPoint = Miss['point'];

/** What a home says of a fact: it has it, it hasn't, or it doesn't say. */
export type Said = 'yes' | 'no' | 'not_said';

const includes = (list: readonly string[] | undefined, item: string): Said =>
  list === undefined ? 'not_said' : list.includes(item) ? 'yes' : 'no';

/** UX-SR-23: what a home says of each fact a search can ask for. */
export function saysOf(home: SearchableHome, fact: FactPoint): Said {
  const { outdoorSpace, appliances, ensuites, floor, lift, broadband, tour } = home.facts;
  switch (fact) {
    case 'outdoor':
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

/** "B" is any A or B: the bands at or above the one asked. */
export function berFits(berRating: string | null, asked: BerBand): boolean {
  if (!berRating) return false;
  const band = berRating.charAt(0);
  return berBands.slice(0, berBands.indexOf(asked) + 1).some((letter) => letter === band);
}

const UNFURNISHED = ['unfurnished', 'part_furnished'];

/** The longest stay each answer can promise. "Longer" is more than a year, with no end said. */
const stayFits = (asked: Stay, minStayMonths: number): boolean =>
  asked === 'longer' || (asked === 'year' ? minStayMonths <= 12 : minStayMonths < 12);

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
  if (filters.beds !== undefined) {
    // "4" is four or more, exactly or not.
    const exact = filters.exactBeds === true && filters.beds < 4;
    if (exact ? home.bedrooms !== filters.beds : home.bedrooms < filters.beds) {
      misses.push({
        point: 'beds',
        bedrooms: home.bedrooms,
        asked: filters.beds,
        ...(exact ? { exact: true as const } : {}),
      });
    }
  }
  if (filters.baths !== undefined && (home.bathrooms === null || home.bathrooms < filters.baths)) {
    misses.push({ point: 'baths', bathrooms: home.bathrooms, asked: filters.baths });
  }
  if (filters.moveIn !== undefined) {
    // One point, the move-in date, whichever side of it the home is on.
    if (home.availableFrom > filters.moveIn) {
      misses.push({ point: 'moveIn', availableFrom: home.availableFrom, asked: filters.moveIn });
    } else if (home.criteria?.moveInBy && home.criteria.moveInBy < filters.moveIn) {
      misses.push({ point: 'moveInBy', moveInBy: home.criteria.moveInBy, asked: filters.moveIn });
    }
  } else if (filters.moveWhen !== undefined) {
    // "Now": free today. "Within a month": free by a month from today. The same one point.
    const today = irishToday(now);
    const by = filters.moveWhen === 'now' ? today : aMonthFrom(today);
    if (home.availableFrom > by) {
      misses.push({
        point: 'moveWhen',
        availableFrom: home.availableFrom,
        asked: filters.moveWhen,
      });
    } else if (home.criteria?.moveInBy && home.criteria.moveInBy < today) {
      misses.push({ point: 'moveInBy', moveInBy: home.criteria.moveInBy, asked: today });
    }
  }
  const minStay = home.criteria?.minStayMonths;
  if (filters.stay !== undefined && minStay && !stayFits(filters.stay, minStay)) {
    misses.push({ point: 'stay', minStayMonths: minStay, asked: filters.stay });
  }
  const most = home.criteria?.maxOccupants;
  if (filters.people !== undefined && most && filters.people > most) {
    misses.push({ point: 'people', maxOccupants: most, asked: filters.people });
  }
  // Assistance dogs are never pets (rule 3): only "I have a pet" can miss "No pets".
  if (filters.pets === true && home.criteria?.noPets) misses.push({ point: 'pets' });
  if (filters.type !== undefined && !filters.type.some((type) => type === home.propertyType)) {
    misses.push({ point: 'type', propertyType: home.propertyType, asked: filters.type });
  }
  if (filters.furnished === true && home.furnished !== 'furnished') {
    misses.push({ point: 'furnished', furnished: home.furnished });
  }
  if (filters.furnished === false && !UNFURNISHED.includes(home.furnished ?? '')) {
    misses.push({ point: 'furnished', furnished: home.furnished, asked: 'unfurnished' });
  }
  if (filters.parking && home.parking !== 'space' && home.parking !== 'street') {
    misses.push({ point: 'parking', parking: home.parking });
  }
  for (const must of musts) {
    if (must === 'parking' || !filters[must]) continue;
    const said = saysOf(home, must);
    if (said !== 'yes') misses.push({ point: must, said: said === 'no' });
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
  /** Homes that miss on one point, newest first, each with the point. */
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
  const place = filters.where ? searchPlace(filters.where, g, filters.within) : null;
  if (filters.where && !place) return { fits: [], close: [] };
  const fits: H[] = [];
  const close: Array<{ home: H; miss: Miss }> = [];
  for (const home of [...homes].sort(newestFirst)) {
    if (place && !placeHasHome(place, home)) continue;
    // M57: a map area holds the homes whose pin is in it. A home without one can't be in it.
    if (filters.box && !(home.point && inBBox(home.point, filters.box))) continue;
    // UX-SR-13: drawn areas hold the homes whose pin is in any of them, by the same rule.
    if (filters.shapes && !(home.point && inShapes(home.point, filters.shapes))) continue;
    // UX-SR-16: a home listed earlier than was asked isn't close to "new".
    if (filters.listed !== undefined && !listedWithin(home.liveAt, filters.listed, now)) continue;
    const misses = missesOf(home, filters, now);
    if (misses.length === 0) fits.push(home);
    else if (misses.length === 1) close.push({ home, miss: misses[0]! });
  }
  return { fits, close };
}
