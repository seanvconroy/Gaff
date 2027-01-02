'use client';

import { useActionState, useState } from 'react';
import { connectCopy as copy } from '@/copy/connect';
import type { MailboxProviderKey } from '@/domain/mailboxes/mailboxes';
import { emptyFormState, type FormState } from '@/lib/forms';
import { Button } from '@/ui/Button';
import { TextField } from '@/ui/Field';
import { Sheet } from '@/ui/Sheet';
import { SubmitButton } from '@/ui/SubmitButton';
import { useToast } from '@/ui/Toast';
import { choose, disconnect, website } from './actions';
import styles from './connect.module.css';

/** Which inbox: theirs is filled in, and one they share is typed over it. */
export function ChooseInbox({ account }: { account: string }) {
  const [state, action] = useActionState(choose, emptyFormState);
  return (
    <form action={action} className={styles.step} key={state.attempt} noValidate>
      <TextField
        name="address"
        type="email"
        label={copy.choosing.field}
        autoComplete="off"
        defaultValue={state.values?.address ?? account}
        error={state.errors?.address}
      />
      <SubmitButton fullWidth>{copy.choosing.button}</SubmitButton>
    </form>
  );
}

export function Disconnect({
  id,
  address,
  provider,
}: {
  id: string;
  address: string;
  provider: MailboxProviderKey;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="quiet" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {copy.settings.disconnect}
        <span className="visually-hidden"> {address}</span>
      </Button>
      <Sheet
        open={open}
        onClose={() => setOpen(false)}
        title={copy.settings.disconnectTitle(address)}
        footer={
          <form action={disconnect.bind(null, id)}>
            <SubmitButton fullWidth>{copy.settings.disconnect}</SubmitButton>
          </form>
        }
      >
        <p>{copy.settings.disconnectText[provider]}</p>
      </Sheet>
    </>
  );
}

export function Website({ sender }: { sender: string | null }) {
  const toast = useToast();
  const [state, action] = useActionState(async (before: FormState, formData: FormData) => {
    const after = await website(before, formData);
    if (!after.errors) toast.show({ message: copy.settings.saved });
    return after;
  }, emptyFormState);
  return (
    <form action={action} className={styles.website} key={state.attempt} noValidate>
      <TextField
        name="sender"
        type="email"
        label={copy.settings.website}
        hint={copy.settings.websiteHint}
        optional
        autoComplete="off"
        defaultValue={state.values?.sender ?? sender ?? ''}
        error={state.errors?.sender}
      />
      <SubmitButton variant="secondary">{copy.settings.save}</SubmitButton>
    </form>
  );
}
