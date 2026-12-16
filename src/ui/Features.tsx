'use client';

import {
  Building2,
  Car,
  Check,
  Flame,
  ShowerHead,
  Trees,
  Utensils,
  WashingMachine,
  Wifi,
  Wind,
  type LucideIcon,
} from 'lucide-react';
import { useState } from 'react';
import { Button } from './Button';
import styles from './Features.module.css';
import { Sheet } from './Sheet';

/** What a feature is, for its icon. `fact` is anything in the lister's own words. */
export type FeatureKind =
  | 'parking'
  | 'ensuites'
  | 'floor'
  | 'heating'
  | 'outdoorSpace'
  | 'washing_machine'
  | 'dryer'
  | 'dishwasher'
  | 'broadband'
  | 'fact';

export interface Feature {
  kind: FeatureKind;
  text: string;
}

const icons: Record<FeatureKind, LucideIcon> = {
  parking: Car,
  ensuites: ShowerHead,
  floor: Building2,
  heating: Flame,
  outdoorSpace: Trees,
  washing_machine: WashingMachine,
  dryer: Wind,
  dishwasher: Utensils,
  broadband: Wifi,
  fact: Check,
};

function List({ items }: { items: readonly Feature[] }) {
  return (
    <ul className={styles.list}>
      {items.map((item) => {
        const Icon = icons[item.kind];
        return (
          <li key={`${item.kind}:${item.text}`} className={styles.item}>
            <Icon size={24} strokeWidth={1.5} aria-hidden="true" />
            <span>{item.text}</span>
          </li>
        );
      })}
    </ul>
  );
}

/**
 * What a home has, each with its icon (section 8, "Features"; UX-LS-2, Q87): the first few, two
 * across on a desktop, and one button that opens them all in a sheet, as Airbnb's "What this
 * place offers" does. With no more than `shown`, there is no button.
 */
export function Features({
  items,
  shown = 6,
  title,
  showAll,
}: {
  items: readonly Feature[];
  shown?: number;
  /** The sheet's title: "Features". */
  title: string;
  /** "Show all 12". */
  showAll: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <div className={styles.features}>
      <List items={items.slice(0, shown)} />
      {items.length > shown ? (
        <>
          <div>
            <Button variant="secondary" onClick={() => setOpen(true)}>
              {showAll}
            </Button>
          </div>
          <Sheet open={open} onClose={() => setOpen(false)} title={title}>
            <div className={styles.all}>
              <List items={items} />
            </div>
          </Sheet>
        </>
      ) : null}
    </div>
  );
}
