import { List, Map as MapIcon, SearchX } from 'lucide-react';
import { RestoreResults } from '@/ui/HomeLink';
import { after } from 'next/server';
import {
  availableFrom,
  cardFacts,
  cardListed,
  cardLine,
  cardWhere,
  cardWords,
  homesHeading,
  rentParts,
  saveLabel,
  searchCopy,
} from '@/copy/search';
import Link from 'next/link';
import { mapWords } from '@/copy/map';
import { filtersToKeep, worthKeeping } from '@/domain/saved/saved';
import type { Gazetteer } from '@/domain/search/places';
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
import { developmentCopy } from '@/copy/developments';
import { type Alike, developmentHref, groupAlike } from '@/domain/developments/development';
import { irishToday } from '@/lib/format';
import { findHomes, type HomeOnGaff, nearestHomesTo } from '@/server/search/homes';
import { coldMark, coldSay } from '@/server/ops/cold';
import { countSearch } from '@/server/search/search';
import { ButtonLink } from '@/ui/Button';
import { EmptyState } from '@/ui/EmptyState';
import { HomeCard, HomeGrid } from '@/ui/HomeCard';
import { Skeleton, SkeletonGroup } from '@/ui/Skeleton';
import { OrderMenu } from './OrderMenu';
import type { KeptSearch } from '@/server/saved/searches';
import { SaveHome, SaveSearchChip, TellMeWhen } from './Saving';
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
 * The list and map answer the same search. Without a chosen area, include every home.
 *
 * UX-SR-59 (Q85): when nothing fits, as Airbnb has it. "No exact matches" is a plain heading
 * over what there is instead: "Close matches" (homes where the search looks that miss one thing
 * by a little, or don't say) and "Homes nearby" (homes that fit everything, within two
 * kilometres of where the search looks, nearest first). Q88: a card under either says what any
 * card says and no more: the headings explain the difference. With neither there is an empty state with what to try,
 * "Save search" and "Clear filters". A search
 * that only says where has no filter to miss, so it says "No homes here right now".
 *
 * UX-SR-10: a search is saved from the results heading, and from the
 * empty state, by the same name.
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
  mapAvailable = false,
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
  mapAvailable?: boolean;
}) {
  const { fits, close } = await findHomes(filters, g, order);
  // Q69: a server's first answer says, once, what it spent its time on.
  coldMark('homes');
  coldSay();
  const searching = hasFilters(filters);
  // UX-SR-15: nothing where they searched: the nearest homes that fit the rest.
  const nearest = fits.length === 0 ? await nearestHomesTo(filters, g) : [];
  // Counted once the homes are on their way: the count never holds the list up.
  if (searching) {
    const found = { fits: fits.length, close: close.length };
    after(() => countSearch(found));
  }
  const today = irishToday();
  // UX-SR-49: in a search they keep, a home listed since they last looked is marked "New".
  const seenBefore = saver.signedIn ? (saver.kept?.seenBefore ?? null) : null;
  const query = new URLSearchParams(filtersToParams(filters)).toString();
  const back = searchHref(filters, keep);
  // The first cards are on the screen as the page opens: their covers come with it.
  let drawn = 0;
  const amongFirst = () => drawn++ < FIRST_CARDS;
  const card = (home: HomeOnGaff) => (
    <Card
      key={home.id}
      first={amongFirst()}
      home={home}
      today={today}
      filters={filters}
      saved={saver.signedIn && saver.savedRefs.includes(home.id)}
      signedIn={saver.signedIn}
      back={back}
      onMap={beside}
      newSince={seenBefore}
    />
  );
  // BA-15 (M75): a development's alike homes are one card per type, as their own step after
  // search has found and ordered the homes (the matcher never sees it).
  const shown = (group: Alike<HomeOnGaff>) =>
    group.kind === 'one' ? (
      card(group.home)
    ) : (
      <AlikeCard
        key={group.key}
        homes={group.homes}
        today={today}
        onMap={beside}
        early={amongFirst()}
      />
    );
  const save = worthKeeping(filtersToKeep(filters))
    ? {
        query,
        words,
        signedIn: saver.signedIn,
        keptId: saver.signedIn ? (saver.kept?.id ?? null) : null,
        back,
      }
    : null;
  const empty = fits.length + close.length + nearest.length === 0;
  const actions = (
    <div className={styles.ordering}>
      {save && (!empty || beside) ? <SaveSearchChip key={query} {...save} /> : null}
      {!empty ? (
        <OrderMenu
          current={searchCopy.orders[order]}
          short={searchCopy.shortOrders[order]}
          options={ordersFor(near).map((each) => ({
            label: searchCopy.orders[each],
            href: searchHref(filters, { ...keep, order: each }),
            current: each === order,
          }))}
        />
      ) : null}
      {mapAvailable ? (
        <Link
          prefetch={false}
          className={styles.resultAction}
          href={searchHref(filters, { ...keep, map: !beside })}
        >
          {beside ? (
            <List size={16} aria-hidden="true" />
          ) : (
            <MapIcon size={16} aria-hidden="true" />
          )}
          {beside ? mapWords.showList : mapWords.showMap}
        </Link>
      ) : null}
    </div>
  );
  // UX-SR-59: what nothing fitting is called. A search that only says where has no filter to
  // miss: no home is there.
  const asks = asksOfHomes(filters);
  const noneTitle = !searching
    ? searchCopy.noHomes.title
    : asks
      ? searchCopy.empty.title
      : searchCopy.empty.titleHere;
  // With nothing close and nothing nearby, the empty state: save the search, or start again
  // from where it looks.
  const emptyActions = searching ? (
    <div className={styles.emptyActions}>
      {save && !beside ? <TellMeWhen key={query} primary {...save} /> : null}
      {/* Q88: where a search looks is one of its filters: "Clear filters" clears them all. */}
      <ButtonLink variant="quiet" href={searchHref({}, keep)}>
        {searchCopy.empty.clear}
      </ButtonLink>
    </div>
  ) : undefined;

  return (
    <div className={styles.results}>
      <RestoreResults />
      {fits.length > 0 ? (
        <section className={styles.section} aria-labelledby="homes-fit">
          <div className={styles.heading}>
            <h2 id="homes-fit" className="type-title">
              <span aria-live="polite">
                {searching ? (
                  homesHeading(fits.length)
                ) : (
                  <>
                    <span className={styles.long}>{searchCopy.nationwide}</span>
                    <span className={styles.short}>{searchCopy.nationwideShort}</span>
                  </>
                )}
              </span>
            </h2>
            {actions}
          </div>
          <HomeGrid comparison labelledBy="homes-fit" beside={beside}>
            {groupAlike(fits).map((group) => shown(group))}
          </HomeGrid>
        </section>
      ) : close.length + nearest.length > 0 ? (
        // UX-SR-59: there are homes to show instead, so this is a heading over them, not a stop.
        <div className={styles.heading}>
          <h2 className="type-title">{noneTitle}</h2>
          {actions}
        </div>
      ) : (
        <>
          {mapAvailable ? (
            <div className={styles.heading}>
              <h2 className="type-title">{homesHeading(0)}</h2>
              {actions}
            </div>
          ) : null}
          <div className={styles.empty}>
            <EmptyState icon={SearchX} title={noneTitle} action={emptyActions}>
              <p>
                {!searching
                  ? searchCopy.noHomes.text
                  : asks
                    ? searchCopy.empty.text
                    : searchCopy.empty.textHere}
              </p>
            </EmptyState>
          </div>
        </>
      )}
      {close.length > 0 ? (
        <section className={styles.section} aria-labelledby="homes-close">
          <div className={styles.heading}>
            <h2 id="homes-close" className="type-title">
              {searchCopy.close}
            </h2>
          </div>
          <HomeGrid comparison labelledBy="homes-close" beside={beside}>
            {groupAlike(close.map((each) => each.home)).map((group) => shown(group))}
          </HomeGrid>
        </section>
      ) : null}
      {nearest.length > 0 ? (
        <section className={styles.section} aria-labelledby="homes-nearest">
          <h2 id="homes-nearest" className="type-title">
            {searchCopy.nearest}
          </h2>
          <HomeGrid comparison labelledBy="homes-nearest" beside={beside}>
            {nearest.map((each) => card(each.home))}
          </HomeGrid>
        </section>
      ) : null}
    </div>
  );
}

