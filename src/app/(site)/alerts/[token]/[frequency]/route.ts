import { NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

/**
 * M86, UX-SR-29: the switch at the foot of an alert sent before "Change how often" had a page
 * of its own ("/alerts/<token>/daily"). It changes nothing now: it opens that page with its
 * choice picked, and the page's button saves it.
 */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ token: string; frequency: string }> },
): Promise<Response> {
  const { token, frequency } = await params;
  const to = new URL(`/alerts/${encodeURIComponent(token)}/often`, request.url);
  to.searchParams.set('to', frequency);
  return NextResponse.redirect(to);
}
