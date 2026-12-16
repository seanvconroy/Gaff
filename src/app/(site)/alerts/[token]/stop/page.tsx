import type { Metadata } from 'next';
import Link from 'next/link';
import { redirect } from 'next/navigation';
import { savedCopy } from '@/copy/saved';
import { alertPaths } from '@/server/saved/emails';
import { linkFindsSearch } from '@/server/saved/searches';
import { Outcome } from '@/ui/Outcome';
import { SubmitButton } from '@/ui/SubmitButton';
import { stopAlertsAction } from '../../actions';
import styles from '../../alerts.module.css';

export const metadata: Metadata = { title: savedCopy.stop.title, robots: { index: false } };
export const dynamic = 'force-dynamic';

const c = savedCopy.stop;

/**
 * UX-SR-43, Q83: "Unsubscribe", in every alert, with no sign-in. Opening the link changes
 * nothing; the page's one button stops the emails. A link whose search has been removed says
 * what the button would: they're unsubscribed.
 */
export default async function StopAlerts({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  if (!(await linkFindsSearch(token))) redirect('/alerts/stopped');
  return (
    <div className={styles.page}>
      <Outcome tone="info" title={c.title} headingLevel={1}>
        <p>{c.text}</p>
        <form action={stopAlertsAction.bind(null, token)} className={styles.action}>
          <SubmitButton fullWidth="phone">{c.action}</SubmitButton>
        </form>
        <p>
          <Link href={alertPaths.manage}>{c.manage}</Link>
        </p>
      </Outcome>
    </div>
  );
}
