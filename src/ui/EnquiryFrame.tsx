import type { ReactNode } from 'react';
import { PRIVACY_LINK } from '@/domain/messages/letter';
import { Avatar } from './Avatar';
import styles from './EnquiryFrame.module.css';

/**
 * A renter's own page on the new letting side: whoever lets the home at the top, the home, one
 * line that says where they stand, and one button. At the foot, who they're dealing with and
 * how to reach them. Phone first, and the same at every width. It is finished without a photo.
 */
export function EnquiryFrame({
  from,
  photo,
  progress,
  address,
  title,
  line,
  action,
  children,
}: {
  from: { name: string; logo: string | null; small: ReactNode; privacyUrl: string };
  photo: string | null;
  /** How far along they are, once they have asked to view: `name` says it in words. */
  progress?: { step: number; of: number; name: string };
  /** Shown above the title, where the title is something else. */
  address?: string;
  title: string;
  line?: string | null;
  /** The one button. */
  action?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <div className={styles.page} data-density="comfortable">
      <header className={styles.header}>
        <div className={`${styles.inner} ${styles.from}`}>
          {from.logo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className={styles.logo} src={from.logo} alt="" />
          ) : (
            <Avatar name={from.name} tone="strong" />
          )}
          <p className={styles.name}>{from.name}</p>
        </div>
      </header>
      <main className={`${styles.inner} ${styles.main}`}>
        {photo ? (
          // The home's own photo, already sized where it is stored.
          // eslint-disable-next-line @next/next/no-img-element
          <img className={styles.photo} src={photo} alt="" />
        ) : null}
        {progress ? (
          <div className={styles.progress} role="img" aria-label={progress.name}>
            {Array.from({ length: progress.of }, (_, i) => (
              <span key={i} className={i < progress.step ? styles.reached : styles.ahead} />
            ))}
          </div>
        ) : null}
        <div className={styles.words}>
          {address ? <p className={styles.muted}>{address}</p> : null}
          <h1 className="type-display-mobile">{title}</h1>
          {line ? <p className={styles.muted}>{line}</p> : null}
        </div>
        {children}
        {action ? <div className={styles.action}>{action}</div> : null}
      </main>
      <footer className={`${styles.inner} ${styles.footer}`}>
        <p>{from.small}</p>
        <a className={styles.privacy} href={from.privacyUrl}>
          {PRIVACY_LINK}
        </a>
      </footer>
    </div>
  );
}

/** Something they asked, small, with its answer under it. */
export function Told({ question, answer }: { question: string; answer: string }) {
  return (
    <div className={styles.told}>
      <p className={styles.muted}>{question}</p>
      <p className={styles.answer}>{answer}</p>
    </div>
  );
}
