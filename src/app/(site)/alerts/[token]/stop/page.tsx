import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { savedCopy } from '@/copy/saved';
import { alertPaths } from '@/server/saved/emails';
import { searchForLink } from '@/server/saved/searches';
import { Outcome } from '@/ui/Outcome';
import { SubmitButton } from '@/ui/SubmitButton';
import { stopAlertsAction } from '../../actions';
import styles from '../../alerts.module.css';

export const metadata: Metadata = { title: savedCopy.stop.title, robots: { index: false } };
export const dynamic = 'force-dynamic';

const c = savedCopy.stop;

/**
 * UX-SR-10, UX-SR-29: "Stop these", in every alert, with no sign-in. Opening the link changes
 * nothing; the page's one button stops the emails. A link already used (the search is gone)
 * says what the button would: the emails have stopped.
 */
export default async function StopAlerts({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const found = await searchForLink(token);
  if (found.state !== 'found') redirect('/alerts/stopped?held=email');
  return (
    <div className={styles.page}>
      <Outcome tone="info" title={c.title} headingLevel={1}>
        <p>{found.held === 'profile' ? c.profile : c.email}</p>
        <form action={stopAlertsAction.bind(null, token)} className={styles.action}>
          <SubmitButton fullWidth="phone">{c.action}</SubmitButton>
        </form>
        {found.confirmed ? (
          <p>
            <Link href={alertPaths.often(token)}>{c.often}</Link>
          </p>
        ) : null}
      </Outcome>
    </div>
  );
}
