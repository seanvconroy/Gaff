import { SearchX } from 'lucide-react';
import { after } from 'next/server';
import {
  availableFrom,
  awayWords,
  cardFacts,
  cardListed,
  cardLine,
  cardWhere,
  cardWords,
  fitHeading,
  homesHeading,
  listerWords,
  rentParts,
  missWords,
  saveLabel,
  searchCopy,
} from '@/copy/search';
import type { BBox } from '@/domain/places/geo';
import {
  asksOfHomes,
  filtersToParams,
  hasFilters,
  searchHref,
  type SearchFilters,
  type SearchKeep,
  type SearchOrder,
} from '@/domain/search/filters';
import { ordersFor } from '@/domain/search/order';
import { homePageHref } from '@/domain/search/links';
import type { Gazetteer } from '@/domain/search/places';
import { developmentCopy } from '@/copy/developments';
import { type Alike, developmentHref, groupAlike } from '@/domain/developments/development';
import { irishToday } from '@/lib/format';
import { findHomes, type HomeOnGaff, nearestHomesTo } from '@/server/search/homes';
import { coldMark, coldSay } from '@/server/ops/cold';
import { countSearch } from '@/server/search/search';
import { EmptyState } from '@/ui/EmptyState';
import { HomeCard, HomeGrid } from '@/ui/HomeCard';
import { Skeleton, SkeletonGroup } from '@/ui/Skeleton';
import { OrderMenu } from './OrderMenu';
import type { KeptSearch } from '@/server/saved/searches';
import { SaveHome, TellMeWhen } from './Saving';
import styles from './search.module.css';

/** How many cards are in view as the page opens, near enough: two rows beside the map. */
const FIRST_CARDS = 4;

/** Who is looking, as far as saving goes: signed out, or the homes and this search they keep. */
export type Saver =
  | { signedIn: false }
  | {
      signedIn: true;
      savedRefs: string[];
      /** This search on their profile, where they keep it, and when they last looked at it. */
      kept: KeptSearch | null;
    };

/**
 * UX-SR-2, UX-SR-6, UX-SR-7, UX-SR-9: the homes under the header. With no filters, every home
 * on Gaff, newest first, or the homes near the renter where that is known (UX-SR-28). With
 * filters, the homes that fit, then those close to what was asked, each saying the one point it
 * misses; or, when nothing fits, the empty state. The heading says how many there are.
 *
 * UX-SR-10: a search is saved from "Save search" beside Filters, and from the empty state
 * ("Tell me when one comes up", its one primary action).
 *
 * UX-SR-22: the order the renter chose is beside the first heading. UX-SR-27: a home listed
 * today says so on its photo.
 */
