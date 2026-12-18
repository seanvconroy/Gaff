'use client';

import { ChevronDown, ChevronRight, SlidersHorizontal } from 'lucide-react';
import { useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { breakpointPx } from '@/styles/tokens';
import { Sheet } from './Sheet';
import styles from './FilterChips.module.css';

export interface FilterChip {
  key: string;
  label: string;
  title: string;
  detail?: string;
  short?: string;
  applied: boolean;
  pinned?: boolean | 'desktop';
}

const desktop = () => window.matchMedia(`(width > ${breakpointPx}px)`);
function watchWidth(update: () => void) {
  const match = desktop();
  match.addEventListener('change', update);
  return () => match.removeEventListener('change', update);
}

/**
 * Measure the actual translated labels, including icons, after a font or width change.
 * Reserve space for Filters, the pinned controls and, only when needed, the overflow count.
 * A denser layout wins only when it reveals another whole group.
 */
function fit(row: HTMLUListElement, chips: readonly FilterChip[]) {
  const elements = Array.from(row.children);
  const firstExtra = chips.findIndex((c) => !c.pinned);
  const fixed = firstExtra < 0 ? chips.length : firstExtra;
  const extra = chips.slice(fixed);
  let best = -1;
  let density = 'wrap';
  for (const size of ['regular', 'compact']) {
    row.dataset.density = size;
    const gap = parseFloat(getComputedStyle(row).columnGap);
    const widths = elements.map((el) => el.getBoundingClientRect().width + gap);
    let room = row.clientWidth + gap - widths.at(-1)!;
    for (let i = 0; i < fixed; i++) room -= widths[i]!;
    for (let n = 0; n <= extra.length; n++) {
      if (n > 0) room -= widths[fixed + n - 1]!;
      if (room < (n < extra.length ? widths.at(-2)! : 0)) continue;
      if (n > best) {
        best = n;
        density = size;
      }
    }
    if (best === extra.length) break;
  }
  row.dataset.density = density;
  return extra.slice(Math.max(0, best)).map((c) => c.key);
}

export function FilterChips({
  label,
  filtersLabel,
  moreLabel,
  chips: groups,
  onFilters,
  onChip,
}: {
  label: string;
  filtersLabel: string;
  moreLabel: string;
  chips: readonly FilterChip[];
  onFilters: (from: HTMLElement) => void;
  onChip: (key: string, from: HTMLElement) => void;
}) {
  // DOM order is visual and keyboard order. A desktop-only primary group becomes an
  // ordinary applied group on mobile, in its normal position among the other filters.
  const wide = useSyncExternalStore(
    watchWidth,
    () => desktop().matches,
    () => false,
  );
  const chips = useMemo(
    () =>
      groups
        .map((c) => ({ ...c, pinned: c.pinned === true || (wide && c.pinned === 'desktop') }))
        .filter((c) => c.pinned || c.applied)
        .sort((a, b) => Number(b.pinned) - Number(a.pinned)),
    [groups, wide],
  );
  const row = useRef<HTMLUListElement>(null);
  const more = useRef<HTMLButtonElement>(null);
  const [hidden, setHidden] = useState<string[]>([]);
  const [open, setOpen] = useState(false);
  const overflow = chips.filter((c) => hidden.includes(c.key));
  useLayoutEffect(() => {
    const rail = row.current!;
    const update = () => {
      const next = fit(rail, chips);
      // Once every group fits, rotating back must not reopen a dismissed sheet.
      if (next.length === 0) setOpen(false);
      setHidden((previous) => (previous.join() === next.join() ? previous : next));
    };
    update();
    const observer = new ResizeObserver(update);
    observer.observe(rail);
    document.fonts.addEventListener('loadingdone', update);

    return () => {
      observer.disconnect();
      document.fonts.removeEventListener('loadingdone', update);
    };
  }, [chips]);

  return (
    <>
      <ul className={styles.row} aria-label={label} ref={row}>
        {chips.map((chip) => (
          <li key={chip.key} data-overflow={hidden.includes(chip.key) || undefined}>
            <button
              type="button"
              className={styles.chip}
              data-applied={chip.applied || undefined}
              aria-haspopup="dialog"
              aria-label={
                chip.detail && !chip.detail.startsWith(chip.label)
                  ? chip.label + ', ' + chip.detail
                  : chip.detail
              }
              onClick={(event) => onChip(chip.key, event.currentTarget)}
            >
              <span>{!wide && chip.short ? chip.short : chip.label}</span>
              <ChevronDown size={16} aria-hidden="true" />
            </button>
          </li>
        ))}
        <li data-overflow={!overflow.length || undefined}>
          <button
            ref={more}
            type="button"
            className={styles.chip}
            data-applied
            data-count
            aria-haspopup="dialog"
            aria-label={`+${overflow.length} · ${moreLabel}`}
            onClick={() => setOpen(true)}
          >
            +{overflow.length}
          </button>
        </li>
        <li>
          <button
            type="button"
            className={styles.chip}
            aria-haspopup="dialog"
            onClick={(e) => onFilters(e.currentTarget)}
          >
            <SlidersHorizontal size={16} aria-hidden="true" />
            {filtersLabel}
          </button>
        </li>
      </ul>
      {open && overflow.length > 0 ? (
        <Sheet
          open
          title={moreLabel}
          onClose={() => {
            setOpen(false);
            requestAnimationFrame(() => more.current?.focus());
          }}
        >
          {overflow.map((chip) => (
            <button
              type="button"
              key={chip.key}
              className={styles.entry}
              aria-haspopup="dialog"
              onClick={() => {
                setOpen(false);
                onChip(chip.key, more.current!);
              }}
            >
              <span>
                <span className={styles.caption}>{chip.title}</span>
                {chip.detail}
              </span>
              <ChevronRight size={16} aria-hidden="true" />
            </button>
          ))}
        </Sheet>
      ) : null}
    </>
  );
}
