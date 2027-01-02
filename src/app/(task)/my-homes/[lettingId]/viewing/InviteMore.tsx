'use client';

import { useState } from 'react';
import { setViewingCopy as copy } from '@/copy/set-viewing';
import { FieldError } from '@/ui/Field';
import { FlowShell, FlowTitle } from '@/ui/FlowShell';
import { ButtonLink } from '@/ui/Button';
import { PickList } from '@/ui/PickList';
import { SubmitButton } from '@/ui/SubmitButton';
import { useSend } from '@/ui/useSend';
import { inviteMore } from './actions';

/** People who asked after the viewing was set: who they are, and one button. */
export function InviteMore({
  lettingId,
  people,
  free,
}: {
  lettingId: string;
  people: ReadonlyArray<{ id: string; name: string; told: string | null }>;
  /** How many places are free for them now. */
  free: number;
}) {
  const [state, action] = useSend(inviteMore.bind(null, lettingId), copy.failed);
  const [ticked, setTicked] = useState(people.length);
  return (
    <FlowShell
      leave={{ kind: 'close', href: '/my-homes' }}
      form={{ action }}
      back={
        <ButtonLink href={`/my-homes/${lettingId}/viewing`} variant="quiet">
          {copy.addTime}
        </ButtonLink>
      }
      primary={
        <SubmitButton fullWidth="phone" pendingLabel={copy.sending}>
          {copy.invite(ticked)}
        </SubmitButton>
      }
    >
      <FlowTitle title={copy.moreTitle(people.length)} lead={copy.moreLead(free)} />
      {people.map((person) => (
        <input key={person.id} type="hidden" name="shown" value={person.id} />
      ))}
      <PickList
        name="who"
        legend={copy.whoTitle}
        hideLegend
        groups={[
          {
            items: people.map((person) => ({
              value: person.id,
              label: person.name,
              meta: person.told,
              defaultChecked: true,
            })),
          },
        ]}
        onChange={(now) => setTicked(now.size)}
      />
      {state.errors?.form ? <FieldError id="form-error">{state.errors.form}</FieldError> : null}
    </FlowShell>
  );
}
