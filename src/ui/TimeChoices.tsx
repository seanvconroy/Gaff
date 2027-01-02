'use client';

import styles from './TimeChoices.module.css';

/**
 * Times to pick one from, under each day: real radios, so they work with a keyboard, a screen
 * reader and a form with no script. Where there's one day, the page's own words name it.
 */
export function TimeChoices({
  name,
  legend,
  days,
  onChange,
}: {
  name: string;
  /** What's being picked, for a screen reader where there's one day. */
  legend: string;
  days: ReadonlyArray<{ label: string; times: ReadonlyArray<{ value: string; label: string }> }>;
  onChange?: (value: string) => void;
}) {
  return (
    <div className={styles.days}>
      {days.map((day) => (
        <fieldset key={day.label} className={styles.fieldset}>
          <legend className={days.length === 1 ? 'visually-hidden' : styles.legend}>
            {days.length === 1 ? legend : day.label}
          </legend>
          <div className={styles.times}>
            {day.times.map((time) => (
              <label key={time.value} className={styles.time}>
                <input
                  className={styles.input}
                  type="radio"
                  name={name}
                  value={time.value}
                  required
                  onChange={() => onChange?.(time.value)}
                />
                {time.label}
              </label>
            ))}
          </div>
        </fieldset>
      ))}
    </div>
  );
}
