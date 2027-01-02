'use client';

import { useState } from 'react';
import { enquiryPageCopy as copy } from '@/copy/enquiry-page';
import { Button } from '@/ui/Button';
import { formClass } from '@/ui/Form';
import { DateField } from '@/ui/Pickers';
import { SubmitButton } from '@/ui/SubmitButton';

/** A move-in day that isn't one of the taps: picked from a calendar. */
export function AnotherDay({
  tell,
  today,
}: {
  tell: (formData: FormData) => Promise<void>;
  today: string;
}) {
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState('');
  if (!open) {
    return (
      <Button variant="secondary" fullWidth onClick={() => setOpen(true)}>
        {copy.anotherDay}
      </Button>
    );
  }
  return (
    <form action={tell} className={formClass}>
      <DateField
        name="answer"
        label={copy.anotherDay}
        min={today}
        value={date}
        onChange={setDate}
      />
      {date ? <SubmitButton fullWidth>{copy.save}</SubmitButton> : null}
    </form>
  );
}
