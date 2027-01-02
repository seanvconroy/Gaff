'use client';

import { useState } from 'react';
import { leaseCopy } from '@/copy/lease';
import type { LeaseDocument } from '@/copy/templates/lease';
import { Button } from '@/ui/Button';
import { DocumentView } from '@/ui/Document';
import { Sheet } from '@/ui/Sheet';

/** "Read it all": the whole lease, over the page that sums it up. */
export function ReadLease({
  document,
  label = leaseCopy.sign.read,
}: {
  document: LeaseDocument;
  label?: string;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="quiet" fullWidth aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {label}
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title={leaseCopy.terms.label}>
        <DocumentView title={document.title} sections={document.sections} />
      </Sheet>
    </>
  );
}
