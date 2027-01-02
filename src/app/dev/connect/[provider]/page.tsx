import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import { mailboxIsStandIn } from '@/adapters/mailbox';
import { standInMailboxPath } from '@/adapters/mailbox/stand-in';
import { isMailboxProvider, mailboxNames } from '@/domain/mailboxes/mailboxes';
import { requireDevTools } from '@/server/dev/gate';
import { Button } from '@/ui/Button';
import { ChoiceGroup, TextField } from '@/ui/Field';
import { PageHeader, Stack } from '@/ui/Layout';
import styles from '../../outbox/outbox.module.css';

export const metadata: Metadata = { title: 'Stand-in inbox' };
export const dynamic = 'force-dynamic';

/**
 * Development and the test copy, for Gaff's own team: stands in for Outlook's and Gmail's own
 * sign-in until Gaff's app there is set up. Put an email in the inbox at /dev/inbound.
 */
export default async function StandInMailboxPage({
  params,
  searchParams,
}: {
  params: Promise<{ provider: string }>;
  searchParams: Promise<{ state?: string; approve?: string; problem?: string }>;
}) {
  await requireDevTools();
  const { provider } = await params;
  if (!isMailboxProvider(provider) || !mailboxIsStandIn(provider)) notFound();
  const { state, approve, problem } = await searchParams;
  if (!state) notFound();
  const name = mailboxNames[provider];
  return (
    <main className={styles.main}>
      <Stack gap={6}>
        <PageHeader
          eyebrow="Development only"
          title={approve ? `Stand-in for ${name}: approve Gaff` : `Stand-in for ${name}`}
          lead={
            approve
              ? 'The real one asks an IT person to approve Gaff for everyone.'
              : 'The real one asks them to sign in, and whether Gaff may read their email.'
          }
        />
        {/* A plain form to a route: the answer is a redirect, as the provider's own would be. */}
        <form method="post" action={`${standInMailboxPath(provider)}/answer`} noValidate>
          <input type="hidden" name="state" value={state} />
          <Stack gap={6}>
            {approve ? null : (
              <>
                <TextField
                  name="account"
                  label={`Their ${name} address`}
                  type="email"
                  autoComplete="off"
                  hint="Made up. Put an email in it at /dev/inbound."
                  error={problem ? 'Enter an address like ann@example.ie' : undefined}
                />
                {provider === 'outlook' ? (
                  <ChoiceGroup
                    name="work"
                    type="checkbox"
                    legend="Kind of account"
                    hideLegend
                    options={[{ value: 'yes', label: 'A work account, which can share inboxes' }]}
                  />
                ) : null}
              </>
            )}
            <Button type="submit" variant="primary" name="answer" value="yes">
              {approve ? 'Approve' : 'Let Gaff read it'}
            </Button>
            {approve ? null : (
              <Button type="submit" name="answer" value="needs_it">
                Only my IT person can approve this
              </Button>
            )}
            <Button type="submit" name="answer" value="no">
              Cancel
            </Button>
            {approve ? <input type="hidden" name="approve" value="1" /> : null}
          </Stack>
        </form>
      </Stack>
    </main>
  );
}
