'use client';

import { useRouter } from 'next/navigation';
import { useTransition } from 'react';
import { DocuSeal } from '@/app/_lease/DocuSeal';
import { leaseBlankNames } from '@/copy/templates/lease';
import { blanksPlacedAction } from '../actions';

/** DocuSeal's own screen, with Gaff's blanks and who signs ready to put where they belong. */
export function Blanks({ token }: { token: string }) {
  const router = useRouter();
  const [, start] = useTransition();
  return (
    <DocuSeal
      kind="builder"
      doneOn="save"
      attributes={{
        token,
        roles: 'Renter 1,Renter 2,Landlord 1,Landlord 2',
        fields: JSON.stringify(
          leaseBlankNames.map((name) => ({ name, type: 'text', role: 'Renter 1' })),
        ),
        'with-send-button': 'false',
        'with-sign-yourself-button': 'false',
      }}
      onDone={() =>
        start(async () => {
          await blanksPlacedAction();
          router.push('/settings/lease');
        })
      }
    />
  );
}
