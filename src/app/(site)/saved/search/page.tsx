import { redirect } from 'next/navigation';
import { safeNextPath } from '@/domain/auth/next-path';
import { currentUser } from '@/server/auth/member';

export const dynamic = 'force-dynamic';

/**
 * "Save search", for someone who wasn't signed in (Q83): sign-in brings them here, and they're
 * back on the search they were saving, where the sheet opens. Signed out still, it sends them to
 * sign in first, and back here after. Nothing is shown here, and nothing is saved here: the
 * sheet asks how often first.
 *
 * Only the search's own address is in this address, never anything about the person.
 */
export default async function SaveSearchAfterSignIn({
  searchParams,
}: {
  searchParams: Promise<{ back?: string }>;
}) {
  const back = safeNextPath((await searchParams).back) ?? '/';
  if (!(await currentUser())) {
    const here = `/saved/search?${new URLSearchParams({ back })}`;
    redirect(`/sign-in?${new URLSearchParams({ next: here })}`);
  }
  redirect(back);
}
