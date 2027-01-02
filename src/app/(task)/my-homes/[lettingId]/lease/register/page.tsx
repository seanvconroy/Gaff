import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { leaseCopy } from '@/copy/lease';
import { lengthLabel } from '@/domain/leases/lease';
import { formatDate, formatDateWithYear, formatEuro } from '@/lib/format';
import { requireMember } from '@/server/auth/member';
import { registrationFor } from '@/server/leases/view';
import { buttonProps } from '@/ui/Button';
import { FlowShell, FlowTitle } from '@/ui/FlowShell';
import { CopyRows } from '@/ui/Rows';
import { SubmitButton } from '@/ui/SubmitButton';
import styles from '@/app/_lease/lease.module.css';
import { jobDoneAction } from '../actions';

export const metadata: Metadata = { title: 'Register with the RTB' };

const copy = leaseCopy.register;

/**
 * Every answer the RTB's form asks, in its order, to copy. PPS numbers never reach Gaff: the
 * agent types them into the RTB's own site (rule 2).
 */
export default async function RegisterPage({ params }: { params: Promise<{ lettingId: string }> }) {
  const { lettingId } = await params;
  const found = await registrationFor(await requireMember(), lettingId, {
    money: formatEuro,
    date: formatDateWithYear,
    months: lengthLabel,
  });
  if (!found) redirect(`/my-homes/${lettingId}/lease`);
  const seen = new Map<string, number>();
  const groups = found.groups.map((group) => {
    const n = (seen.get(group.heading) ?? 0) + 1;
    seen.set(group.heading, n);
    const many = found.groups.filter((each) => each.heading === group.heading).length > 1;
    return { ...group, title: `${copy.headings[group.heading]}${many ? ` ${n}` : ''}` };
  });
  return (
    <FlowShell
      leave={{ kind: 'close', href: '/my-homes' }}
      form={{ action: jobDoneAction.bind(null, lettingId, 'register') }}
      primary={found.isDone ? null : <SubmitButton fullWidth="phone">{copy.done}</SubmitButton>}
    >
      <FlowTitle title={copy.title} lead={copy.lead(formatDate(found.due))} />
      <a
        href="https://rtb.ie/register-tenancies/register-a-tenancy/how-to-register/"
        target="_blank"
        rel="noopener"
        {...buttonProps('secondary', true)}
      >
        {copy.open}
      </a>
      {groups.map(({ title, rows }) => (
        <section key={title} className={styles.section}>
          <h2 className="type-heading">{title}</h2>
          <CopyRows
            label={title}
            rows={rows.map(({ ask, value }) => ({
              name: copy.asks[ask],
              value,
              instead: copy.missing[ask] ?? copy.unknown,
            }))}
          />
        </section>
      ))}
    </FlowShell>
  );
}
