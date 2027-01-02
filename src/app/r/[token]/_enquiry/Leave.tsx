'use client';

import { useState } from 'react';
import { applyingCopy } from '@/copy/applying';
import { Button } from '@/ui/Button';
import { formClass } from '@/ui/Form';
import { Sheet } from '@/ui/Sheet';
import { SubmitButton } from '@/ui/SubmitButton';

const copy = applyingCopy.leave;

/** Out of an application: taken back, turned down, or only themselves off somebody else's. */
export function Leave({
  from,
  others,
  leave,
}: {
  from: 'applied' | 'offered' | 'member';
  others: string | null;
  leave: () => Promise<void>;
}) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <Button variant="quiet" fullWidth aria-haspopup="dialog" onClick={() => setOpen(true)}>
        {copy[from]}
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title={copy.sheet[from]}>
        <form action={leave} className={formClass}>
          <p>{copy.line[from](others)}</p>
          <SubmitButton fullWidth>{copy.button[from]}</SubmitButton>
        </form>
      </Sheet>
    </>
  );
}
