import type { MissPoint, SearchableHome, SearchResults } from './match';

/**
 * UX-SR-19: how many homes a search would show, said on the Filters sheet's button as each
 * choice is made. It comes from the search's own answer: the homes that fit, and the homes that
 * miss on one point, counted by that point. Nothing is counted about anyone. (The offer of a
 * filter to drop when none fits, UX-SR-20, was taken out on 16 December 2026: Q74.)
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
