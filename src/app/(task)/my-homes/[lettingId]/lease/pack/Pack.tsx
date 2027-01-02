'use client';

import { leaseCopy } from '@/copy/lease';
import { FieldError, TextArea } from '@/ui/Field';
import { FlowShell, FlowTitle } from '@/ui/FlowShell';
import { formClass } from '@/ui/Form';
import { SubmitButton } from '@/ui/SubmitButton';
import { useSend } from '@/ui/useSend';
import { packAction } from '../actions';

const copy = leaseCopy.pack;

export function Pack({
  lettingId,
  contents,
  runs,
}: {
  lettingId: string;
  contents: string;
  runs: string;
}) {
  const [state, action] = useSend(packAction.bind(null, lettingId), leaseCopy.failed);
  const { errors, values } = state;
  return (
    <FlowShell
      leave={{ kind: 'close', href: '/my-homes' }}
      form={{ action, noValidate: true }}
      primary={<SubmitButton fullWidth="phone">{copy.save}</SubmitButton>}
    >
      <FlowTitle title={copy.title} lead={copy.lead} />
      <div className={formClass} key={state.attempt}>
        <TextArea
          name="contents"
          label={copy.contents}
          hint={copy.contentsHint}
          rows={6}
          error={errors?.contents}
          defaultValue={values?.contents ?? contents}
        />
        <TextArea
          name="runs"
          label={copy.runs}
          hint={copy.runsHint}
          rows={6}
          error={errors?.runs}
          defaultValue={values?.runs ?? runs}
        />
        {errors?.form ? <FieldError id="pack-error">{errors.form}</FieldError> : null}
      </div>
    </FlowShell>
  );
}
