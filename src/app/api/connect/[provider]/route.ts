import { type NextRequest, NextResponse } from 'next/server';
import { isMailboxProvider } from '@/domain/mailboxes/mailboxes';
import { env } from '@/lib/env';
import { currentUser } from '@/server/auth/member';
import { cameBack } from '@/server/mailboxes/connect';

export const dynamic = 'force-dynamic';

/** Where Outlook and Gmail send someone back to, once they've signed in there, or haven't. */
export async function GET(
  request: NextRequest,
  { params }: { params: Promise<{ provider: string }> },
): Promise<Response> {
  const { provider } = await params;
  if (!isMailboxProvider(provider)) return new Response(null, { status: 404 });
  const user = await currentUser();
  const to = user ? await cameBack(user.id, provider, request.nextUrl.searchParams) : '/connect';
  return NextResponse.redirect(new URL(to, env().APP_URL), 303);
}
