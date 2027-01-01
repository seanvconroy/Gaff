import { redirect } from 'next/navigation';
import type { ReactNode } from 'react';
import { requirePerson } from '@/server/context/current-person';
import { AppShell } from '../_shell/AppShell';

export const dynamic = 'force-dynamic';

/**
 * The new letting side: one screen, with the wordmark and the account menu and nothing else to
 * find your way round. Only for an organisation Gaff's team has switched on; anyone else who
 * lets is on Today, as before.
 */
export default async function MyHomesLayout({ children }: { children: ReactNode }) {
  const person = await requirePerson();
  if (!person.member) redirect('/welcome');
  if (!person.member.newLettingSince) redirect('/today');
  return (
    <AppShell side="letting" bare>
      {children}
    </AppShell>
  );
}
