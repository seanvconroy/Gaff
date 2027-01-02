'use client';

import { ChevronRight } from 'lucide-react';
import { Avatar } from './Avatar';
import styles from './Households.module.css';

export interface Household {
  id: string;
  /** "Ana and Luís". */
  name: string;
  /** "2 people · 15 March · two years". */
  told: string | null;
  /** Their own words, if they wrote any. */
  words: string | null;
}

/**
 * Households applying for a home, in the order they applied: names, what they told us and their
 * own words. Nothing sorts or marks them (product rule 3). With `onPick`, each row opens the one
 * thing to do with it.
 */
export function Households({
  label,
  households,
  onPick,
}: {
  label: string;
  households: readonly Household[];
  onPick?: (household: Household) => void;
}) {
  return (
    <ul className={styles.list} aria-label={label}>
      {households.map((household) => {
        const inside = (
          <>
            <Avatar name={household.name} />
            <span className={styles.words}>
              <span className={styles.name}>{household.name}</span>
              {household.told ? <span className={styles.told}>{household.told}</span> : null}
              {household.words ? <span>“{household.words}”</span> : null}
            </span>
          </>
        );
        return (
          <li key={household.id} className={styles.item}>
            {onPick ? (
              <button
                type="button"
                className={styles.row}
                aria-haspopup="dialog"
                onClick={() => onPick(household)}
              >
                {inside}
                <ChevronRight
                  className={styles.chevron}
                  size={20}
                  strokeWidth={1.75}
                  aria-hidden="true"
                />
              </button>
            ) : (
              <div className={styles.row}>{inside}</div>
            )}
          </li>
        );
      })}
    </ul>
  );
}
