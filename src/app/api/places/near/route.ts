import { NextResponse } from 'next/server';
import { roughPlaceForRequest } from '@/server/search/nearby';
import { nearWhere, type WhereSuggestions } from '@/server/search/where';

export const dynamic = 'force-dynamic';

/**
 * Q85: "Near you", in the search box before anything is typed: the county this request came
 * from, while it has a home on Gaff. It is worked out from the rough place the host gives for
 * the connection (ADR-0035), for this one answer: nothing is stored or logged, the answer is
 * never kept by a CDN or the browser, and the finest thing it says is a county. Where the place
 * isn't known (locally, outside Ireland, or with `SEARCH_NEARBY=off`) it is an empty list.
 */
export async function GET() {
  const body: WhereSuggestions = await nearWhere(await roughPlaceForRequest());
  return NextResponse.json(body, { headers: { 'Cache-Control': 'private, no-store' } });
}
