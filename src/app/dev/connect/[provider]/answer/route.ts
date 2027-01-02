import { type NextRequest, NextResponse } from 'next/server';
import { mailboxIsStandIn } from '@/adapters/mailbox';
import { sealStandInAccount, standInMailboxPath } from '@/adapters/mailbox/stand-in';
import { bareAddress, isMailboxProvider } from '@/domain/mailboxes/mailboxes';
import { env } from '@/lib/env';
import { requireDevTools } from '@/server/dev/gate';

export const dynamic = 'force-dynamic';

/** Answers as Outlook or Gmail would: a redirect to Gaff's own callback, and nowhere else. */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ provider: string }> },
): Promise<Response> {
  await requireDevTools();
  const { provider } = await params;
  if (!isMailboxProvider(provider) || !mailboxIsStandIn(provider)) {
    return new Response(null, { status: 404 });
  }
  const form = await request.formData();
  const answer = String(form.get('answer'));
  const approving = form.get('approve') === '1';
  const to = new URL(`/api/connect/${provider}${approving ? '/approved' : ''}`, env().APP_URL);
  to.searchParams.set('state', String(form.get('state') ?? ''));
  if (answer !== 'yes') {
    to.searchParams.set('error', answer === 'needs_it' ? 'needs_it' : 'access_denied');
  } else if (approving) {
    to.searchParams.set('admin_consent', 'True');
  } else {
    const account = bareAddress(String(form.get('account') ?? ''));
    if (!account) {
      const again = new URL(standInMailboxPath(provider), env().APP_URL);
      again.searchParams.set('state', String(form.get('state') ?? ''));
      again.searchParams.set('problem', '1');
      return NextResponse.redirect(again, 303);
    }
    to.searchParams.set('code', sealStandInAccount({ account, work: form.get('work') === 'yes' }));
  }
  return NextResponse.redirect(to, 303);
}
