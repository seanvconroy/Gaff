import { NextResponse, type NextRequest } from 'next/server';
import { dropOffers } from '@/domain/search/count';
import { filtersFromParams } from '@/domain/search/filters';
import { countHomes } from '@/server/search/homes';
import { resolveSearch } from '@/server/search/where';

export const dynamic = 'force-dynamic';

/**
 * UX-SR-19, UX-SR-20: how many homes fit the search the query holds, as a search's own address
 * does (UX-SR-12), for the Filters sheet's button; and, when none fits, up to two filters to
 * drop with what dropping each gives. Two numbers and the names of filters: nothing about any
 * home, and nothing about anyone. The search is counted and let go, like any search (UX-SR-11).
 * The same answer for everyone, so the CDN may keep it for a moment.
 */
export async function GET(request: NextRequest) {
  const asked = filtersFromParams(Object.fromEntries(request.nextUrl.searchParams));
  const { filters, g } = await resolveSearch(asked);
  const count = await countHomes(filters, g);
  return NextResponse.json(
    { fits: count.fits, offers: dropOffers(count, filters) },
    { headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' } },
  );
}
