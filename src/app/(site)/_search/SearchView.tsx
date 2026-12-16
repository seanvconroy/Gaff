import { Suspense, type ReactNode } from 'react';
import { mapWords } from '@/copy/map';
import { searchWords } from '@/copy/saved';
import { mapAreaOf, startBox } from '@/domain/map/camera';
import type { BBox } from '@/domain/places/geo';
import {
  filtersToParams,
  hasFilters,
  searchHref,
  type SearchFilters,
  type SearchKeep,
  type SearchOrder,
  without,
} from '@/domain/search/filters';
import {
  defaultNearMetres,
  type Gazetteer,
  placeLabel,
  reachOf,
  type SearchPlace,
} from '@/domain/search/places';
import { env } from '@/lib/env';
import { irishToday } from '@/lib/format';
import type { MapSettings } from '@/lib/map';
import { homesForPage } from '@/server/search/homes';
import { mapPins, pinsSearch } from '@/server/search/map';
import { AppShell } from '../../_shell/AppShell';
import { ListAndMap } from '@/ui/ListAndMap';
import { Results, ResultsLoading, type Saver } from './Results';
import { ResultsMap } from './ResultsMap';
import { SaveSearchChip } from './Saving';
import { SearchControls } from './SearchControls';
import { type ChosenPlace, SearchField } from './SearchField';
import styles from './search.module.css';

/** The most pins a page carries itself: past this the map asks for them, once for a search. */
const PINS_WITH_THE_PAGE = 300;

/**
 * Search, as one view (UX-SR-1 to UX-SR-14): the search bar and, under it, what was understood
 * as chips with "Save search" beside them, both in the header (Q69); then the homes, beside the
 * map where there is one (M57). Nothing else: every line on this screen is the search or its
 * results (Q60). The first screen (`/`) and a place's page (`/to-rent/…`, M62) are both this
 * view: a place's page is the search for that place, already answered, under its own heading.
 *
 * It draws the shell itself, because the header holds the search (`AppShell`).
 */
