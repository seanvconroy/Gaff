import styles from './Exchange.module.css';

/** What someone asks and what they're told, as it looks to them: an example, never a real one. */
export function Exchange({
  asked,
  answered,
  when,
}: {
  asked: string;
  answered: string;
  when: string;
}) {
  return (
    <figure className={styles.exchange}>
      <p className={styles.asked}>
        <span className="visually-hidden">They ask: </span>
        {asked}
      </p>
      <p className={styles.answered}>
        <span className="visually-hidden">Gaff answers: </span>
        {answered}
      </p>
      <figcaption className={`type-small ${styles.when}`}>{when}</figcaption>
    </figure>
  );
}
