import { NextResponse } from 'next/server';
import { stopAlerts } from '@/server/saved/searches';

export const dynamic = 'force-dynamic';

/**
 * UX-SR-43: where a mail app's own "Unsubscribe" posts (the "List-Unsubscribe" header of every
 * alert, RFC 8058). One press there stops the emails, as "Stop these" does. It answers a POST
 * alone, and always the same way, so nothing learns from it whether a token was ever real.
 */
export async function POST(
  _request: Request,
  { params }: { params: Promise<{ token: string }> },
): Promise<Response> {
  const { token } = await params;
  await stopAlerts(token);
  return new NextResponse(null, { status: 200 });
}

/** Opened rather than posted to: the page that asks first. It changes nothing. */
export async function GET(
  request: Request,
  { params }: { params: Promise<{ token: string }> },
): Promise<Response> {
  const { token } = await params;
  return NextResponse.redirect(new URL(`/alerts/${encodeURIComponent(token)}/stop`, request.url));
}
