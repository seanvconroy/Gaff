import { distanceMetres, type Point } from '@/domain/places/geo';
import { irishToday } from '@/lib/format';
import type { SearchOrder } from './filters';
import type { SearchableHome, SearchResults } from './match';

/**
 * UX-SR-22: the order a renter chose for the results. It reads only facts about each home (its
 * rent, the date it's free, where it is), the same for everyone: nothing about who is searching
 * changes it, and nobody can pay for a place in it (rule 1, rule 3).
 *
 * Homes that fit everything still come before homes that are close: the order is the order
 * inside each. Whatever it leaves equal stays newest first, as search gave it.
 */

type Compare = (a: SearchableHome, b: SearchableHome) => number;

function compareBy(order: SearchOrder, centre: Point | null, now: Date): Compare | null {
  switch (order) {
    case 'rent':
      return (a, b) => a.rentCents - b.rentCents;
    case 'rent_desc':
      return (a, b) => b.rentCents - a.rentCents;
    case 'soonest': {
      // A home free last month and one free today are both free now.
      const today = irishToday(now);
      const from = (home: SearchableHome) =>
        home.availableFrom < today ? today : home.availableFrom;
      return (a, b) => from(a).localeCompare(from(b));
    }
    case 'nearest': {
      if (!centre) return null;
      // A home whose pin isn't placed can't be measured: it comes after those that can.
      const away = (home: SearchableHome) =>
        home.point ? distanceMetres(centre, home.point) : Number.POSITIVE_INFINITY;
      return (a, b) => {
        const [da, db] = [away(a), away(b)];
        return da === db ? 0 : da - db;
      };
    }
    case 'newest':
      return null;
  }
}

/**
 * The results in the order asked. `centre` is the road or landmark a search is near, for
 * "Nearest first"; without one, that order is newest first.
 */
export function orderHomes<H extends SearchableHome>(
  results: SearchResults<H>,
  order: SearchOrder,
  centre: Point | null = null,
  now: Date = new Date(),
): SearchResults<H> {
  const compare = compareBy(order, centre, now);
  if (!compare) return results;
  return {
    // `sort` keeps the order of equals, so newest first decides what the order leaves equal.
    fits: [...results.fits].sort(compare),
    close: [...results.close].sort((a, b) => compare(a.home, b.home)),
  };
}

/** UX-SR-22: the orders a search offers. "Nearest first" only near a road or landmark. */
export function ordersFor(near: boolean): SearchOrder[] {
  return near
    ? ['newest', 'rent', 'rent_desc', 'soonest', 'nearest']
    : ['newest', 'rent', 'rent_desc', 'soonest'];
}
