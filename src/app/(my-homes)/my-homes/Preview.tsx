'use client';

import { useState } from 'react';
import type { Letter } from '@/domain/messages/letter';
import { Button } from '@/ui/Button';
import { LetterView } from '@/ui/LetterView';
import { Sheet } from '@/ui/Sheet';

/** "See what Priya gets": the first email as it would go, before anyone has said yes to it. */
export function Preview({ who, letter }: { who: string; letter: Letter }) {
  const [open, setOpen] = useState(false);
  return (
    <div>
      <Button variant="quiet" fullWidth aria-haspopup="dialog" onClick={() => setOpen(true)}>
        See what {who} gets
      </Button>
      <Sheet open={open} onClose={() => setOpen(false)} title={`What ${who} gets`}>
        <LetterView letter={letter} />
      </Sheet>
    </div>
  );
}
