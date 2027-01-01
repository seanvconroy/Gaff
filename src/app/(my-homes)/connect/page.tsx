import type { Metadata } from 'next';
import { connectCopy as copy } from '@/copy/connect';
import { mailboxNames } from '@/domain/mailboxes/mailboxes';
import { requireMember } from '@/server/auth/member';
import { type Connection, connectionFor, connectProblems } from '@/server/mailboxes/connect';
import { buttonProps, ButtonLink } from '@/ui/Button';
import { CopyButton } from '@/ui/CopyButton';
import { SubmitButton } from '@/ui/SubmitButton';
import { again, connect, newHomes } from './actions';
import { Connect, Step } from './Connect';
import styles from './connect.module.css';
import { ChooseInbox, Disconnect, Website } from './Forms';

export const metadata: Metadata = { title: 'Your inbox' };

/** Connecting an inbox, whatever it still needs, and what's connected. */
export default async function ConnectPage({
  searchParams,
}: {
  searchParams: Promise<{ problem?: string; another?: string }>;
}) {
  const member = await requireMember();
  const query = await searchParams;
  const problem = connectProblems.find((each) => each === query.problem) ?? null;
  const connection = await connectionFor(member);
  if (connection.started && !problem) {
    return <Started started={connection.started} from={member.name} />;
  }
  const isConnected = connection.inboxes.length > 0 || connection.isForwarding;
  if (!isConnected || problem || query.another) return <Connect problem={problem} />;
  return (
    <Settings
      connection={connection}
      // Someone letting their own home has no website of their own to hear from.
      hasWebsite={member.organisationKind !== 'private_landlord'}
    />
  );
}

function Started({ started, from }: { started: NonNullable<Connection['started']>; from: string }) {
  if (started.step === 'choosing') {
    return (
      <Step title={copy.choosing.title}>
        <ChooseInbox account={started.account} />
      </Step>
    );
  }
  if (started.step === 'approved') {
    return (
      <Step title={copy.approved.title} lead={copy.approved.lead}>
        <form action={connect.bind(null, null)} className={styles.buttons}>
          <SubmitButton fullWidth name="provider" value={started.provider}>
            {copy.button(started.provider)}
          </SubmitButton>
        </form>
      </Step>
    );
  }
  const message = copy.waiting.message({
    provider: started.provider,
    url: started.approvalUrl,
    from,
  });
  const inEmail = `mailto:?${new URLSearchParams({
    subject: copy.waiting.subject,
    body: message,
  })
    .toString()
    .replaceAll('+', '%20')}`;
  return (
    <Step title={copy.waiting.title} lead={copy.waiting.lead}>
      <div className={styles.buttons}>
        <a href={inEmail} {...buttonProps('primary', true)}>
          {copy.waiting.send}
        </a>
        <CopyButton value={message} label={copy.waiting.copy} what="the message" />
        <form action={again} className={styles.buttons}>
          <SubmitButton variant="quiet" fullWidth>
            {copy.waiting.again}
          </SubmitButton>
        </form>
      </div>
    </Step>
  );
}

function Settings({ connection, hasWebsite }: { connection: Connection; hasWebsite: boolean }) {
  const { inboxes, answersNewHomes } = connection;
  return (
    <Step title={copy.settings.title(inboxes.length > 1)}>
      <ul className={styles.rows}>
        {inboxes.map((inbox) => (
          <li key={inbox.id} className={styles.row}>
            <p className={styles.what}>
              <strong>{inbox.address}</strong>
              <span className={styles.muted}>
                {inbox.isClosed ? copy.closed.pill : mailboxNames[inbox.provider]}
              </span>
            </p>
            {inbox.mayDisconnect ? (
              <Disconnect id={inbox.id} address={inbox.address} provider={inbox.provider} />
            ) : null}
          </li>
        ))}
        {connection.isForwarding ? (
          <li className={styles.row}>{copy.settings.forwarding}</li>
        ) : null}
        <li className={styles.row}>
          <p className={styles.what}>
            <strong>{copy.settings.newHomes}</strong>
            <span className={styles.muted}>
              {answersNewHomes ? copy.settings.newHomesOn : copy.settings.newHomesOff}
            </span>
          </p>
          {connection.mayChange ? (
            <form action={newHomes}>
              <SubmitButton variant="quiet" name="every" value={answersNewHomes ? 'no' : 'yes'}>
                {answersNewHomes ? copy.settings.askMe : copy.settings.answerAll}
              </SubmitButton>
            </form>
          ) : null}
        </li>
      </ul>
      {connection.mayChange && hasWebsite ? <Website sender={connection.websiteSender} /> : null}
      <ButtonLink href="/connect?another=1" variant="quiet" fullWidth>
        {copy.settings.another}
      </ButtonLink>
    </Step>
  );
}
