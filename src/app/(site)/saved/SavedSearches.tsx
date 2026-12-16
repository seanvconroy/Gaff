'use client';

import Link from 'next/link';
import { useTransition } from 'react';
import { savedCopy } from '@/copy/saved';
import { type AlertFrequency, alertFrequencies } from '@/domain/saved/saved';
import { Button } from '@/ui/Button';
import { SelectField } from '@/ui/Field';
import { StatusPill } from '@/ui/StatusPill';
import { SummaryList } from '@/ui/SummaryList';
import { useToast } from '@/ui/Toast';
import { removeSearchAction, setFrequencyAction } from './actions';
import styles from './saved.module.css';

const c = savedCopy.page;

/** A saved search as Saved and Profile show it: its chips in words, and where it opens. */
export interface SearchRow {
  id: string;
  /** "Greystones, Co. Wicklow · 2 bedrooms · Up to €2,000 a month" */
  words: string;
  /** The search's own address: Search opens on it. */
  href: string;
  /** "Saved Tuesday 17 November" */
  saved: string;
  /** M86, UX-SR-32: as soon as one is listed, once a day, once a week, or no emails. */
  frequency: AlertFrequency;
  /** UX-SR-35: how many homes that fit were listed since they last opened it. */
  newHomes: number;
}

/**
 * Saved searches (UX-SR-10, UX-SR-35; Profile's "What you're looking for"): each as its chips,
 * which open search on them; how many homes are new since they last looked; how often it emails,
 * changed here; and "Remove", which takes it off at once. Nothing else is kept with a search.
 */
export function SavedSearchList({ searches }: { searches: readonly SearchRow[] }) {
  const toast = useToast();
  const [, startTransition] = useTransition();
  return (
    <SummaryList
      rows={searches.map((search) => ({
        label: (
          <>
            {/* Opening a search marks it as looked at, so it is never opened ahead of a press. */}
            <Link href={search.href} prefetch={false}>
              {search.words}
            </Link>
            {search.newHomes > 0 ? (
              <>
                {' '}
                <StatusPill tone="info" large>
                  {c.newHomes(search.newHomes)}
                </StatusPill>
              </>
            ) : null}
          </>
        ),
        value: (
          <span className={styles.searchValue}>
            <SelectField
              name="frequency"
              idScope={search.id}
              label={
                <>
                  {c.howOften}
                  <span className="visually-hidden"> {search.words}</span>
                </>
              }
              width="medium"
              defaultValue={search.frequency}
              options={alertFrequencies.map((value) => ({
                value,
                label: savedCopy.howOften[value],
              }))}
              onChange={(event) => {
                const to = event.target.value as AlertFrequency;
                startTransition(async () => {
                  await setFrequencyAction(search.id, to);
                  toast.show({ message: c.changedTo[to] });
                });
              }}
            />
            <span className={styles.quiet}>{search.saved}</span>
          </span>
        ),
        action: (
          <Button
            variant="quiet"
            onClick={() =>
              startTransition(async () => {
                await removeSearchAction(search.id);
                toast.show({ message: savedCopy.page.removedSearch });
              })
            }
          >
            {savedCopy.page.remove}
            <span className="visually-hidden"> {search.words}</span>
          </Button>
        ),
      }))}
    />
  );
}
