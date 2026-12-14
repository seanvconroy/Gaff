import { NextResponse, type NextRequest } from 'next/server';
import { filtersFromParams, readBBox } from '@/domain/search/filters';
import { mapPins } from '@/server/search/map';

export const dynamic = 'force-dynamic';

/**
 * M57, M117: the pins for the search the query holds, as a search's own address does
 * (UX-SR-12): an id (the public reference), a point and the rent of each home that fits. No
 * personal data. Every pin of the search when there are no more than 2,000, which the page
 * has from its first load (`SearchView`); past that, the pins in the map's view (`view`: west, south, east,
 * north). The same answer for everyone, so the CDN may keep it for a moment.
 */
export async function GET(request: NextRequest) {
  const params = request.nextUrl.searchParams;
  // Without a view: every pin of the search. A view that can't be read is refused.
  const view = params.has('view') ? readBBox(params.get('view')) : null;
  if (params.has('view') && !view) return new Response(null, { status: 400 });
  const filters = filtersFromParams(Object.fromEntries(params));
  return NextResponse.json(await mapPins(filters, view), {
    headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' },
  });
}
