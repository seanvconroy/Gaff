import styles from './DayTimes.module.css';

/** A day's viewing times and who has each, read down the day like a diary. */
export function DayTimes({
  days,
  free,
}: {
  days: ReadonlyArray<{
    heading: string | null;
    times: ReadonlyArray<{ time: string; who: string | null }>;
  }>;
  /** What a time with nobody in it says. */
  free: string;
}) {
  return (
    <div className={styles.days}>
      {days.map((day, i) => (
        <section key={day.heading ?? i}>
          {day.heading ? <h3 className={styles.heading}>{day.heading}</h3> : null}
          <ul className={styles.times}>
            {day.times.map(({ time, who }) => (
              <li key={time} className={styles.time}>
                <span>{time}</span>
                <span className={who ? styles.who : styles.free}>{who ?? free}</span>
              </li>
            ))}
          </ul>
        </section>
      ))}
    </div>
  );
}
