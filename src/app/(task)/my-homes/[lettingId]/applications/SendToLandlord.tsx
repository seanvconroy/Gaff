'use client';

import { type ComponentProps, useState } from 'react';
import { choosingCopy } from '@/copy/choosing';
import { Button } from '@/ui/Button';
import { FieldError, TextField } from '@/ui/Field';
import { formClass } from '@/ui/Form';
import { Sheet } from '@/ui/Sheet';
import { SubmitButton } from '@/ui/SubmitButton';
import { useSend } from '@/ui/useSend';
import { send } from './actions';

const copy = choosingCopy.list;

interface Details {
  name: string;
  email: string;
}

/** One press where we know who owns the home. Otherwise their name and email, once. */
export function SendToLandlord({ lettingId, label }: { lettingId: string; label: string }) {
  const [state, action] = useSend(send.bind(null, lettingId), choosingCopy.choose.failed);
  return (
    <form action={action}>
      {state.errors?.form ? <FieldError id="send-error">{state.errors.form}</FieldError> : null}
      <SubmitButton fullWidth="phone" pendingLabel={copy.sending}>
        {label}
      </SubmitButton>
    </form>
  );
}

/** Who owns the home: asked the first time, or put right. Two people can. */
export function WhoOwnsIt({
  lettingId,
  label,
  variant = 'primary',
  current,
  known,
}: {
  lettingId: string;
  label: string;
  variant?: 'primary' | 'quiet';
  current: readonly Details[];
  known: readonly Details[];
}) {
  const [state, action] = useSend(send.bind(null, lettingId), choosingCopy.choose.failed);
  const [open, setOpen] = useState(false);
  const [owners, setOwners] = useState<Details[]>(() =>
    current.length > 0 ? [...current] : [{ name: '', email: '' }],
  );
  const change = (i: number, next: Partial<Details>) =>
    setOwners((now) => now.map((each, at) => (at === i ? { ...each, ...next } : each)));
  const errors = state.errors ?? {};
  return (
    <>
      <Button
        variant={variant}
        fullWidth={variant === 'quiet' ? true : 'phone'}
        aria-haspopup="dialog"
        onClick={() => setOpen(true)}
      >
        {label}
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title={copy.who}>
        <form action={action} noValidate className={formClass}>
          {owners.map((owner, i) => {
            const suffix = i === 0 ? '' : String(i + 1);
            const labels = i === 0 ? copy : copy.second;
            const field = (name: 'name' | 'email'): ComponentProps<typeof TextField> => ({
              name: `${name}${suffix}`,
              label: labels[name],
              value: owner[name],
              error: errors[`${name}${suffix}`],
              autoComplete: 'off',
            });
            return (
              <div key={suffix} className={formClass}>
                <TextField
                  {...field('name')}
                  list="known-landlords"
                  onChange={(event) => {
                    const name = event.target.value;
                    // One of their other homes' landlords, picked by name.
                    const found = known.find((each) => each.name === name);
                    change(i, found ?? { name });
                  }}
                />
                <TextField
                  {...field('email')}
                  type="email"
                  inputMode="email"
                  onChange={(event) => change(i, { email: event.target.value })}
                />
              </div>
            );
          })}
          <datalist id="known-landlords">
            {known.map((each) => (
              <option key={each.email} value={each.name} />
            ))}
          </datalist>
          {errors.form ? <FieldError id="who-error">{errors.form}</FieldError> : null}
          <SubmitButton fullWidth pendingLabel={copy.sending}>
            {copy.send(null)}
          </SubmitButton>
          {owners.length === 1 ? (
            <Button
              variant="quiet"
              fullWidth
              onClick={() => setOwners((now) => [...now, { name: '', email: '' }])}
            >
              {copy.addSecond}
            </Button>
          ) : null}
        </form>
      </Sheet>
    </>
  );
}
