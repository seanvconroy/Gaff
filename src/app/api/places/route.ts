import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { popularWhere, suggestWhere, type WhereSuggestions } from '@/server/search/where';

export const dynamic = 'force-dynamic';

const query = z.string().trim().max(60).catch('');

/**
 * M56, M121, M124 (ADR-0018): place suggestions as a renter types under "Where", from Gaff's own
 * place index; with nothing typed, the popular places that have a home on Gaff (Q85). The same
 * answer for everyone, with nothing about who asked, so the CDN may keep it for a few minutes. What was
 * typed goes nowhere else: no map or address provider sees it (rule 10), and it is never logged
 * (a place nobody found is counted, without digits, in `place_misses`).
 */
export async function GET(request: NextRequest) {
  const typed = query.parse(request.nextUrl.searchParams.get('q') ?? '');
  // UX-SR-14: the search bar asks as a sentence is typed, so what it finds nothing for may be a
  // word about the renter, not a place nobody found: it is never counted.
  const fromBar = request.nextUrl.searchParams.get('bar') === '1';
  const body: WhereSuggestions = typed
    ? await suggestWhere(typed, { countMisses: !fromBar })
    : await popularWhere();
  return NextResponse.json(body, {
    headers: { 'Cache-Control': 'public, s-maxage=600, stale-while-revalidate=86400' },
  });
}