export async function Results({
  filters,
  g,
  saver,
  words,
  order = 'newest',
  near = false,
  keep = {},
  beside = false,
  nearby = null,
}: {
  /** The search, as its address has it. */
  filters: SearchFilters;
  /** The search's place, looked up (`resolveSearch`). */
  g: Gazetteer;
  saver: Saver;
  /** The search in words, as its chips say it: what "Save search" says it is saving. */
  words: string;
  /** UX-SR-22: the order asked for. */
  order?: SearchOrder;
  /** The search is near a road or landmark, so "Nearest first" can be offered. */
  near?: boolean;
  /** What the search's address carries beside its filters. */
  keep?: SearchKeep;
  /** M57: the list is beside the map, and each card names its pin. */
  beside?: boolean;
  /** UX-SR-28: the search says nowhere, so the homes are those in this box, near the renter. */
  nearby?: BBox | null;
}) {
  // What is looked for: the search, in the box the map opened on when it names no place.
  const asked = nearby ? { ...filters, box: nearby } : filters;
  const { fits, close } = await findHomes(asked, g, order);
  // Q69: a server's first answer says, once, what it spent its time on.
  coldMark('homes');
  coldSay();
  const searching = hasFilters(filters);
  // UX-SR-15: nothing where they searched: the nearest homes that fit the rest.
  const nearest = fits.length === 0 ? await nearestHomesTo(asked, g) : [];
  // Counted once the homes are on their way: the count never holds the list up.
  if (searching) {
    const found = { fits: fits.length, close: close.length };
    after(() => countSearch(found));
  }
  const today = irishToday();
  // UX-SR-49: in a search they keep, a home listed since they last looked is marked "New".
  const seenBefore = saver.signedIn ? (saver.kept?.seenBefore ?? null) : null;
  const query = new URLSearchParams(filtersToParams(asked)).toString();
  const back = searchHref(filters);
  // The first cards are on the screen as the page opens: their covers come with it.
  let drawn = 0;
  const amongFirst = () => drawn++ < FIRST_CARDS;
  const card = (home: HomeOnGaff, note?: string) => (
    <Card
      key={home.id}
      first={amongFirst()}
      home={home}
      today={today}
      filters={filters}
      note={note}
      saved={saver.signedIn && saver.savedRefs.includes(home.id)}
      signedIn={saver.signedIn}
      back={back}
      onMap={beside}
      newSince={seenBefore}
    />
  );
  // BA-15 (M75): a development's alike homes are one card per type, as their own step after
  // search has found and ordered the homes (the matcher never sees it).
  const shown = (group: Alike<HomeOnGaff>, note?: string) =>
    group.kind === 'one' ? (
      card(group.home, note)
    ) : (
      <AlikeCard
        key={group.key}
        homes={group.homes}
        today={today}
        note={note}
        onMap={beside}
        early={amongFirst()}
      />
    );
  const closeGroups = groupAlike(
    close.map((each) => ({
      ...each,
      // Alike homes close to the search for the same reason are one card.
      alikeKey: each.home.alikeKey ? `${each.home.alikeKey}:${missWords(each.miss)}` : null,
    })),
  );
  // UX-SR-22: the order a renter can choose, at the end of the first heading. With one home
  // there is nothing to order.
  const ordering =
    fits.length + close.length > 1 ? (
      <div className={styles.ordering}>
        <OrderMenu
          current={searchCopy.orders[order]}
          options={ordersFor(near).map((each) => ({
            label: searchCopy.orders[each],
            href: searchHref(filters, { ...keep, order: each }),
            current: each === order,
          }))}
        />
      </div>
    ) : null;
  const tellMe = searching ? (
    <TellMeWhen
      key={query}
      query={query}
      words={words}
      primary
      signedIn={saver.signedIn}
      keptId={saver.signedIn ? (saver.kept?.id ?? null) : null}
      back={back}
    />
  ) : undefined;

  return (
    <div className={styles.results}>
      {fits.length > 0 ? (
        <section className={styles.section} aria-labelledby="homes-fit">
          <div className={styles.heading}>
            <h2 id="homes-fit" className="type-title">
              {asksOfHomes(filters) ? fitHeading(fits.length) : homesHeading(fits.length)}
            </h2>
            {ordering}
          </div>
          <HomeGrid labelledBy="homes-fit" beside={beside}>
            {groupAlike(fits).map((group) => shown(group))}
          </HomeGrid>
        </section>
      ) : (
        <EmptyState
          icon={SearchX}
          title={searching ? searchCopy.empty.title : searchCopy.noHomes.title}
          action={tellMe}
        >
          <p>{searching ? searchCopy.empty.text : searchCopy.noHomes.text}</p>
        </EmptyState>
      )}
      {nearest.length > 0 ? (
        <section className={styles.section} aria-labelledby="homes-nearest">
          <h2 id="homes-nearest" className="type-title">
            {searchCopy.nearest}
          </h2>
          <HomeGrid labelledBy="homes-nearest" beside={beside}>
            {nearest.map((each) => card(each.home, awayWords(each.metres)))}
          </HomeGrid>
        </section>
      ) : null}
      {close.length > 0 ? (
        <section className={styles.section} aria-labelledby="homes-close">
          <div className={styles.heading}>
            <h2 id="homes-close" className="type-title">
              {searchCopy.close}
            </h2>
            {fits.length === 0 ? ordering : null}
          </div>
          <HomeGrid labelledBy="homes-close" beside={beside}>
            {closeGroups.map((group) =>
              group.kind === 'one'
                ? card(group.home.home, missWords(group.home.miss))
                : shown(
                    { kind: 'alike', key: group.key, homes: group.homes.map((each) => each.home) },
                    missWords(group.homes[0]!.miss),
                  ),
            )}
          </HomeGrid>
        </section>
      ) : null}
    </div>
  );
}

