'use client';

import { useState } from 'react';
import { renterChecksCopy } from '@/copy/home-checks';
import { type RefereeIs, refereeIs } from '@/domain/home-checks/references';
import { Button } from '@/ui/Button';
import { FieldError, TextField } from '@/ui/Field';
import { formClass } from '@/ui/Form';
import { Sheet } from '@/ui/Sheet';
import { SubmitButton } from '@/ui/SubmitButton';
import { useSend } from '@/ui/useSend';
import { nameRefereeAction } from '../home-check-actions';
import styles from './enquiry.module.css';

const copy = renterChecksCopy.reference;

/** Their last landlord, or an employer or a college: a name and an email, and they're asked. */
export function NameReferee({
  token,
  startsAs,
  first,
}: {
  token: string;
  /** Somebody who didn't answer makes "someone else" the likely next one. */
  startsAs: RefereeIs;
  first: boolean;
}) {
  const [state, action] = useSend(
    nameRefereeAction.bind(null, token),
    renterChecksCopy.pay.problems.failed!,
  );
  const [is, setIs] = useState<RefereeIs>(startsAs);
  const [choosing, setChoosing] = useState(false);
  return (
    <>
      {is === 'landlord' ? null : <p className={styles.personName}>{copy.titles[is]}</p>}
      <form action={action} className={formClass} noValidate key={state.attempt ?? 0}>
        <input type="hidden" name="is" value={is} />
        <TextField
          name="name"
          label={copy.name}
          autoComplete="off"
          defaultValue={state.values?.name}
          error={state.errors?.name}
        />
        <TextField
          name="email"
          label={copy.email}
          type="email"
          autoComplete="off"
          hint={copy.line}
          defaultValue={state.values?.email}
          error={state.errors?.email}
        />
        {state.errors?.form ? <FieldError id="ask-referee">{state.errors.form}</FieldError> : null}
        <SubmitButton
          variant={first ? 'primary' : 'secondary'}
          fullWidth
          pendingLabel={copy.asking}
        >
          {copy.ask}
        </SubmitButton>
      </form>
      <Button variant="quiet" fullWidth aria-haspopup="dialog" onClick={() => setChoosing(true)}>
        {copy.else}
      </Button>
      <Sheet open={choosing} onClose={() => setChoosing(false)} title={copy.whoTitle}>
        <div className={formClass}>
          {refereeIs.map((each) => (
            <Button
              key={each}
              variant="secondary"
              fullWidth
              onClick={() => {
                setIs(each);
                setChoosing(false);
              }}
            >
              {copy.who[each]}
            </Button>
          ))}
        </div>
      </Sheet>
    </>
  );
}

/** Somebody has been asked already, and the renter would rather it were somebody else. */
export function AskSomeoneElse({ token }: { token: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="quiet" fullWidth aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {copy.change}
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title={copy.whoTitle}>
        <NameReferee token={token} startsAs="landlord" first />
      </Sheet>
    </>
  );
}
