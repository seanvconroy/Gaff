'use client';

import { useState } from 'react';
import { enquiryPageCopy as copy } from '@/copy/enquiry-page';
import { FieldError } from '@/ui/Field';
import { SubmitButton } from '@/ui/SubmitButton';
import { TimeChoices } from '@/ui/TimeChoices';
import { useSend } from '@/ui/useSend';
import { bookAction } from '../enquiry-actions';
import styles from './enquiry.module.css';

/** The times that are free, and a button that says the one picked. */
export function PickTime({
  token,
  days,
  moves,
}: {
  token: string;
  days: ReadonlyArray<{ label: string; times: ReadonlyArray<{ value: string; label: string }> }>;
  /** They have a time already, and this is another. */
  moves: boolean;
}) {
  const [state, action] = useSend(bookAction.bind(null, token), copy.changeFailed);
  const [picked, setPicked] = useState('');
  // A time that has gone since isn't picked any more.
  const time = days.flatMap((day) => day.times).find((each) => each.value === picked);
  return (
    <form action={action} className={styles.pick}>
      <TimeChoices name="time" legend={copy.pick.button} days={days} onChange={setPicked} />
      {state.errors?.form ? <FieldError id="pick-error">{state.errors.form}</FieldError> : null}
      <SubmitButton fullWidth>
        {time ? (moves ? copy.booked.move : copy.pick.book)(time.label) : copy.pick.button}
      </SubmitButton>
    </form>
  );
}
