'use client';

import { X } from 'lucide-react';
import { useState } from 'react';
import { applyingCopy } from '@/copy/applying';
import { LONGEST_WORDS } from '@/domain/applying/applying';
import { Avatar } from '@/ui/Avatar';
import { Button } from '@/ui/Button';
import { FieldError, TextArea, TextField } from '@/ui/Field';
import { formClass } from '@/ui/Form';
import { Sheet } from '@/ui/Sheet';
import { SubmitButton } from '@/ui/SubmitButton';
import { useSend } from '@/ui/useSend';
import { applyAction } from '../applying-actions';
import styles from './enquiry.module.css';

const copy = applyingCopy.apply;

interface Adult {
  fullName: string;
  email: string;
}

/**
 * "Would you like to live here?": who's moving in, a few words, and "Apply". Someone who has
 * said it's one person isn't asked who else.
 */
export function Apply({
  token,
  name,
  email,
  isAlone,
}: {
  token: string;
  name: string;
  email: string;
  isAlone: boolean;
}) {
  const [state, action] = useSend(applyAction.bind(null, token), copy.failed);
  const [others, setOthers] = useState<readonly Adult[]>([]);
  const [isReady, setReady] = useState(isAlone);
  const [adding, setAdding] = useState(false);
  const words = (
    <>
      {others.map((each) => (
        <span key={each.email}>
          <input type="hidden" name="fullName" value={each.fullName} />
          <input type="hidden" name="email" value={each.email} />
        </span>
      ))}
      <TextArea
        name="words"
        label={copy.words}
        placeholder={copy.wordsExample}
        rows={3}
        maxLength={LONGEST_WORDS}
      />
      {state.errors?.form ? <FieldError id="apply-error">{state.errors.form}</FieldError> : null}
      <SubmitButton fullWidth>{copy.button}</SubmitButton>
      <p className={styles.foot}>{copy.foot}</p>
    </>
  );
  return (
    <div className={styles.pick}>
      <ul className={styles.people} aria-label={copy.who}>
        <li className={styles.person}>
          <Avatar name={name} />
          <span className={styles.personName}>{copy.you}</span>
        </li>
        {others.map((each) => (
          <li key={each.email} className={styles.person}>
            <Avatar name={each.fullName} />
            <span className={styles.personName}>{each.fullName}</span>
            <button
              type="button"
              className={styles.remove}
              aria-label={copy.remove(each.fullName)}
              onClick={() => setOthers((now) => now.filter((one) => one !== each))}
            >
              <X size={20} strokeWidth={1.75} aria-hidden="true" />
            </button>
          </li>
        ))}
      </ul>
      <Button
        variant={isReady ? 'secondary' : 'primary'}
        fullWidth
        aria-haspopup="dialog"
        onClick={() => setAdding(true)}
      >
        {others.length > 0 ? copy.addAnother : copy.add}
      </Button>
      {isReady ? (
        <form action={action} className={formClass}>
          {words}
        </form>
      ) : (
        <Button variant="quiet" fullWidth onClick={() => setReady(true)}>
          {copy.justMe}
        </Button>
      )}
      <Sheet
        open={adding}
        onClose={() => setAdding(false)}
        title={copy.sheet}
        description={copy.sheetLine}
      >
        <AddAdult
          taken={[email, ...others.map((each) => each.email)]}
          add={(adult) => {
            setOthers((now) => [...now, adult]);
            setReady(true);
            setAdding(false);
          }}
        />
      </Sheet>
    </div>
  );
}

function AddAdult({
  taken,
  add,
}: {
  /** Their own email first, then whoever has been added. */
  taken: readonly string[];
  add: (adult: Adult) => void;
}) {
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({});
  return (
    <form
      noValidate
      className={formClass}
      onChange={() => setErrors({})}
      onSubmit={(event) => {
        event.preventDefault();
        const form = new FormData(event.currentTarget);
        const fullName = String(form.get('adultName') ?? '').trim();
        const email = String(form.get('adultEmail') ?? '').trim();
        const at = taken.findIndex((each) => each.toLowerCase() === email.toLowerCase());
        const problems = {
          name: fullName ? undefined : copy.nameMissing,
          email: !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
            ? copy.emailMissing
            : at === 0
              ? copy.emailYours
              : at > 0
                ? copy.emailTwice
                : undefined,
        };
        setErrors(problems);
        if (!problems.name && !problems.email) add({ fullName, email });
      }}
    >
      <TextField name="adultName" label={copy.name} error={errors.name} autoComplete="off" />
      <TextField
        name="adultEmail"
        label={copy.email}
        type="email"
        inputMode="email"
        error={errors.email}
        autoComplete="off"
      />
      <Button type="submit" variant="primary" fullWidth>
        {copy.addButton}
      </Button>
    </form>
  );
}
