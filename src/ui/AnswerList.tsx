'use client';

import { useFormStatus } from 'react-dom';
import styles from './AnswerList.module.css';

/**
 * A question answered in one tap: each answer is a button that sends it, with nothing to press
 * after. Inside a form, so it works with no script too.
 */
export function AnswerList({
  name,
  label,
  answers,
}: {
  name: string;
  /** The question, which names the group. */
  label: string;
  answers: ReadonlyArray<{ value: string; label: string }>;
}) {
  const { pending, data } = useFormStatus();
  return (
    <div className={styles.answers} role="group" aria-label={label}>
      {answers.map((answer) => (
        <button
          key={answer.value}
          type="submit"
          name={name}
          value={answer.value}
          className={styles.answer}
          disabled={pending}
          data-pressed={pending && data?.get(name) === answer.value ? '' : undefined}
        >
          {answer.label}
        </button>
      ))}
    </div>
  );
}
