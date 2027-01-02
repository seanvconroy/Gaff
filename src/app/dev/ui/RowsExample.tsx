'use client';

import { CopyRows, LinkRows, TickRows } from '@/ui/Rows';

/** The rows a lease is made of: who has signed, what's left to do, and answers to copy. */
export const RowsExample = () => (
  <>
    <TickRows
      label="Signatures"
      done="Signed"
      notYet="Not yet"
      rows={[
        { name: 'Ana Silva', isDone: true },
        { name: 'Luís Costa', isDone: false },
      ]}
    />
    <LinkRows
      label="Left to do"
      rows={[
        { href: '#rows', title: 'The rent notice', line: 'Due by 1 March' },
        { href: '#rows-signed', title: 'The signed lease', line: null, newTab: true },
      ]}
    />
    <CopyRows
      label="For the form"
      rows={[
        { name: 'Rent a month', value: '€2,400' },
        { name: 'PPS number', value: null, instead: 'Ask them, and type it straight in' },
      ]}
    />
  </>
);
