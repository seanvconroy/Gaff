import type { ReactNode } from 'react';
import { StatusPill, type PillTone } from './StatusPill';
import styles from './TaskCard.module.css';

/**
 * One home, and the one thing it needs: where the letting is in a pill, the address, what has
 * happened as the heading, a line, then at most one button with a quiet one under it. The same
 * at every width. It is finished without a photo, and with one the photo is its top.
 */
export function TaskCard({
  id,
  pill,
  tone = 'neutral',
  address,
  title,
  photo,
  children,
  more,
  details,
  actions,
}: {
  /** Names the card by its heading. */
  id: string;
  pill: string;
  tone?: PillTone;
  address: string;
  title: string;
  photo?: string | null;
  /** The line under the heading. */
  children?: ReactNode;
  /** A menu of the rest of what can be done, at the top corner. */
  more?: ReactNode;
  /** What the card holds, under its words: a day's times, or who to tick. */
  details?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <article className={styles.card} aria-labelledby={id}>
      {photo ? (
        // A home's own photo, already sized where it is stored; the address is beside it.
        // eslint-disable-next-line @next/next/no-img-element
        <img className={styles.photo} src={photo} alt="" />
      ) : null}
      <div className={styles.top}>
        <StatusPill tone={tone} large>
          {pill}
        </StatusPill>
        {more}
      </div>
      <div className={styles.words}>
        <p className={styles.address}>{address}</p>
        <h2 id={id} className="type-display-mobile">
          {title}
        </h2>
        {children ? <p className={styles.line}>{children}</p> : null}
      </div>
      {details}
      {actions ? <div className={styles.actions}>{actions}</div> : null}
    </article>
  );
}

/** Two answers to one question, side by side: "Yes" and "No", or two quiet choices. */
export function Pair({ children }: { children: ReactNode }) {
  return <div className={styles.pair}>{children}</div>;
}
