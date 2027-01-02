'use client';

import { Check, ChevronRight, Clock } from 'lucide-react';
import Link from 'next/link';
import { CopyButton } from './CopyButton';
import styles from './Rows.module.css';

/** Who has done something and who hasn't yet, by name: the signatures on a lease. */
export function TickRows({
  label,
  rows,
  done,
  notYet,
}: {
  label: string;
  rows: ReadonlyArray<{ name: string; isDone: boolean }>;
  /** The state in words: never the mark alone. */
  done: string;
  notYet: string;
}) {
  return (
    <ul className={styles.list} aria-label={label}>
      {rows.map(({ name, isDone }) => (
        <li key={name} className={styles.row}>
          <span className={`${styles.mark} ${isDone ? styles.done : ''}`}>
            {isDone ? (
              <Check size={16} strokeWidth={2.5} aria-hidden="true" />
            ) : (
              <Clock size={16} strokeWidth={2.5} aria-hidden="true" />
            )}
          </span>
          <span className={styles.title}>{name}</span>
          <span className={styles.end}>{isDone ? done : notYet}</span>
        </li>
      ))}
    </ul>
  );
}

/** Jobs still to do, each a page of its own, with the day it's due. */
export function LinkRows({
  label,
  rows,
}: {
  label: string;
  rows: ReadonlyArray<{ href: string; title: string; line: string | null; newTab?: boolean }>;
}) {
  return (
    <ul className={styles.list} aria-label={label}>
      {rows.map(({ href, title, line, newTab }) => {
        const inside = (
          <>
            <span className={styles.words}>
              <span className={styles.title}>{title}</span>
              {line ? <span className={styles.line}>{line}</span> : null}
            </span>
            <ChevronRight size={20} strokeWidth={1.75} aria-hidden="true" />
          </>
        );
        return (
          <li key={href} className={styles.item}>
            {newTab ? (
              <a className={styles.row} href={href} target="_blank" rel="noopener">
                {inside}
              </a>
            ) : (
              <Link className={styles.row} href={href}>
                {inside}
              </Link>
            )}
          </li>
        );
      })}
    </ul>
  );
}

/** Answers to take somewhere else, each with a button that copies it. */
export function CopyRows({
  label,
  rows,
}: {
  label: string;
  /** `value` null: `instead` says where it comes from, and there's nothing to copy. */
  rows: ReadonlyArray<{ name: string; value: string | null; instead?: string }>;
}) {
  return (
    <dl className={styles.list} aria-label={label}>
      {rows.map(({ name, value, instead }) => (
        <div key={name} className={styles.row}>
          <dt className={styles.line}>{name}</dt>
          <dd className={value === null ? styles.instead : styles.value}>{value ?? instead}</dd>
          {value === null ? null : (
            <dd className={styles.copy}>
              <CopyButton value={value} variant="quiet" what={name} />
            </dd>
          )}
        </div>
      ))}
    </dl>
  );
}
