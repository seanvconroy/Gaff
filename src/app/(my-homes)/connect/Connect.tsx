import type { ReactNode } from 'react';
import { connectCopy as copy } from '@/copy/connect';
import { Exchange } from '@/ui/Exchange';
import { Notice } from '@/ui/Notice';
import { SubmitButton } from '@/ui/SubmitButton';
import type { ConnectProblem } from '@/server/mailboxes/connect';
import { connect, needsIt } from './actions';
import styles from './connect.module.css';

/** One screen, one press: the inbox enquiries arrive in. */
export function Connect({ problem }: { problem?: ConnectProblem | null }) {
  return (
    <Step title={copy.title} lead={copy.lead}>
      {problem ? (
        <Notice tone="warning" role="status">
          <p>{copy.problems[problem]}</p>
        </Notice>
      ) : (
        <Exchange {...copy.example} />
      )}
      <form action={connect.bind(null, null)} className={styles.buttons}>
        <SubmitButton fullWidth name="provider" value="outlook">
          {copy.button('outlook')}
        </SubmitButton>
        <SubmitButton fullWidth variant="secondary" name="provider" value="gmail">
          {copy.button('gmail')}
        </SubmitButton>
      </form>
      {problem === 'cancelled' ? (
        <form action={needsIt} className={styles.buttons}>
          <SubmitButton variant="quiet" fullWidth>
            {copy.asksForIt}
          </SubmitButton>
        </form>
      ) : null}
      <p className={styles.small}>{copy.small}</p>
    </Step>
  );
}

/** What each of these screens is: a title, a line, and one thing to do. */
export function Step({
  title,
  lead,
  children,
}: {
  title: string;
  lead?: string;
  children?: ReactNode;
}) {
  return (
    <div className={styles.step}>
      <div className={styles.head}>
        <h1 className={`type-display-mobile ${styles.title}`}>{title}</h1>
        {lead ? <p className={`type-body-lg ${styles.lead}`}>{lead}</p> : null}
      </div>
      {children}
    </div>
  );
}
