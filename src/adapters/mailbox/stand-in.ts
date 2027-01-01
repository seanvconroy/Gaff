import { and, asc, eq, gte } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db/client';
import { devMailboxEmails } from '@/db/schema';
import { type MailboxProviderKey, mailboxNames } from '@/domain/mailboxes/mailboxes';
import { openJson, sealJson } from '@/lib/crypto';
import { type Mailbox, MailboxClosed } from '@/ports/mailbox';

/**
 * Outlook and Gmail as a page of Gaff's own (/dev/connect/outlook), so nothing needs a real
 * account to build or to show (rule 10). The inbox is a table anyone with the development tools
 * can put a made-up email in, at /dev/inbound. Everything around it is the real code.
 */
export function standInMailboxPath(provider: MailboxProviderKey): string {
  return `/dev/connect/${provider}`;
}

const note = z.object({ account: z.string(), work: z.boolean(), until: z.number() });

/** What the stand-in page sends back in place of Microsoft's own code. */
export function sealStandInAccount(input: { account: string; work: boolean }): string {
  return sealJson({ ...input, until: Date.now() + 5 * 60_000 });
}

/** An inbox nobody shared with them: for showing what happens then. */
const NOT_SHARED = /^not-shared@/;

export function standInMailbox(provider: MailboxProviderKey, appUrl: string): Mailbox {
  const holds = (key: { refresh: string }, shared: string | null) => {
    if (key.refresh === 'closed' || (shared && NOT_SHARED.test(shared))) {
      throw new MailboxClosed('stand-in');
    }
    return shared ?? key.refresh;
  };
  const page = (input: Record<string, string>) =>
    `${appUrl}${standInMailboxPath(provider)}?${new URLSearchParams(input)}`;
  return {
    signInUrl: ({ state, redirectUri }) => page({ state, redirect_uri: redirectUri }),
    approvalUrl:
      provider === 'outlook'
        ? ({ state, redirectUri }) => page({ state, redirect_uri: redirectUri, approve: '1' })
        : null,
    problemOf: (query) => {
      const why = query.get('error');
      return why === 'needs_it' ? 'needs_it' : why === 'access_denied' ? 'cancelled' : 'failed';
    },
    async finishSignIn({ code }) {
      const said = note.parse(openJson(code));
      if (said.until < Date.now()) throw new Error(`${mailboxNames[provider]} stand-in: too late`);
      return {
        key: { access: 'stand-in', until: Date.now() + 3_600_000, refresh: said.account },
        account: said.account,
        mayShare: provider === 'outlook' && said.work,
      };
    },
    fresh: async (key) => key,
    async arrivedSince(key, { shared, since }) {
      const rows = await db()
        .select()
        .from(devMailboxEmails)
        .where(
          and(
            eq(devMailboxEmails.inbox, holds(key, shared)),
            gte(devMailboxEmails.createdAt, since),
          ),
        )
        .orderBy(asc(devMailboxEmails.createdAt));
      return {
        emails: rows.map((row) => ({
          ref: row.id,
          from: row.fromAddress,
          messageId: row.messageId,
        })),
        all: true,
      };
    },
    async open(key, { shared, ref }) {
      const [row] = await db()
        .select()
        .from(devMailboxEmails)
        .where(and(eq(devMailboxEmails.id, ref), eq(devMailboxEmails.inbox, holds(key, shared))));
      if (!row) return null;
      return {
        messageId: row.messageId,
        from: row.fromAddress,
        senderProven: true,
        replyTo: row.replyTo,
        subject: row.subject,
        text: row.text,
        receivedAt: row.createdAt,
      };
    },
    end: async () => {},
  };
}
