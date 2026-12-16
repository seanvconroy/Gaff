import { NextResponse, type NextRequest } from 'next/server';
import { filtersFromParams } from '@/domain/search/filters';
import { priceChart } from '@/domain/search/prices';
import { env } from '@/lib/env';
import { rentsOnGaff } from '@/server/search/query';
import { resolveSearch } from '@/server/search/where';

export const dynamic = 'force-dynamic';

/**
 * UX-SR-41: the price chart for the search the query holds, as a search's own address does
 * (UX-SR-12): the line's two ends and how many homes are in each bar, counted over the homes
 * that fit everything else asked, whatever their rent. Numbers about homes, and nothing about
 * anyone; the search is counted and let go (UX-SR-11). The same answer for everyone, so the CDN
 * may keep it for a moment.
 *
 * Q78: where the chart is off (`SEARCH_PRICE_CHART`), there is none to give and nothing is
 * counted.
 */
export async function GET(request: NextRequest) {
  if (env().SEARCH_PRICE_CHART !== 'on') return NextResponse.json({ chart: null });
  const asked = filtersFromParams(Object.fromEntries(request.nextUrl.searchParams));
  const { filters, g } = await resolveSearch(asked);
  const rents = await rentsOnGaff(filters, g);
  return NextResponse.json(
    { chart: priceChart(rents.map((cents) => Math.round(cents / 100))) },
    { headers: { 'Cache-Control': 'public, s-maxage=30, stale-while-revalidate=60' } },
  );
}
