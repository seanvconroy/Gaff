'use client';

import { ChevronDown, SlidersHorizontal } from 'lucide-react';
import type { ReactNode } from 'react';
import styles from './FilterChips.module.css';

/**
 * What a search asks, as chips (section 8, "Search box with chips"; UX-SR-3, UX-SR-17): first a
 * "Filters" chip, which opens all of them as ordinary controls and says how many are in use,
 * then one chip per filter, which opens that one. A chip that is set carries its value in the
 * selected tint; one that isn't yet is plain, with what it asks ("Move in"). The row is one line
 * at every width: it scrolls sideways, with a fade, where it doesn't fit. Each chip is 36px to
 * look at and 44px to press. `extra` is one more chip, straight after Filters, for the search's own action ("Save
 * search"): build it with `filterChipClass`.
 */
export const filterChipClass = styles.chip!;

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
  chips: ReadonlyArray<{
    key: string;
    label: string;
    /** False: not set yet, so it says what it asks, not a value. */
    applied?: boolean;
  }>;
  extra?: ReactNode;
  onFilters: () => void;
  onChip: (key: string) => void;
}) {
  return (
    <div className={styles.scroller}>
      <ul className={styles.row} aria-label={label}>
        <li>
          <button type="button" className={styles.chip} aria-haspopup="dialog" onClick={onFilters}>
            <SlidersHorizontal size={16} strokeWidth={2} aria-hidden="true" />
            <span>{filtersLabel}</span>
            {count > 0 ? (
              <span className={styles.count}>
                {count}
                {countSuffix ? <span className="visually-hidden"> {countSuffix}</span> : null}
              </span>
            ) : null}
          </button>
        </li>
        {extra ? <li>{extra}</li> : null}
        {chips.map((chip) => (
          <li key={chip.key}>
            <button
              type="button"
              className={`${styles.chip} ${chip.applied === false ? '' : styles.applied}`}
              aria-haspopup="dialog"
              onClick={() => onChip(chip.key)}
            >
              <span>{chip.label}</span>
              <ChevronDown size={16} strokeWidth={2} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
