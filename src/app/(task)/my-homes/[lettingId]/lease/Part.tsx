'use client';

import { leaseCopy } from '@/copy/lease';
import { Disclosure } from '@/ui/Disclosure';
import { TextField } from '@/ui/Field';
import { formClass } from '@/ui/Form';
import { SubmitButton } from '@/ui/SubmitButton';
import { useSend } from '@/ui/useSend';
import { partAction } from './actions';

const { team } = leaseCopy;

/** Money that comes in parts, or from somebody's parents: what has landed so far. */
export function Part({
  lettingId,
  leaseId,
  arrived,
  isOpen,
}: {
  lettingId: string;
  leaseId: string;
  arrived: string | null;
  /** They pressed "Only some of it has arrived", so the question is already in front of them. */
  isOpen: boolean;
}) {
  const [state, action] = useSend(
    partAction.bind(null, lettingId, leaseId),
    leaseCopy.failed,
    'arrived',
  );
  return (
    <Disclosure
      summary={arrived ? team.arrived(arrived) : team.partLink}
      open={isOpen || state.errors !== undefined || undefined}
    >
      <form action={action} className={formClass} noValidate key={state.attempt}>
        <TextField
          name="arrived"
          label={team.part}
          prefix="€"
          width="short"
          inputMode="decimal"
          autoComplete="off"
          error={state.errors?.arrived ?? state.errors?.form}
          defaultValue={state.values?.arrived}
        />
        <SubmitButton variant="secondary">{team.partButton}</SubmitButton>
      </form>
    </Disclosure>
  );
}
