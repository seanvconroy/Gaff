'use client';

import { Check, ChevronRight, CircleAlert, Clock } from 'lucide-react';
import styles from './CheckRows.module.css';

export interface CheckRow {
  id: string;
  /** What came back, in a few words: "Always paid on time". */
  title: string;
  line: string | null;
  /** `look`: something in it is for a person to weigh up, and `title` or `line` says so. */
  state: 'done' | 'look' | 'waiting';
  /** The state in words, so it's never the mark alone. */
  stateLabel: string;
}

const marks = { done: Check, look: CircleAlert, waiting: Clock } as const;

/**
 * What has come back about a household, for whoever lets the home: a mark, what it comes down to,
 * and where it's from. Each row opens the detail. Nothing adds them up (product rule 1).
 */
export function CheckRows({
  label,
  rows,
  onPick,
}: {
  label: string;
  rows: readonly CheckRow[];
  onPick: (id: string) => void;
}) {
  return (
    <ul className={styles.list} aria-label={label}>
      {rows.map(({ id, title, line, state, stateLabel }) => {
        const Mark = marks[state];
        return (
          <li key={id} className={styles.item}>
            <button
              type="button"
              className={styles.row}
              aria-haspopup="dialog"
              onClick={() => onPick(id)}
            >
              <span className={`${styles.mark} ${styles[state]}`}>
                <Mark size={16} strokeWidth={2.5} aria-hidden="true" />
              </span>
              <span className={styles.words}>
                <span className={styles.title}>{title}</span>
                {line ? <span className={styles.line}>{line}</span> : null}
                <span className={state === 'look' ? styles.toLookAt : 'visually-hidden'}>
                  {stateLabel}
                </span>
              </span>
              <ChevronRight
                className={styles.chevron}
                size={20}
                strokeWidth={1.75}
                aria-hidden="true"
              />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
