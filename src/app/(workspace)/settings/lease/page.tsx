import type { Metadata } from 'next';
import { redirect } from 'next/navigation';
import { leaseCopy } from '@/copy/lease';
import { settingsCopy } from '@/copy/settings';
import { MOST_BYTES } from '@/domain/home-papers/papers';
import { ownLeaseFor } from '@/server/leases/own';
import { buttonProps } from '@/ui/Button';
import { FileSlot } from '@/ui/FileSlot';
import { Narrow, PageHeader, Stack } from '@/ui/Layout';
import { loadSettingsPage } from '../load';
import { addOwnLeaseAction, removeOwnLeaseAction } from './actions';

export const metadata: Metadata = { title: 'Your lease' };
export const dynamic = 'force-dynamic';

const { own: copy } = leaseCopy;

/** Gaff's standard lease, or the agency's own: uploaded once, its blanks placed once. */
export default async function LeaseSettingsPage() {
  const { member, organisation } = await loadSettingsPage();
  if (!organisation.newLettingSince) redirect('/settings');
  const own = await ownLeaseFor(member);
  return (
    <Stack gap={8}>
      <PageHeader
        back={{ href: '/settings', label: settingsCopy.back }}
        title={copy.title}
        lead={copy.lead}
      />
      <Narrow>
        <Stack gap={6}>
          <FileSlot
            name="own-lease"
            label={copy.add}
            hint={copy.addHint}
            href={own ? '/settings/lease/file' : null}
            most={MOST_BYTES}
            tooBig={leaseCopy.team.tooBig}
            failed={leaseCopy.failed}
            add={addOwnLeaseAction}
            remove={removeOwnLeaseAction}
          />
          {own && !own.isReady ? (
            // A plain link: that page's own policy comes with its document.
            <a href="/settings/lease/blanks" {...buttonProps('primary', 'phone')}>
              {copy.place}
            </a>
          ) : null}
        </Stack>
      </Narrow>
    </Stack>
  );
}
