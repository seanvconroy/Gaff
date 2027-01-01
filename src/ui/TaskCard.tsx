import type { ReactNode } from 'react';
import { StatusPill, type PillTone } from './StatusPill';
import styles from './TaskCard.module.css';

/**
 * One home, and the one thing it needs: where the letting is in a pill, the address, what has
 * happened as the heading, a line, then at most one button with a quiet one under it. The same
 * at every width. It is finished without a photo.
 */
export function TaskCard({
  id,
  pill,
  tone = 'neutral',
  address,
  title,
  children,
  actions,
}: {
  /** Names the card by its heading. */
  id: string;
  pill: string;
  tone?: PillTone;
  address: string;
  title: string;
  /** The line under the heading. */
  children?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <article className={styles.card} aria-labelledby={id}>
      <StatusPill tone={tone} large>
        {pill}
      </StatusPill>
      <div className={styles.words}>
        <p className={styles.address}>{address}</p>
        <h2 id={id} className="type-display-mobile">
          {title}
        </h2>
        {children ? <p className={styles.line}>{children}</p> : null}
      </div>
      {actions ? <div className={styles.actions}>{actions}</div> : null}
    </article>
  );
}
