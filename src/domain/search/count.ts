import type { FilterKey, SearchFilters } from './filters';
import type { MissPoint, SearchableHome, SearchResults } from './match';

/**
 * UX-SR-19, UX-SR-20: how many homes a search would show, said on the Filters sheet's button as
 * each choice is made; and, when no home fits, which one filter to drop and what dropping it
 * gives. Both come from the search's own answer: the homes that fit, and the homes that miss on
 * one point, counted by that point. Nothing is counted about anyone.
 */

export interface SearchCount {
  /** Homes that fit everything asked. */
  fits: number;
  /** Homes that miss on one point, by the point. */
  close: Partial<Record<MissPoint, number>>;
}

export function countOf(results: SearchResults<SearchableHome>): SearchCount {
  const close: Partial<Record<MissPoint, number>> = {};
  for (const { miss } of results.close) close[miss.point] = (close[miss.point] ?? 0) + 1;
  return { fits: results.fits.length, close };
}

/** The filters that ask for each point: what is taken off to drop it. */
export const filtersOf: Record<MissPoint, readonly FilterKey[]> = {
  minRent: ['minRent'],
  maxRent: ['maxRent'],
  beds: ['beds', 'maxBeds'],
  baths: ['baths', 'maxBaths'],
  moveIn: ['moveFrom', 'moveTo', 'moveWhen'],
  moveFrom: ['moveFrom', 'moveTo', 'moveWhen'],
  moveInBy: ['moveFrom', 'moveTo', 'moveWhen'],
  moveWhen: ['moveFrom', 'moveTo', 'moveWhen'],
  stay: ['minLease', 'stay'],
  pets: ['pets'],
  type: ['type'],
  furnishing: ['furnishing'],
  parking: ['parking'],
  outdoor: ['outdoor'],
  garden: ['garden'],
  washer: ['washer'],
  dishwasher: ['dishwasher'],
  dryer: ['dryer'],
  ensuite: ['ensuite'],
  access: ['access'],
  fibre: ['fibre'],
  tour: ['tour'],
  ber: ['ber'],
};

/** One filter to drop, and how many homes fit without it. */
export interface DropOffer {
  /** The first of the filters it drops: what the offer is named for. */
  key: FilterKey;
  keys: readonly FilterKey[];
  homes: number;
}

export const MAX_DROP_OFFERS = 2;

/**
 * UX-SR-20: when no home fits, up to two filters to drop, the one that brings back the most
 * homes first. A home that misses on one point is exactly a home that fits without that point,
 * so the counts are the "close" homes, by their point. Nothing is offered while a home fits.
 */
export function dropOffers(count: SearchCount, filters: SearchFilters): DropOffer[] {
  if (count.fits > 0) return [];
  const byKey = new Map<FilterKey, DropOffer>();
  for (const [point, homes] of Object.entries(count.close) as Array<[MissPoint, number]>) {
    const keys = filtersOf[point].filter((key) => filters[key] !== undefined);
    const key = keys[0];
    if (!key || homes <= 0) continue;
    const offer = byKey.get(key);
    byKey.set(key, { key, keys, homes: (offer?.homes ?? 0) + homes });
  }
  return [...byKey.values()]
    .sort((a, b) => b.homes - a.homes || a.key.localeCompare(b.key))
    .slice(0, MAX_DROP_OFFERS);
}

/** The search without the filters an offer drops. */
export function dropped(filters: SearchFilters, offer: Pick<DropOffer, 'keys'>): SearchFilters {
  const rest = { ...filters };
  for (const key of offer.keys) delete rest[key];
  return rest;
}
