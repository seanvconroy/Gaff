'use client';

import { useRouter } from 'next/navigation';
import { chipsOf, plusWords, searchCopy, withinWords } from '@/copy/search';
import { gazetteer } from '@/domain/places/gazetteer';
import {
  filterKeys,
  MAX_PLACES,
  type SearchFilters,
  searchHref,
  type SearchKeep,
  wholeSearch,
  WITHIN_KM,
} from '@/domain/search/filters';
import { typingPlace } from '@/domain/search/named';
import { parseSearch } from '@/domain/search/parse';
import type { PlaceReach } from '@/domain/search/places';
import { irishToday } from '@/lib/format';
import { Chips } from '@/ui/Chips';
import type { PlaceOption } from '@/ui/PlaceSearch';
import { type ChosenInBar, SearchBar } from '@/ui/SearchBar';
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
 * Q75: where a search looks is here and nowhere else. Its places are chips in the box; picking
 * another from the list adds it, and pressing a chip takes it out, each leaving the rest of the
 * search as it was. With one place, the distance round it is offered at the head of the list;
 * with several there is none.
 */

/** A place the search names, and what a distance means to it. */
export interface ChosenPlace {
  slug: string;
  /** "Ranelagh, Dublin 6". */
  label: string;
  reach: PlaceReach;
  /** For a place searched near: how far "near" reaches when no distance is chosen. */
  nearKm?: number;
}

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

/** The distances offered past a town or neighbourhood. */
const PLUS_KM = [1, 2, 5, 10] as const;

export function SearchField({
  labelledBy,
  primary,
  filters,
  keep,
  places,
  placeName,
}: {
  labelledBy: string;
  primary: boolean;
  filters: SearchFilters;
  /** What the search's address carries beside its filters: the order, and `rent=1`. */
  keep: SearchKeep;
  /** Each place the search names. */
  places: readonly ChosenPlace[];
  /** What drawn areas are called: "Drawn area near Rathgar". */
  placeName: string;
}) {
  const router = useRouter();
  const go = (next: SearchFilters) => router.push(searchHref(wholeSearch(next), keep));
  const [one] = places.length === 1 ? places : [];
  const near = one?.reach === 'near';
  const within = filters.within;

  // What the box holds: drawn areas, a map area, or the places, the one with its distance.
  const short = (label: string) => label.split(',')[0]!;
  const chosen: ChosenInBar[] = filters.shapes
    ? [
        {
          id: 'shapes',
          label: placeName || searchCopy.labels.shapes,
          name: placeName || searchCopy.labels.shapes,
        },
      ]
    : filters.box
      ? [{ id: 'box', label: searchCopy.labels.box, name: searchCopy.labels.box }]
      : places.map((place) => ({
          id: place.slug,
          label:
            place === one && within !== undefined
              ? near
                ? `${short(place.label)}, ${withinWords(within).toLowerCase()}`
                : `${short(place.label)} ${plusWords(within)}`
              : short(place.label),
          name: place.label,
        }));

  const remove = (id: string) => {
    const { box: _box, shapes: _shapes, where, within: _within, ...rest } = filters;
    if (id === 'shapes' || id === 'box') return go(rest);
    const left = (where ?? []).filter((slug) => slug !== id);
    // One place left keeps the search's own distance; none has nowhere to measure from.
    go(left.length > 0 ? { ...rest, where: left, ...(within ? { within } : {}) } : rest);
  };

  const add = (option: PlaceOption) => {
    const { box: _box, shapes: _shapes, where = [], ...rest } = filters;
    if (where.includes(option.id) || where.length >= MAX_PLACES) return;
    go({ ...rest, where: [...where, option.id] });
  };

  // The distance round the one place. How far "near" reaches by default is known for a place
  // the page was opened with.
  const usual = near ? one?.nearKm : undefined;
  const offered = near ? [...WITHIN_KM] : [...new Set([...PLUS_KM, ...(within ? [within] : [])])];
  const distance =
    one && one.reach !== 'none' && (!near || usual !== undefined) ? (
      <Chips
        name="km"
        legend={searchCopy.places.distance}
        wrap
        options={[
          ...(near ? [] : [{ value: '', label: searchCopy.places.only }]),
          ...offered
            .sort((a, b) => a - b)
            .map((km) => ({ value: String(km), label: near ? withinWords(km) : plusWords(km) })),
        ]}
        defaultValue={within !== undefined ? String(within) : near ? String(usual) : ''}
        onChange={(event) => {
          const km = Number(event.target.value);
          const { within: _within, ...rest } = filters;
          // The distance "near" reaches anyway isn't the renter's to carry.
          go(km && km !== usual ? { ...rest, within: km } : rest);
        }}
      />
    ) : undefined;

  return (
    <SearchBar
      labelledBy={labelledBy}
      placeholder={chosen.length > 0 ? searchCopy.places.add : searchCopy.placeholder}
      examples={searchCopy.examples}
      submitLabel={searchCopy.search}
      action={searchWords}
      primary={primary}
      hidden={{
        ...(keep.rent ? { rent: '1' } : {}),
        // The places in the box stand, unless the words name others.
        ...(filters.where ? { places: filters.where.join(',') } : {}),
      }}
      suggest={fromBar}
      placeIn={typingPlace}
      reads={reads}
      onPick={rememberPlace}
      chosen={chosen}
      onRemove={remove}
      // Full, the box takes no more places: a pick then searches as it always has.
      onPlace={(filters.where?.length ?? 0) < MAX_PLACES ? add : undefined}
      aside={distance}
      words={searchCopy.bar}
    />
  );
}
