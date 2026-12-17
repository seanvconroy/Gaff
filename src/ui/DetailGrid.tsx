import type { ReactNode } from 'react';
import styles from './DetailGrid.module.css';

export interface Detail {
  label: string;
  value: ReactNode;
}

/**
 * Short facts as pairs, a quiet label over its value (section 8, "Detail grid"; UX-LS-5, Q89): a
 * letting's terms on a home's page. Two across on a phone and three on a desktop, so a handful
 * are read at a glance and none needs a sentence.
 */
export function DetailGrid({ details }: { details: readonly Detail[] }) {
  return (
    <dl className={styles.grid}>
      {details.map((detail) => (
        <div key={detail.label} className={styles.cell}>
          <dt className={styles.label}>{detail.label}</dt>
          <dd className={styles.value}>{detail.value}</dd>
        </div>
      ))}
    </dl>
  );
}
