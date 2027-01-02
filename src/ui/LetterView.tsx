import type { Letter } from '@/domain/messages/letter';
import { PRIVACY_LINK } from '@/domain/messages/letter';
import styles from './LetterView.module.css';

/**
 * An email a renter gets, as they'll see it: the same parts, in the same order, as the email
 * itself. Its button and links are drawn and go nowhere, since this is a picture of it.
 */
export function LetterView({ letter }: { letter: Letter }) {
  return (
    <article className={styles.letter} aria-label={letter.heading}>
      <p className={styles.from}>
        {letter.from.logo ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img className={styles.logo} src={letter.from.logo} alt="" width={32} height={32} />
        ) : null}
        {letter.from.name}
      </p>
      <p className="type-title">{letter.heading}</p>
      <p>{letter.greeting}</p>
      {letter.lines.map((line) => (
        <p key={line}>{line}</p>
      ))}
      {letter.answers.map(({ question, answer }) => (
        <p key={question}>
          <span className={styles.muted}>{question}</span>
          <br />
          <strong>{answer}</strong>
        </p>
      ))}
      {letter.ask ? <p>{letter.ask}</p> : null}
      {letter.home ? (
        <div className={styles.home}>
          {letter.home.photo ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img className={styles.photo} src={letter.home.photo} alt="" width={72} height={72} />
          ) : null}
          <p>
            <strong>{letter.home.address}</strong>
            {letter.home.line ? (
              <>
                <br />
                <span className={styles.muted}>{letter.home.line}</span>
              </>
            ) : null}
          </p>
        </div>
      ) : null}
      {letter.papers?.map(({ label }) => (
        <p key={label} className={styles.link}>
          {label}
        </p>
      ))}
      <p className={styles.button}>{letter.button.label}</p>
      {letter.link ? <p className={styles.link}>{letter.link.label}</p> : null}
      <p className={`${styles.small} ${styles.muted}`}>{letter.small}</p>
      <p className={styles.muted}>{PRIVACY_LINK}</p>
    </article>
  );
}
