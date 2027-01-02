import { and, eq } from 'drizzle-orm';
import { withSystem } from '@/db/client';
import { devMailboxEmails, mailboxes } from '@/db/schema';
import { queueCheckIn } from '@/server/mailboxes/check';

/** Development and the test copy: a made-up email in a stand-in inbox, and a look for it now. */
export async function putInStandInInbox(
  email: Pick<
    typeof devMailboxEmails.$inferInsert,
    'inbox' | 'fromAddress' | 'replyTo' | 'subject' | 'text'
  >,
): Promise<void> {
  await withSystem(async (tx) => {
    await tx
      .insert(devMailboxEmails)
      .values({ ...email, messageId: `<${crypto.randomUUID()}@dev.gaff.test>` });
    const open = await tx
      .select({ mailboxId: mailboxes.id, organisationId: mailboxes.organisationId })
      .from(mailboxes)
      .where(and(eq(mailboxes.address, email.inbox), eq(mailboxes.status, 'connected')));
    for (const job of open) await queueCheckIn(tx, job);
  });
}
