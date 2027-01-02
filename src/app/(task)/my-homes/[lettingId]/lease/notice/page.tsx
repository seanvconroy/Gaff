import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { leaseCopy } from '@/copy/lease';
import { MOST_BYTES } from '@/domain/home-papers/papers';
import { requireMember } from '@/server/auth/member';
import { teamLeaseFor } from '@/server/leases/view';
import { TextField } from '@/ui/Field';
import { FileSlot } from '@/ui/FileSlot';
import { FlowShell, FlowTitle } from '@/ui/FlowShell';
import { LinkRows } from '@/ui/Rows';
import { SubmitButton } from '@/ui/SubmitButton';
import { noticeAction, printOutAction } from '../actions';

export const metadata: Metadata = { title: 'The rent notice' };

const copy = leaseCopy.notice;
/** The RTB's own pages. Its terms bar software from reading them, so a person saves each one. */
const sites = {
  calculator: 'https://rtb.ie/rtb-rent-calculator/',
  comparables: 'https://rtb.ie/rtb-rent-register/',
  // Its form is a PDF there, and a new one each time it changes.
  form: 'https://rtb.ie/renting/guide-to-rent-setting-notices/',
} as const;

/** Two print-outs from the RTB's site, and the notice is made. */
export default async function NoticePage({ params }: { params: Promise<{ lettingId: string }> }) {
  const { lettingId } = await params;
  const lease = await teamLeaseFor(await requireMember(), lettingId);
  const here = `/my-homes/${lettingId}/lease`;
  if (!lease) redirect(here);
  const isReady = lease.jobs.some(({ job, isDone }) => job === 'notice' && isDone);
  const labels = {
    calculator: { label: copy.calculator, open: copy.calculatorLink },
    comparables: { label: copy.comparables, open: copy.comparablesLink },
    form: { label: copy.form, open: copy.formLink },
  };
  return (
    <FlowShell
      leave={{ kind: 'close', href: '/my-homes' }}
      form={{ action: noticeAction.bind(null, lettingId) }}
      primary={<SubmitButton fullWidth="phone">{copy.save}</SubmitButton>}
    >
      <FlowTitle title={copy.title} lead={copy.lead} />
      {lease.printOuts.map((kind) => (
        <div key={kind}>
          <FileSlot
            name={kind}
            label={labels[kind].label}
            hint={kind === 'form' ? copy.formHint : undefined}
            href={lease.files.includes(kind) ? `${here}/papers/${kind}` : null}
            most={MOST_BYTES}
            tooBig={leaseCopy.team.tooBig}
            failed={leaseCopy.failed}
            add={printOutAction.bind(null, lettingId, kind)}
          />
          <LinkRows
            label={labels[kind].label}
            rows={[{ href: sites[kind], title: labels[kind].open, line: null, newTab: true }]}
          />
        </div>
      ))}
      <TextField
        name="lastNumber"
        label={copy.lastNumber}
        width="medium"
        optional
        autoComplete="off"
        defaultValue={lease.lastRegistration ?? ''}
      />
      {isReady ? (
        <LinkRows
          label={copy.title}
          rows={[{ href: `${here}/papers/notice`, title: copy.see, line: null, newTab: true }]}
        />
      ) : null}
    </FlowShell>
  );
}
