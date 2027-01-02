'use client';

import { useState } from 'react';
import { renterChecksCopy } from '@/copy/home-checks';
import { Button } from '@/ui/Button';
import { FieldError, TextField } from '@/ui/Field';
import { formClass } from '@/ui/Form';
import { Sheet } from '@/ui/Sheet';
import { SubmitButton } from '@/ui/SubmitButton';
import { useSend } from '@/ui/useSend';
import { sendLinkAction } from '../home-check-actions';

const copy = renterChecksCopy.partner;

/** Somebody moving in with them never got their email, or it went to the wrong place. */
export function PartnerLink({
  token,
  partner,
}: {
  token: string;
  partner: { memberId: string; name: string; email: string; hasStarted: boolean };
}) {
  const { memberId, name, email, hasStarted } = partner;
  const [state, action] = useSend(
    sendLinkAction.bind(null, token, memberId),
    renterChecksCopy.pay.problems.failed!,
  );
  const [open, setOpen] = useState(false);
  if (state.values?.sent) return <p role="status">{copy.sent(name)}</p>;
  return (
    <>
      <Button variant="quiet" fullWidth aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {copy.again(name)}
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title={copy.title(name)}>
        <form action={action} className={formClass} noValidate key={state.attempt ?? 0}>
          {hasStarted ? (
            <>
              <p>{email}</p>
              <input type="hidden" name="email" value={email} />
            </>
          ) : (
            <TextField
              name="email"
              label={copy.email}
              type="email"
              autoComplete="off"
              defaultValue={state.values?.email ?? email}
              error={state.errors?.email}
            />
          )}
          {state.errors?.form ? <FieldError id="again">{state.errors.form}</FieldError> : null}
          <SubmitButton fullWidth>{copy.button}</SubmitButton>
        </form>
      </Sheet>
    </>
  );
}
