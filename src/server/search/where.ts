import { cache } from 'react';
import { drawnAreaName, placeDescription } from '@/copy/search';
import type { Gazetteer, LandmarkKind, Place } from '@/domain/places/gazetteer';
import { rankSuggestions, type Suggestion } from '@/domain/places/suggest';
import type { SearchFilters } from '@/domain/search/filters';
import {
  placeLabel,
  placesLabel,
  searchPlace,
  type SearchPlace,
  searchPlaces,
  usesDistance,
} from '@/domain/search/places';
import { nearestTo, type Shape, writeShapes } from '@/domain/search/shapes';
import { candidatePlaces, loadGazetteer, recordMiss } from '@/server/places/places';
import { countHomesIn } from './query';

/**
 * UX-SR-4, UX-SR-5, M56, M121, M124: "Where", on the server. A search's address holds only its
 * place's slug; here the slug is looked up in Gaff's own place index (ADR-0018), and the place
 * search's suggestions are made. The homes on Gaff in each place are counted to rank them and to
 * choose what to suggest before typing; the count itself isn't shown (Q68).
 */

/** A search with its places looked up: a slug the index doesn't know is left out. */
export interface ResolvedSearch {
  filters: SearchFilters;
  /** UX-SR-29: the search's places, in the order it names them. */
  places: SearchPlace[];
  /** The search's one place, when it names exactly one: what a place's page and "near" go by. */
  where: SearchPlace | null;
  /**
   * The places as chips and saved searches name them: "Ranelagh, Dublin 6", "Rathgar and
   * Donnybrook"; or the drawn areas, named by the area they are nearest: "Drawn area near
   * Rathgar". Empty with neither.
   */
  placeName: string;
  g: Gazetteer;
}

/** Several places said together, each by its shortest name: "Rathgar and Donnybrook". */
function namedTogether(places: readonly SearchPlace[]): string {
  if (places.length === 1) return placeLabel(places[0]!);
  return placesLabel(places.map((place) => placeLabel(place).split(',')[0]!));
}

/** UX-SR-13: drawn areas, named by the neighbourhood, town or village nearest their middle. */
function drawnName(shapes: readonly Shape[], g: Gazetteer): string {
  const near = nearestTo(
    shapes,
    g.places.filter((place) => place.kind !== 'county' && place.kind !== 'district'),
  );
  return drawnAreaName(shapes.length, near ? near.name.split(' / ')[0]! : null);
}

/**
 * What a search's place or drawn areas are called is kept under this: the place's slug, or the
 * drawn areas as an address writes them.
 */
export function nameKey(filters: SearchFilters): string {
  return filters.shapes ? `draw:${writeShapes(filters.shapes)}` : (filters.where ?? []).join(',');
}

/**
 * A search with its place looked up. A page asks more than once while it is drawn (its title,
 * its homes, its map's pins): within one page's drawing the same search is looked up once
 * (Q69). Outside a page (a job, a test) each call looks it up.
 */
export function resolveSearch(filters: SearchFilters): Promise<ResolvedSearch> {
  return resolvedOnce(JSON.stringify(filters));
}

const resolvedOnce = cache((written: string) => resolve(JSON.parse(written) as SearchFilters));

async function resolve(filters: SearchFilters): Promise<ResolvedSearch> {
  const g = await loadGazetteer(filters.where ?? []);
  const places = filters.where ? searchPlaces(filters.where, g, filters.within) : [];
  const { where: _unknown, within, ...rest } = filters;
  // M113, UX-SR-29: a distance belongs to a place that can use one, and to nothing else.
  const distance = usesDistance(places) && within !== undefined ? { within } : {};
  return {
    filters:
      places.length > 0 ? { ...rest, where: places.map((place) => place.slug), ...distance } : rest,
    places,
    where: places.length === 1 ? places[0]! : null,
    placeName:
      places.length > 0
        ? namedTogether(places)
        : filters.shapes
          ? drawnName(filters.shapes, g)
          : '',
    g,
  };
}

/** Each search's place or drawn areas, named, for saved searches and their emails (by `nameKey`). */
export async function placeNames(
  searches: ReadonlyArray<SearchFilters>,
): Promise<Map<string, string>> {
  const slugs = [...new Set(searches.flatMap((s) => s.where ?? []))];
  const drawn = searches.filter((s) => s.shapes);
  const names = new Map<string, string>();
  if (slugs.length === 0 && drawn.length === 0) return names;
  const g = await loadGazetteer(slugs);
  for (const search of searches) {
    if (search.shapes || !search.where) continue;
    const places = searchPlaces(search.where, g, search.within);
    if (places.length > 0) names.set(nameKey(search), namedTogether(places));
  }
  for (const search of drawn) names.set(nameKey(search), drawnName(search.shapes!, g));
  return names;
}

