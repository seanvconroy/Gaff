'use client';

import { Check, ChevronDown, SlidersHorizontal } from 'lucide-react';
import type { ReactNode } from 'react';
import styles from './FilterChips.module.css';

/**
 * What a search asks, as chips (section 8, "Search box with chips"; UX-SR-3, UX-SR-17, UX-SR-33):
 * first a "Filters" chip, which opens all of them as ordinary controls and says how many are in
 * use, then one chip per filter. A chip that is set carries its value in the selected tint; one
 * that isn't yet is plain, with what it asks ("Move in").
 *
 * There are two kinds. One opens that filter's own choices, and has a chevron: it tells its
 * owner which button was pressed, so the choices can open beside it. The other (`toggle`) is a
 * yes or no asked of a home ("Parking"): one press turns it on, another turns it off, and it is
 * a pressed button with a tick while it's on.
 *
 * The row is one line at every width: it scrolls sideways, with a fade, where it doesn't fit.
 * Each chip is 36px to look at and 44px to press. Below 900px "Filters" is its icon and its
 * count alone, to leave the row to the filters themselves; its name is still read out.
 * `extra` is one more chip, straight after Filters, for the search's own action ("Save
 * search"): build it with `filterChipClass`, and `filterChipWideOnly` for the part of its words
 * that a phone drops.
 */
export const filterChipClass = styles.chip!;
export const filterChipWideOnly = styles.wideOnly!;

export interface FilterChip {
  key: string;
  label: string;
  /** False: not set yet, so it says what it asks, not a value. */
  applied?: boolean;
  /** A yes or no: pressing it turns it on or off, and opens nothing. */
  toggle?: boolean;
}

export function FilterChips({
  label,
  filtersLabel,
  count = 0,
  countSuffix,
  chips,
  extra,
  onFilters,
  onChip,
}: {
  /** What the row is, for screen readers: "What Gaff understood". */
  label: string;
  filtersLabel: string;
  /** How many filters are in use, shown on "Filters". Nothing is shown for none. */
  count?: number;
  /** What the number counts, said after it for screen readers: "in use". */
  countSuffix?: string;
  chips: ReadonlyArray<FilterChip>;
  extra?: ReactNode;
  /** "Filters" was pressed: the button itself, for focus to come back to. */
  onFilters: (from: HTMLElement) => void;
  /** A chip was pressed: its key, and the button itself, for what opens beside it. */
  onChip: (key: string, from: HTMLElement) => void;
}) {
  return (
    <div className={styles.scroller}>
      <ul className={styles.row} aria-label={label}>
        <li>
          <button
            type="button"
            className={styles.chip}
            aria-haspopup="dialog"
            onClick={(event) => onFilters(event.currentTarget)}
          >
            <SlidersHorizontal size={16} strokeWidth={2} aria-hidden="true" />
            <span className={styles.wideOnly}>{filtersLabel}</span>
            {count > 0 ? (
              <span className={styles.count}>
                {count}
                {countSuffix ? <span className="visually-hidden"> {countSuffix}</span> : null}
              </span>
            ) : null}
          </button>
        </li>
        {extra ? <li>{extra}</li> : null}
        {chips.map((chip) => {
          const on = chip.applied !== false;
          return (
            <li key={chip.key}>
              {chip.toggle ? (
                <button
                  type="button"
                  className={`${styles.chip} ${on ? styles.applied : ''}`}
                  aria-pressed={on}
                  onClick={(event) => onChip(chip.key, event.currentTarget)}
                >
                  {on ? <Check size={16} strokeWidth={2.5} aria-hidden="true" /> : null}
                  <span>{chip.label}</span>
                </button>
              ) : (
                <button
                  type="button"
                  className={`${styles.chip} ${on ? styles.applied : ''}`}
                  aria-haspopup="dialog"
                  onClick={(event) => onChip(chip.key, event.currentTarget)}
                >
                  <span>{chip.label}</span>
                  <ChevronDown size={16} strokeWidth={2} aria-hidden="true" />
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
