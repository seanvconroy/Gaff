'use client';

import { useState } from 'react';
import { choosingCopy } from '@/copy/choosing';
import type { FormState } from '@/lib/forms';
import { Button } from '@/ui/Button';
import { FieldError } from '@/ui/Field';
import { formClass } from '@/ui/Form';
import { type Household, Households } from '@/ui/Households';
import { Sheet } from '@/ui/Sheet';
import { SubmitButton } from '@/ui/SubmitButton';
import { useSend } from '@/ui/useSend';

const copy = choosingCopy.choose;

/**
 * Choosing who is offered a home, by whoever owns it: a row for each household, and one button
 * once one is pressed. The same on a landlord's page by link and in an owner's own account.
 */
export function Choose({
  title,
  households,
  choose,
}: {
  title: string;
  households: readonly Household[];
  choose: (state: FormState, formData: FormData) => Promise<FormState>;
}) {
  const [state, action] = useSend(choose, copy.failed);
  const [picked, setPicked] = useState<Household | 'none' | null>(null);
  const isNone = picked === 'none';
  return (
    <>
      <Households label={title} households={households} onPick={setPicked} />
      <Button variant="quiet" fullWidth aria-haspopup="dialog" onClick={() => setPicked('none')}>
        {copy.none}
      </Button>
      <Sheet
        open={picked !== null}
        onClose={() => setPicked(null)}
        title={isNone || !picked ? copy.noneTitle : copy.offerTo(picked.name)}
      >
        <form action={action} className={formClass}>
          <p>{isNone ? copy.noneLine : copy.next}</p>
          {households.map((each) => (
            <input key={each.id} type="hidden" name="shown" value={each.id} />
          ))}
          <input type="hidden" name="chosen" value={isNone || !picked ? 'none' : picked.id} />
          {state.errors?.form ? (
            <FieldError id="choose-error">{state.errors.form}</FieldError>
          ) : null}
          <SubmitButton fullWidth>{isNone ? copy.noneButton : copy.offer}</SubmitButton>
        </form>
      </Sheet>
    </>
  );
}
