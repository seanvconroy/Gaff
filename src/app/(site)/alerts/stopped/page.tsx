import type { Metadata } from 'next';
import { savedCopy } from '@/copy/saved';
import { ButtonLink } from '@/ui/Button';
import { Outcome } from '@/ui/Outcome';
import styles from '../alerts.module.css';

export const metadata: Metadata = { title: savedCopy.stopped.title, robots: { index: false } };

/** UX-SR-43, Q83: "Unsubscribe" worked. Where the searches still are. */
export default function AlertsStopped() {
  return (
    <div className={styles.page}>
      <Outcome tone="success" title={savedCopy.stopped.title} headingLevel={1}>
        <p>{savedCopy.stopped.text}</p>
        <div className={styles.action}>
          <ButtonLink href="/" variant="primary">
            {savedCopy.stopped.action}
          </ButtonLink>
        </div>
      </Outcome>
    </div>
  );
}
