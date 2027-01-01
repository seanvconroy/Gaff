import { type NextRequest, NextResponse } from 'next/server';
import { env } from '@/lib/env';
import { approvalCameBack } from '@/server/mailboxes/connect';

export const dynamic = 'force-dynamic';

/** Where Microsoft sends an IT person back to. They need no account with Gaff. */
export async function GET(request: NextRequest): Promise<Response> {
  const isApproved = await approvalCameBack(request.nextUrl.searchParams);
  return NextResponse.redirect(
    new URL(isApproved ? '/approved' : '/approved?no=1', env().APP_URL),
    303,
  );
}
