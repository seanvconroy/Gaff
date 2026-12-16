import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { savedCopy, searchWords } from '@/copy/saved';
import { filtersToParams } from '@/domain/search/filters';
import { searchForLink } from '@/server/saved/searches';
import { nameKey, placeNames } from '@/server/search/where';
import { Outcome } from '@/ui/Outcome';
import { SubmitButton } from '@/ui/SubmitButton';
import { confirmSearchAction } from '../actions';
import styles from '../alerts.module.css';

export const metadata: Metadata = { title: savedCopy.confirm.title, robots: { index: false } };
export const dynamic = 'force-dynamic';

const c = savedCopy.confirm;

/**
 * UX-SR-10, UX-SR-29: the link in the one email a signed-out person gets. Opening it changes
 * nothing: it shows the search and one button, and the button confirms the address is theirs.
 * So a mail filter that opens every link confirms nothing for anyone.
 */
export default async function ConfirmSearch({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const found = await searchForLink(token);
  if (found.state !== 'found' || found.held !== 'email') redirect('/alerts/expired');
  if (found.confirmed) {
    const query = new URLSearchParams(filtersToParams(found.filters)).toString();
    redirect(`/alerts/confirmed${query ? `?${query}` : ''}`);
  }
  const names = await placeNames([found.filters]);
  const words = searchWords(found.filters, new Date(), names.get(nameKey(found.filters)) ?? '');
  const often = found.frequency === 'off' ? 'instant' : found.frequency;
  return (
    <div className={styles.page}>
      <Outcome tone="info" title={c.title} headingLevel={1}>
        {words ? <p className={styles.search}>{words}</p> : null}
        <p>{c.text[often]}</p>
        <form action={confirmSearchAction.bind(null, token)} className={styles.action}>
          <SubmitButton fullWidth="phone">{c.action}</SubmitButton>
        </form>
      </Outcome>
    </div>
  );
}