/**
 * UX-SR-6, Q86: the home's photos (the cover first, the rest to look through in place), the
 * heart, and a line a question: the rent, what it is, where, when it's available, and when it
 * was listed.
 */
function Card({
  home,
  today,
  filters,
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
      title={words.listingTitle ?? words.rent.figure}
      titleNote={words.listingTitle ? undefined : words.rent.per}
      rentAboveTitle={words.listingTitle ? words.rent : undefined}
      facts={words.facts}
      line={words.listingTitle ? undefined : words.where}
      when={words.available}
      // "New today" on the photo says when it was listed: the last line doesn't say it again.
      listed={listedToday ? undefined : words.listed}
      // UX-SR-27: listed today, in Ireland. UX-SR-49: or since they last looked at this search.
      tag={
        listedToday
          ? searchCopy.newToday
          : newSince && home.liveAt > newSince
            ? searchCopy.newSince
            : undefined
      }
      logo={home.logo}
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
 * this" and when the newest was listed. It opens the type on
 * the development's page, where each home has its own page. Saving is done per home, there.
 */
function AlikeCard({
  homes,
  today,
  onMap,
  early,
}: {
  homes: readonly HomeOnGaff[];
  today: string;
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
      details={[developmentCopy.search.alike(homes.length)]}
      listed={cardListed(newest)}
      logo={first.logo}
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
