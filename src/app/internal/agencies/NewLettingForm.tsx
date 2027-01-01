'use client';

import { useActionState } from 'react';
import { emptyFormState } from '@/lib/forms';
import { TextField } from '@/ui/Field';
import { FormActions } from '@/ui/Form';
import { Stack } from '@/ui/Layout';
import { SubmitButton } from '@/ui/SubmitButton';
import { switchOnNewLettingAction } from './actions';

/** Switches the new letting side on for whoever lets with an email address. */
export function NewLettingForm() {
  const [state, action] = useActionState(switchOnNewLettingAction, emptyFormState);
  return (
    <form key={state.attempt ?? 'first'} action={action} noValidate>
      <Stack gap={6}>
        <TextField
          name="email"
          type="email"
          label="The email they sign in with"
          autoComplete="off"
          defaultValue={state.values?.email}
          error={state.errors?.email}
        />
        <FormActions>
          <SubmitButton variant="secondary">Switch on</SubmitButton>
        </FormActions>
      </Stack>
    </form>
  );
}