export function SearchView({
  question,
  heading = 'hidden',
  filters,
  g,
  placeName,
  where,
  places: given,
  saver,
  map,
  keepRent,
  order: asked = 'newest',
  understood,
  intro,
  after,
  nearby = null,
}: {
  /** The page's heading, which names the search bar. */
  question: string;
  /** Whether the heading is seen (a place's page) or only heard (the first screen). */
  heading?: 'shown' | 'hidden';
  filters: SearchFilters;
  g: Gazetteer;
  placeName: string;
  /** The search's one place, when it names exactly one. */
  where: SearchPlace | null;
  /** UX-SR-29: every place the search names. Left out, it is `where` alone. */
  places?: readonly SearchPlace[];
  saver: Saver;
  /** The map's settings, or null for the list alone (a robot, or the map switched off). */
  map: MapSettings | null;
  /** `rent=1`, carried as the renter moves on. */
  keepRent: boolean;
  /** UX-SR-22: the order the search's address asks for. */
  order?: SearchOrder;
  /** Said above the chips: "Did you mean …?", when the words weren't understood. */
  understood?: ReactNode;
  /** Said under the chips: a place's page's one line. */
  intro?: ReactNode;
  /** After the homes: a place's links to the places around it. */
  after?: ReactNode;
  /**
   * UX-SR-28: the search names no place, and this is the box near the renter that the map and
   * the list open on. It is never in the address: the search becomes a map area only when the
   * renter moves the map.
   */
  nearby?: BBox | null;
}) {
  const searching = hasFilters(filters);
  const places = given ?? (where ? [where] : []);
  const near = where?.kind === 'near';
  // What the Filters sheet lists under "Where": each place, and what a distance means to it.
  const chosen: ChosenPlace[] = places.map((place) => ({
    slug: place.slug,
    label: placeLabel(place),
    reach: reachOf(place),
    ...(place.kind === 'near' ? { nearKm: defaultNearMetres(place.place, g) / 1000 } : {}),
  }));
  // "Nearest first" is for a search near a road or landmark: anywhere else it is newest first.
  const order: SearchOrder = asked === 'nearest' && !near ? 'newest' : asked;
  const keep: SearchKeep = { rent: keepRent, order };
  const query = new URLSearchParams(filtersToParams(filters)).toString();
  // What "Save search" keeps is what is on the screen: near the renter, that box as a map area.
  const saveQuery = new URLSearchParams(
    filtersToParams(nearby ? { ...filters, box: nearby } : filters),
  ).toString();
  // And what it says it is saving: the search in words, as its chips say it.
  const saveWords = searchWords(
    nearby ? { ...filters, box: nearby } : filters,
    new Date(),
    placeName,
  );
  const area = mapAreaOf(places, filters.box, filters.shapes, nearby);
  // The map's pins are the search's homes wherever the map looks, so moving it asks for nothing
  // more. They are on their way with the page, so the map never has to ask for its first ones.
  // A search with a great many is left for the map to ask for, once: every redraw of the page
  // would otherwise carry them all again.
  const pinsFor = pinsSearch(filters);
  const pinsQuery = new URLSearchParams(filtersToParams(pinsFor)).toString();
  const firstPins = map
    ? mapPins(pinsFor, startBox(area)).then(
        (pins) => (pins.points.length <= PINS_WITH_THE_PAGE ? pins : null),
        () => null,
      )
    : null;
  // Moving the map or reshaping a drawn area swaps the homes in place; any other change of the
  // search shows them loading.
  const loadingKey = searchHref(without(without(filters, 'box'), 'shapes'), { order });
  // Q85: the homes are found once, for the list and for the map's "Show homes nearby". Near the
  // renter, they are the homes in that box.
  const found = homesForPage(nearby ? { ...filters, box: nearby } : filters, g, order);
  // UX-SR-60: with no home that fits where the search looks, the same search over the map area
  // that holds the nearest that do. A map area has no road to be nearest to.
  const nearbyHref = map
    ? found.then(
        ({ wider }) =>
          wider
            ? searchHref(wider, { ...keep, order: order === 'nearest' ? 'newest' : order })
            : null,
        () => null,
      )
    : null;
  const results = (beside: boolean) => (
    <Suspense key={loadingKey} fallback={<ResultsLoading beside={beside} />}>
      <Results
        filters={filters}
        found={found}
        saver={saver}
        words={saveWords}
        order={order}
        near={near}
        keep={keep}
        beside={beside}
        nearby={nearby}
      />
    </Suspense>
  );
  const searchBar = (
    // A new search starts with an empty box: the chips say what it understood.
    <SearchField
      key={`${query}|${understood ? 'unclear' : ''}`}
      labelledBy="search-question"
      primary={!searching}
      filters={filters}
      keep={keep}
      places={chosen}
      placeName={placeName}
    />
  );
  const controls = (
    <SearchControls
      filters={filters}
      keep={keep}
      today={irishToday()}
      priceChart={env().SEARCH_PRICE_CHART === 'on'}
      nearby={nearby}
      save={
        searching ? (
          <SaveSearchChip
            key={saveQuery}
            query={saveQuery}
            words={saveWords}
            signedIn={saver.signedIn}
            keptId={saver.signedIn ? (saver.kept?.id ?? null) : null}
            back={searchHref(nearby ? { ...filters, box: nearby } : filters, { order })}
          />
        ) : undefined
      }
    />
  );
  // What the page says over the homes: a place's heading and its one line, or "Did you mean …?".
  const shown = heading === 'shown';
  const top =
    shown || understood || intro ? (
      <div className={styles.top}>
        {shown ? (
          <h1 id="search-question" className={styles.question}>
            {question}
          </h1>
        ) : null}
        {understood}
        {intro}
      </div>
    ) : null;
  return (
    // UX-SR-1 (Q69): the search and its filters are the header; the homes and the map start
    // together under it.
    <AppShell search={searchBar} under={controls}>
      <div className={styles.page} data-wide-page={map ? '' : undefined}>
        {shown ? null : (
          <h1 id="search-question" className="visually-hidden">
            {question}
          </h1>
        )}
        {map ? (
          // The homes are one column and the map is the other, whole on the screen from under
          // the header (M57).
          <ListAndMap
            words={{ showMap: mapWords.showMap, showList: mapWords.showList }}
            head={top}
            list={
              <div className={styles.listed}>
                {results(true)}
                {after}
              </div>
            }
            map={
              <ResultsMap
                settings={map}
                area={area}
                pinsQuery={pinsQuery}
                firstPins={firstPins}
                nearbyHref={nearbyHref}
                filters={filters}
                keep={keep}
              />
            }
          />
        ) : (
          <>
            {top}
            {results(false)}
            {after}
          </>
        )}
      </div>
    </AppShell>
  );
}
