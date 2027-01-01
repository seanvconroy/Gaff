import type { MailboxProviderKey } from '@/domain/mailboxes/mailboxes';
import { env } from '@/lib/env';
import type { Mailbox } from '@/ports/mailbox';
import { gmailMailbox } from './gmail';
import { outlookMailbox } from './outlook';
import { standInMailbox } from './stand-in';

/**
 * How an inbox at this provider is reached: for real where Gaff's app there is set up, by the
 * stand-in where the development tools are on, and otherwise not at all. Null sends people to
 * the forwarding rule, which needs nobody's approval.
 */
export function mailboxAt(provider: MailboxProviderKey): Mailbox | null {
  const config = env();
  const [clientId, clientSecret] =
    provider === 'outlook'
      ? [config.OUTLOOK_CLIENT_ID, config.OUTLOOK_CLIENT_SECRET]
      : [config.GMAIL_CLIENT_ID, config.GMAIL_CLIENT_SECRET];
  if (clientId && clientSecret) {
    return provider === 'outlook'
      ? outlookMailbox({ clientId, clientSecret })
      : gmailMailbox({ clientId, clientSecret });
  }
  return mailboxIsStandIn(provider) ? standInMailbox(provider, config.APP_URL) : null;
}

export function mailboxIsStandIn(provider: MailboxProviderKey): boolean {
  const config = env();
  const real = provider === 'outlook' ? config.OUTLOOK_CLIENT_ID : config.GMAIL_CLIENT_ID;
  return !real && config.DEV_TOOLS && config.GAFF_ENV !== 'production';
}
