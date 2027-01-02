import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { leaseCopy } from '@/copy/lease';
import { placingFor } from '@/server/leases/own';
import { PageHeader, Stack } from '@/ui/Layout';
import { loadSettingsPage } from '../../load';
import { Blanks } from './Blanks';

export const metadata: Metadata = { title: 'Place the blanks' };
export const dynamic = 'force-dynamic';

/** Where each blank in an agency's own lease goes: placed once, on the signing service's screen. */
export default async function BlanksPage() {
  const { member } = await loadSettingsPage();
  const placing = await placingFor(member);
  if (!placing) redirect('/settings/lease');
  return (
    <Stack gap={8}>
      <PageHeader
        back={{ href: '/settings/lease', label: leaseCopy.own.title }}
        title={leaseCopy.own.placeTitle}
      />
      <Blanks token={placing.token} />
    </Stack>
  );
}
