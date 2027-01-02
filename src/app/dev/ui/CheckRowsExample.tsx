'use client';

import { CheckRows } from '@/ui/CheckRows';

/** The rows take a press, so they're shown from the browser's side. */
export const CheckRowsExample = () => (
  <CheckRows
    label="Checks"
    onPick={() => undefined}
    rows={[
      {
        id: 'identity',
        title: 'ID checked',
        line: 'The name matches.',
        state: 'done',
        stateLabel: 'Back',
      },
      {
        id: 'pay',
        title: 'Can pay the rent',
        line: '€3,410 a month after tax.',
        state: 'look',
        stateLabel: 'Worth checking',
      },
      {
        id: 'reference',
        title: 'Reference',
        line: 'Waiting for Luís.',
        state: 'waiting',
        stateLabel: 'To come',
      },
    ]}
  />
);
