'use client';

import { useState } from 'react';
import { choosingCopy } from '@/copy/choosing';
import { Button } from '@/ui/Button';
import { FieldError } from '@/ui/Field';
import { formClass } from '@/ui/Form';
import { Sheet } from '@/ui/Sheet';
import { SubmitButton } from '@/ui/SubmitButton';
import { useSend } from '@/ui/useSend';
import { takeBack } from './actions';

const copy = choosingCopy.offered;

/** "Choose someone else": whoever was chosen can't go ahead, or has gone quiet. */
export function TakeBack({ lettingId, who }: { lettingId: string; who: string }) {
  const [state, action] = useSend(takeBack.bind(null, lettingId), choosingCopy.choose.failed);
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="secondary" fullWidth aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {copy.takeBack}
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title={copy.takeBackTitle(who)}>
        <form action={action} className={formClass}>
          <p>{copy.takeBackLine}</p>
          {state.errors?.form ? <FieldError id="back-error">{state.errors.form}</FieldError> : null}
          <SubmitButton fullWidth>{copy.takeBackButton}</SubmitButton>
        </form>
      </Sheet>
    </>
  );
}
