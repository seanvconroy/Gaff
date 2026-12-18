'use client';

import type { ReactNode } from 'react';
import { useRouter } from 'next/navigation';
import { chipsOf, searchCopy } from '@/copy/search';
import { gazetteer } from '@/domain/places/gazetteer';
import {
  filterKeys,
  filtersToParams,
  type SearchFilters,
  searchHref,
  type SearchKeep,
  wholeSearch,
} from '@/domain/search/filters';
import { typingPlace } from '@/domain/search/named';
import { parseSearch } from '@/domain/search/parse';
import { irishToday } from '@/lib/format';
import type { PlaceOption } from '@/ui/PlaceSearch';
import { SearchBar } from '@/ui/SearchBar';
import { searchWords } from './actions';
import { findPlaces } from './places-client';
import { rememberPlace } from './recent';

/**
 * UX-SR-3, UX-SR-14: the search bar, wired to search. As a renter types, the part that could be
 * a place is looked up in Gaff's own place index, and whatever else the words ask for is read
 * here in the browser, by the same plain code the server uses, and shown as it is understood.
 * Only the part that could be a place is ever sent for suggestions; the sentence itself goes
 * once, to `searchWords`, when the renter searches (UX-SR-11).
 *
 * Q88: it is a location search like any other. The place a search looks in is the words in the
 * box ("Rathmines, Dublin 6"), to read, type over or clear; a map area says "Map area". Picking
 * a place from the list, or typing one, searches there and keeps the rest of the search. How far
 * round the place to look is its own control inside the search bar (`SearchControls`).
 */

/** Asked from the search bar: a word that finds no place is never counted as a miss. */
const fromBar = (query: string) => findPlaces(query, 'bar');

/** No places: here the sentence is read only for its other fields. */
const nowhere = gazetteer([]);

/** What the words ask for besides a place, as the chips will say it. */
function reads(typed: string): string[] {
  const { filters, order } = parseSearch(typed, irishToday(), nowhere);
  return [
    ...chipsOf(
      filters,
      filterKeys.filter((key) => key !== 'where'),
    ).map((chip) => chip.label),
    // UX-SR-22: "cheapest first" is read as the order of the results.
    ...(order ? [searchCopy.orders[order]] : []),
  ];
}

export function SearchField({
  distance,
  labelledBy,
  primary,
  filters,
  keep,
  place,
}: {
  distance: ReactNode;
  labelledBy: string;
  primary: boolean;
  filters: SearchFilters;
  /** What the search's address carries beside its filters: the order, and `rent=1`. */
  keep: SearchKeep;
  /**
   * Where the search looks, in words: its place ("Rathmines, Dublin 6"), "Map area", or what
   * its drawn areas are called. Empty: it looks everywhere.
   */
  place: string;
}) {
  const router = useRouter();
  /** The place picked is where the search looks now; the rest of it, its distance too, stands. */
  const choose = (option: PlaceOption) => {
    const { box: _box, shapes: _shapes, where: _where, ...rest } = filters;
    router.push(searchHref(wholeSearch({ ...rest, where: [option.id] }), keep));
  };
  return (
    <SearchBar
      labelledBy={labelledBy}
      distance={distance}
      placeholder={primary ? searchCopy.placeholder : searchCopy.byArea}
      examples={primary ? searchCopy.examples : []}
      submitLabel={searchCopy.search}
      action={searchWords}
      hidden={{
        ...(keep.map ? { view: 'map' } : {}),
        ...(keep.rent ? { rent: '1' } : {}),
        // The search as it stands, as its own address writes it: a place typed alone keeps it.
        current: new URLSearchParams(filtersToParams(filters)).toString(),
      }}
      suggest={fromBar}
      placeIn={typingPlace}
      reads={reads}
      onPick={rememberPlace}
      initial={place}
      onPlace={choose}
      words={searchCopy.bar}
    />
  );
}
