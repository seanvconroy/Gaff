import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { leaseCopy } from '@/copy/lease';
import { formatDateWithYear } from '@/lib/format';
import { requireMember } from '@/server/auth/member';
import { letHomesFor } from '@/server/leases/pages';
import { PageHeader } from '@/ui/Layout';
import { LinkRows } from '@/ui/Rows';
import styles from '../my-homes.module.css';

export const metadata: Metadata = { title: 'Homes you’ve let' };

/** Homes that are let and finished with. Each opens its lease and what's kept with it. */
export default async function LetHomesPage() {
  const homes = await letHomesFor(await requireMember());
  if (homes.length === 0) redirect('/my-homes');
  return (
    <div className={styles.column}>
      <PageHeader title={leaseCopy.let.title} back={{ href: '/my-homes', label: 'Your homes' }} />
      <LinkRows
        label={leaseCopy.let.title}
        rows={homes.map(({ lettingId, address, who, startDate }) => ({
          href: `/my-homes/${lettingId}/lease`,
          title: address,
          line: `${who}, from ${formatDateWithYear(startDate)}`,
        }))}
      />
    </div>
  );
}