/** What the place search shows for one suggestion. */
export interface WhereOption {
  /** The place's slug, as the search's address will carry it. */
  slug: string;
  /** The name, as typed text is shown in bold within it. */
  name: string;
  /** What the field says once it's chosen, and the chip after: "Kinsale, Co. Cork". */
  label: string;
  /** Under the name, where it is: "Co. Cork". Empty when the name says it: "Dublin 6". */
  description: string;
  kind: Suggestion['kind'];
  landmarkKind?: LandmarkKind;
}

export type WhereGroupKind = 'places' | 'streets' | 'landmarks' | 'popular';

export interface WhereSuggestions {
  groups: Array<{ kind: WhereGroupKind; items: WhereOption[] }>;
  /** True when only near spellings matched: "We couldn't find … Did you mean …?". */
  didYouMean: boolean;
}

const COUNTS_FOR_MS = 60_000;
const countsCache = globalThis as unknown as {
  gaffPopularCounts?: { at: number; counts: Map<string, number> };
};

/** Forgets the cached counts of homes in every place (in tests). */
export function forgetHomeAddresses(): void {
  delete countsCache.gaffPopularCounts;
}

/**
 * M121: the homes on Gaff in each of these areas (streets and landmarks aren't counted), counted
 * by the database with search's own query (BA-14). `cached`: every area at once, for the places
 * with the most homes, kept a minute; counts beside places may lag that.
 */
async function withHomes(found: readonly Place[], g: Gazetteer, cached = false): Promise<Place[]> {
  let counts: Map<string, number>;
  const kept = countsCache.gaffPopularCounts;
  if (cached && kept && Date.now() - kept.at < COUNTS_FOR_MS) counts = kept.counts;
  else {
    counts = await countHomesIn(found, g);
    if (cached) countsCache.gaffPopularCounts = { at: Date.now(), counts };
  }
  return found.map((place) => {
    const homes = counts.get(place.slug);
    return homes === undefined ? place : { ...place, liveHomes: homes };
  });
}

function option(s: Suggestion, g: Gazetteer): WhereOption | null {
  const where = searchPlace(s.slug, g);
  if (!where) return null;
  // A routing key that is a Dublin district is described as the district.
  const place = s.place ?? (where.kind === 'routing_key' ? null : where.place);
  return {
    slug: where.slug,
    name: s.name,
    label: placeLabel(where),
    description: place ? placeDescription(place) : (s.context ?? 'Eircode area'),
    kind: s.kind,
    ...(s.place?.landmarkKind ? { landmarkKind: s.place.landmarkKind } : {}),
  };
}

/**
 * M56, M124: suggestions for what was typed, ranked and grouped (src/domain/places/suggest.ts).
 * What found nothing, or only near spellings, is counted, with no person, device or digits:
 * but only from "Where" in Filters, where a place is all that's typed. The search bar reads
 * sentences, and a word in one that isn't a place is never counted (`countMisses: false`).
 */
export async function suggestWhere(
  typed: string,
  options: { countMisses?: boolean } = {},
): Promise<WhereSuggestions> {
  const found = await candidatePlaces(typed);
  const g = await loadGazetteer(found.map((p) => p.slug));
  const suggestions = rankSuggestions(typed, await withHomes(found, g));
  const missed = suggestions.groups.length === 0 || suggestions.didYouMean;
  if (missed && options.countMisses !== false) await recordMiss(typed);
  return {
    groups: suggestions.groups
      .map((group) => ({
        kind: group.kind,
        items: group.items.flatMap((s) => option(s, g) ?? []),
      }))
      .filter((group) => group.items.length > 0),
    didYouMean: suggestions.didYouMean,
  };
}

/** M121: before anything is typed, the places with the most homes on Gaff. */
export async function popularWhere(limit = 6): Promise<WhereSuggestions> {
  const g = await loadGazetteer();
  const counted = await withHomes(
    g.places.filter((p) => p.kind !== 'county'),
    g,
    true,
  );
  const items = counted
    .filter((p) => (p.liveHomes ?? 0) > 0)
    .sort(
      (a, b) =>
        (b.liveHomes ?? 0) - (a.liveHomes ?? 0) ||
        // Of places with as many homes, the one that says most: Ranelagh before Dublin 6.
        Number(b.kind === 'area') - Number(a.kind === 'area') ||
        a.name.localeCompare(b.name, 'en-IE'),
    )
    .slice(0, limit)
    .flatMap(
      (place) =>
        option(
          {
            slug: place.slug,
            name: place.name,
            kind: place.kind,
            context: place.context ?? null,
            homes: place.liveHomes ?? null,
            score: 0,
            place,
            routingKey: null,
          },
          g,
        ) ?? [],
    );
  return { groups: items.length ? [{ kind: 'popular', items }] : [], didYouMean: false };
}