/**
 * UX-SR-6, Q85: the home's photos (the cover first, the rest to look through in place), the
 * heart, and a line a question: the rent, what it is, where, when it's available, and who
 * lists it and when.
 */
function Card({
  home,
  today,
  filters,
  note,
  saved,
  signedIn,
  back,
  onMap,
  first,
  newSince,
}: {
  home: HomeOnGaff;
  today: string;
  filters: SearchFilters;
  note?: string;
  saved: boolean;
  signedIn: boolean;
  back: string;
  /** M117: the home has a pin on the map beside the list, for the two to light each other. */
  onMap: boolean;
  first: boolean;
  /** UX-SR-49: when they last looked at this saved search. Null: it isn't one of theirs. */
  newSince: Date | null;
}) {
  const words = cardWords(home);
  const line = words.line;
  const listedToday = irishToday(home.liveAt) === today;
  return (
    <HomeCard
      href={homePageHref(home.id, filters)}
      title={words.rent.figure}
      titleNote={words.rent.per}
      facts={words.facts}
      line={words.where}
      when={words.available}
      details={note ? [note] : undefined}
      // "New today" on the photo says when it was listed: the last line doesn't say it again.
      lister={{ name: words.lister, listed: listedToday ? undefined : words.listed }}
      // UX-SR-27: listed today, in Ireland. UX-SR-49: or since they last looked at this search.
      tag={
        listedToday
          ? searchCopy.newToday
          : newSince && home.liveAt > newSince
            ? searchCopy.newSince
            : undefined
      }
      photo={home.cover}
      photos={home.photos}
      photosOf={line}
      mapKey={onMap && home.point ? home.id : undefined}
      first={first}
      action={
        <SaveHome
          homeRef={home.id}
          label={saveLabel(line)}
          saved={saved}
          signedIn={signedIn}
          back={back}
        />
      }
    />
  );
}

/**
 * BA-15 (M75): one card for a development's alike homes of one type: the lowest rent, what the
 * homes are, the development and where it is, the first date one is available, "4 homes like
 * this" and who lists them. It opens the type on
 * the development's page, where each home has its own page. Saving is done per home, there.
 */
function AlikeCard({
  homes,
  today,
  note,
  onMap,
  early,
}: {
  homes: readonly HomeOnGaff[];
  today: string;
  note?: string;
  onMap: boolean;
  /** Among the first cards on the page (`HomeCard`). */
  early: boolean;
}) {
  const first = homes[0]!;
  const alike = first.alike!;
  const from = Math.min(...homes.map((home) => home.rentCents));
  const soonest = homes.map((home) => home.availableFrom).sort()[0]!;
  const pinned = homes.find((home) => home.point);
  const newest = homes.reduce(
    (latest, home) => (home.liveAt > latest ? home.liveAt : latest),
    first.liveAt,
  );
  return (
    <HomeCard
      href={developmentHref(alike.developmentRef, first.alikeKey ?? undefined)}
      title={developmentCopy.search.fromFigure(from)}
      titleNote={rentParts(from).per}
      facts={cardFacts(first)}
      line={`${alike.developmentName} · ${cardWhere(first)}`}
      when={availableFrom(soonest, today)}
      details={[developmentCopy.search.alike(homes.length), ...(note ? [note] : [])]}
      lister={{ name: listerWords(first.listerName), listed: cardListed(newest) }}
      photo={first.cover}
      photos={first.photos}
      photosOf={`${cardLine(first)} · ${alike.developmentName}`}
      mapKey={onMap && pinned ? pinned.id : undefined}
      first={early}
    />
  );
}

/** States table, "Loading": the cards as skeletons, in place, as many across as the cards. */
export function ResultsLoading({ beside = false }: { beside?: boolean }) {
  return (
    <SkeletonGroup label={searchCopy.loading}>
      <div className={styles.skeletons} data-beside={beside || undefined}>
        {[0, 1, 2].map((i) => (
          <div key={i} className={styles.skeletonCard}>
            <Skeleton shape="photo" />
            <Skeleton shape="title" width="half" />
            <Skeleton width="long" />
          </div>
        ))}
      </div>
    </SkeletonGroup>
  );
}
