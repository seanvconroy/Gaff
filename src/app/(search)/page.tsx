import type { Metadata } from 'next';
import { headers } from 'next/headers';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { searchCopy } from '@/copy/search';
import { firstScreenRedirect } from '@/domain/navigation/context';
import { isLikelyBot } from '@/domain/map/robots';
import {
  filtersFromParams,
  hasFilters,
  orderFromParams,
  searchHref,
} from '@/domain/search/filters';
import { canonicalSearchPath } from '@/domain/search/place-pages';
import { mapSettings } from '@/lib/map';
import { currentPerson } from '@/server/context/current-person';
import { enquiriesNeedingThem } from '@/server/renter/enquiries';
import { savedHomeRefs } from '@/server/saved/homes';
import { openKeptSearch } from '@/server/saved/searches';
import { coldMark } from '@/server/ops/cold';
import { resolveSearch } from '@/server/search/where';
import type { Saver } from '../(site)/_search/Results';
import { SearchView } from '../(site)/_search/SearchView';
import styles from '../(site)/_search/search.module.css';

type Query = Record<string, string | string[] | undefined>;

coldMark('page_code');

/**
 * M58, as far as places' pages go (BA-12): a search for a place alone has that place's page as
 * its canonical address. Every other search is never indexed: the first screen says "noindex"
 * whatever the deployment (next.config.ts, src/app/layout.tsx).
 */
export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Query>;
}): Promise<Metadata> {
  const { filters, where } = await resolveSearch(filtersFromParams(await searchParams));
  const canonical = canonicalSearchPath(filters, where);
  return { title: searchCopy.title, ...(canonical ? { alternates: { canonical } } : {}) };
}

/**
 * The public site's first screen, and Search on the renting side (UX-SR-1 to UX-SR-9, UX-NV-19,
 * UX-NV-20): the search, in the header, and the homes. Who is sent on from here, and
 * where, is `firstScreenRedirect`: someone letting goes to Today (UX-HM-1), and someone with no
 * context yet to first run (UX-AC-6).
 *
 * A search is its address (UX-SR-12): the filters' values and nothing else. Nobody needs an
 * account, and nothing is recorded against anyone (UX-SR-11).
 *
 * UX-SR-8, M57 (BA-5, Q51): on demand, the map beside the results above 900px and on its own below
 * it, on Google Maps where it's set up (the stand-in otherwise). The list is complete without it.
 * There is no map for robots (M132), or where the map is switched off (M135).
 */
export default async function FirstScreen({ searchParams }: { searchParams: Promise<Query> }) {
  coldMark('page');
  const [person, query] = await Promise.all([currentPerson(), searchParams]);
  coldMark('person');
  // UX-RH-2: a renter opening Gaff (arriving from outside it, or signing in) opens on Enquiries
  // when a home needs them. Tapping Search in the bar comes from one of Gaff's own pages. Q85: an
  // address that asks a search is that search, never "opening Gaff": a link to one, or the
  // search someone signed in to save.
  const opening =
    person?.side === 'renting' &&
    query.view !== 'map' &&
    !hasFilters(filtersFromParams(query)) &&
    (await arrivingFromOutside())
      ? { needsThem: await enquiriesNeedingThem(person.userId) }
      : null;
  const rent = query.rent === '1' ? '1' : undefined;
  const onwards = firstScreenRedirect(
    person && {
      side: person.side,
      newLetting: person.context?.side === 'letting' && person.context.newLetting,
    },
    { rent },
    opening,
  );
  if (onwards) redirect(onwards);

  // A place the index doesn't know is left out of the search (UX-SR-12).
  const { filters, g, placeName, where, places } = await resolveSearch(filtersFromParams(query));
  coldMark('search');
  const searching = hasFilters(filters);
  const unclear = query.unclear === '1' && !searching;
  // States table: the words were nearly a place's name, so its name is offered.
  const maybe = unclear ? await resolveSearch(filtersFromParams({ where: query.maybe })) : null;
  // M132: no map for robots, so Google's script never loads and no map load is billed for them.
  const robot = isLikelyBot((await headers()).get('user-agent'));
  const map = robot ? null : mapSettings();
  // Location suggestions can use the rough county. A search without a place covers Ireland
  // in both views, so opening the map never changes which homes match.
  const showMap = Boolean(map && query.view === 'map');
  // WP-23: the hearts and "Save search" know what this person already keeps.
  const saver: Saver = person
    ? {
        signedIn: true,
        savedRefs: await savedHomeRefs(person.userId),
        kept: searching ? await openKeptSearch(person.userId, filters) : null,
      }
    : { signedIn: false };
  return (
    <SearchView
      question={searchCopy.question}
      filters={filters}
      g={g}
      placeName={placeName}
      where={where}
      places={places}
      saver={saver}
      map={map}
      showMap={showMap}
      keepRent={rent === '1'}
      order={orderFromParams(query)}
      understood={
        unclear ? (
          // Q85: what happened, then what to do: the place it nearly was, or what to try.
          <p className={styles.unclear} role="status">
            {searchCopy.unclear}{' '}
            {maybe?.where ? (
              <Link href={searchHref(maybe.filters, { map: showMap, rent: rent === '1' })}>
                {searchCopy.didYouMean(maybe.placeName)}
              </Link>
            ) : (
              searchCopy.unclearTry
            )}
          </p>
        ) : null
      }
    />
  );
}

/** Whether this request came from outside Gaff's own pages, or from signing in. */
async function arrivingFromOutside(): Promise<boolean> {
  const list = await headers();
  const referer = list.get('referer');
  if (!referer) return true;
  try {
    const from = new URL(referer);
    return from.host !== list.get('host') || from.pathname.startsWith('/sign-in');
  } catch {
    return true;
  }
}
