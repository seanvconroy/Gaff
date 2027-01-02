'use client';

import { useState } from 'react';
import { enquiryPageCopy as copy } from '@/copy/enquiry-page';
import { Chips } from '@/ui/Chips';
import { FieldError } from '@/ui/Field';
import { formClass } from '@/ui/Form';
import { Sheet } from '@/ui/Sheet';
import { SubmitButton } from '@/ui/SubmitButton';
import { useSend } from '@/ui/useSend';
import { changeToldAction } from '../enquiry-actions';
import styles from './enquiry.module.css';

/** "2 people · 1 March · no pets", with a word that changes it. */
export function ChangeTold({
  token,
  told,
  questions,
}: {
  token: string;
  told: string;
  questions: ReadonlyArray<{
    question: string;
    label: string;
    chosen: string;
    choices: ReadonlyArray<{ value: string; label: string }>;
  }>;
}) {
  const [state, action] = useSend(changeToldAction.bind(null, token), copy.changeFailed);
  // Open until what was sent is saved: each answer from the server has an `attempt` of its own.
  const attempt = state.attempt ?? 0;
  const [openedAt, setOpenedAt] = useState<number | null>(null);
  const open = openedAt !== null && (openedAt === attempt || state.errors !== undefined);
  return (
    <div className={styles.told}>
      <p>{told}</p>
      <button
        type="button"
        className={styles.change}
        aria-haspopup="dialog"
        onClick={() => setOpenedAt(attempt)}
      >
        {copy.change}
      </button>
      <Sheet open={open} onClose={() => setOpenedAt(null)} title={copy.changeTitle}>
        <form action={action} className={formClass}>
          {questions.map((each) => (
            <Chips
              key={`${each.question}-${each.chosen}`}
              name={each.question}
              legend={each.label}
              wrap
              defaultValue={each.chosen}
              options={each.choices}
            />
          ))}
          {state.errors?.form ? (
            <FieldError id="change-error">{state.errors.form}</FieldError>
          ) : null}
          <SubmitButton fullWidth>{copy.save}</SubmitButton>
        </form>
      </Sheet>
    </div>
  );
}
