'use client';

import { Minus, Plus } from 'lucide-react';
import { useId, useState } from 'react';
import styles from './Stepper.module.css';

/**
 * A stepper (section 8, "Stepper"; Q74): one value moved a step at a time with two buttons,
 * for a short run of values in order (bedrooms: Any, 1+, 2+ …). What it asks is on the left and
 * the control on the right, on one line at every width. Nothing opens and nothing is typed: one
 * press is one step. Each button is a 44px target, and goes quiet at its end of the run.
 *
 * It is a group named by its label; the value is read out as it changes, and is sent with a
 * form under `name` like any field's.
 */
export function Stepper({
  name,
  label,
  steps,
  defaultValue = '',
  fewer,
  more,
  onChange,
}: {
  name: string;
  /** What is asked: "Bedrooms". */
  label: string;
  /** The values in order, each with what it is called: `{ value: '', label: 'Any' }` first. */
  steps: ReadonlyArray<{ value: string; label: string }>;
  defaultValue?: string;
  /** The two buttons' names, for a screen reader: "Fewer: Bedrooms", "More: Bedrooms". */
  fewer: string;
  more: string;
  onChange?: (value: string) => void;
}) {
  const labelId = useId();
  const [at, setAt] = useState(() =>
    Math.max(
      0,
      steps.findIndex((step) => step.value === defaultValue),
    ),
  );
  const move = (by: number) => {
    const next = Math.min(steps.length - 1, Math.max(0, at + by));
    if (next === at) return;
    setAt(next);
    onChange?.(steps[next]!.value);
  };
  return (
    <div role="group" aria-labelledby={labelId} className={styles.stepper}>
      <span id={labelId} className={styles.label}>
        {label}
      </span>
      <div className={styles.control}>
        <button
          type="button"
          className={styles.button}
          aria-label={fewer}
          disabled={at === 0}
          onClick={() => move(-1)}
        >
          <Minus size={18} strokeWidth={2} aria-hidden="true" />
        </button>
        <output className={styles.value} aria-live="polite">
          {steps[at]!.label}
        </output>
        <button
          type="button"
          className={styles.button}
          aria-label={more}
          disabled={at === steps.length - 1}
          onClick={() => move(1)}
        >
          <Plus size={18} strokeWidth={2} aria-hidden="true" />
        </button>
      </div>
      <input type="hidden" name={name} value={steps[at]!.value} />
    </div>
  );
}
