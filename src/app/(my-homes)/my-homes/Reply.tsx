'use client';

import { Phone } from 'lucide-react';
import { useState } from 'react';
import type { HomeCard } from '@/domain/home-cards/card';
import { Button, buttonProps } from '@/ui/Button';
import { TextArea } from '@/ui/Field';
import { SubmitButton } from '@/ui/SubmitButton';
import { Pair } from '@/ui/TaskCard';
import { useSend } from '@/ui/useSend';
import { close, reply as send, tap } from './actions';
import styles from './my-homes.module.css';

/** How a card's question is answered: with a tap, in their own words, or by ringing. */
export function Reply({
  reply: { questionId, how, ring },
  first,
}: {
  reply: NonNullable<HomeCard['reply']>;
  /** The screen's one primary button is on the first card that needs someone. */
  first: boolean;
}) {
  const [writing, setWriting] = useState(false);
  const [state, action] = useSend(
    send.bind(null, questionId),
    'That didn’t send. Check your connection and try again.',
    'reply',
  );
  const main = first ? 'primary' : 'secondary';

  if (writing) {
    return (
      <form action={action} className={styles.buttons} key={state.attempt}>
        <TextArea
          name="reply"
          idScope={questionId}
          label="Your reply"
          rows={3}
          maxLength={1000}
          autoFocus
          defaultValue={state.values?.reply}
          error={state.errors?.reply}
        />
        <SubmitButton variant={main} fullWidth pendingLabel="Sending…">
          Send
        </SubmitButton>
      </form>
    );
  }
  const write = (variant: 'primary' | 'secondary' | 'quiet') => (
    <Button variant={variant} fullWidth onClick={() => setWriting(true)}>
      Write a reply
    </Button>
  );
  if (how === 'yes_or_no') {
    return (
      <div className={styles.buttons}>
        <form action={tap.bind(null, questionId)}>
          <Pair>
            <SubmitButton variant={main} fullWidth name="tap" value="yes">
              Yes
            </SubmitButton>
            <SubmitButton variant="secondary" fullWidth name="tap" value="no">
              No
            </SubmitButton>
          </Pair>
        </form>
        {write('quiet')}
      </div>
    );
  }
  if (how === 'write') return write(main);
  const done = (
    <form action={close.bind(null, questionId)}>
      <SubmitButton variant={how === 'ring' && !ring ? main : 'quiet'} fullWidth>
        {how === 'ring' || ring ? 'Done' : 'No reply needed'}
      </SubmitButton>
    </form>
  );
  return (
    <div className={styles.buttons}>
      {ring ? (
        <a href={`tel:${ring.replace(/[^\d+]/g, '')}`} {...buttonProps(main, true)}>
          <Phone size={20} strokeWidth={1.75} aria-hidden="true" />
          Ring {ring}
        </a>
      ) : null}
      {how === 'ring' ? (
        done
      ) : ring ? (
        <Pair>
          {write('quiet')}
          {done}
        </Pair>
      ) : (
        <>
          {write(main)}
          {done}
        </>
      )}
    </div>
  );
}
