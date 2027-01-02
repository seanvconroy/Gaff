import { and, eq, inArray, isNull, or, sql } from 'drizzle-orm';
import { mailboxAt } from '@/adapters/mailbox';
import { type Tx, withOrg, withSystem } from '@/db/client';
import { inboundEmails, mailboxes, organisations } from '@/db/schema';
import { lookFrom, mayOpen, portalDomains } from '@/domain/mailboxes/mailboxes';
import { openJson, sealJson } from '@/lib/crypto';
import { MailboxClosed, type MailboxKey } from '@/ports/mailbox';
import { keepEmailIn } from '@/server/enquiries/receive';
import { enqueue } from '@/server/jobs/enqueue';
import { recordEvent } from '@/server/record/events';

/** Queues a look in one inbox. Asked twice before it starts, it looks once. */
export async function queueCheckIn(
  tx: Tx,
  job: { organisationId: string; mailboxId: string },
): Promise<void> {
  // One try: the next minute's look does the same work.
  await enqueue(tx, 'check_mailbox', job, { jobKey: `mailbox:${job.mailboxId}`, maxAttempts: 1 });
}

/** Queues a look in every connected inbox: each minute, by the worker or the tick. */
export async function queueMailboxChecks(): Promise<number> {
  return withSystem(async (tx) => {
    const open = await tx
      .select({ mailboxId: mailboxes.id, organisationId: mailboxes.organisationId })
      .from(mailboxes)
      .where(and(eq(mailboxes.status, 'connected'), isNull(mailboxes.disconnectedAt)));
    for (const job of open) await queueCheckIn(tx, job);
    return open.length;
  });
}

const isConnected = and(eq(mailboxes.status, 'connected'), isNull(mailboxes.disconnectedAt));

/**
 * Looks in one inbox for new enquiries. It asks who each new email is from, opens only what the
 * portals and the agency's own website sent, and keeps each once, however many inboxes it
 * arrived in. Every email it opens is on the record. Anything that goes wrong is tried again in
 * a minute, from where it got to.
 */
export async function checkMailbox(job: {
  organisationId: string;
  mailboxId: string;
}): Promise<{ opened: number; kept: number } | 'closed' | null> {
  const { organisationId, mailboxId } = job;
  const read = <T>(fn: (tx: Tx) => Promise<T>) => withOrg(organisationId, fn);
  const [mailbox] = await read((tx) =>
    tx
      .select({
        provider: mailboxes.provider,
        account: mailboxes.account,
        address: mailboxes.address,
        key: mailboxes.key,
        connectedAt: mailboxes.connectedAt,
        readTo: mailboxes.readTo,
        websiteSender: organisations.websiteSender,
      })
      .from(mailboxes)
      .innerJoin(organisations, eq(organisations.id, mailboxes.organisationId))
      .where(and(eq(mailboxes.id, mailboxId), isConnected)),
  );
  if (!mailbox?.key || !mailbox.address || !mailbox.connectedAt || !mailbox.readTo) return null;
  const at = mailboxAt(mailbox.provider);
  if (!at) return null;

  const startedAt = new Date();
  const shared = mailbox.address === mailbox.account ? null : mailbox.address;
  try {
    const held = openJson<MailboxKey>(mailbox.key);
    const key = await at.fresh(held);
    if (key !== held) {
      await read((tx) =>
        tx
          .update(mailboxes)
          .set({ key: sealJson(key) })
          .where(and(eq(mailboxes.id, mailboxId), isConnected)),
      );
    }
    const arrived = await at.arrivedSince(key, {
      shared,
      since: lookFrom({ readTo: mailbox.readTo, connectedAt: mailbox.connectedAt }),
      senders: [...portalDomains, ...(mailbox.websiteSender ? [mailbox.websiteSender] : [])],
    });
    const wanted = arrived.emails.filter(
      (email) => email.from === null || mayOpen(email.from, mailbox.websiteSender),
    );
    const already = await read((tx) =>
      knownIn(
        tx,
        mailboxId,
        wanted.map((email) => email.ref),
        wanted.flatMap((email) => (email.messageId ? [email.messageId] : [])),
      ),
    );

    let opened = 0;
    let kept = 0;
    for (const email of wanted) {
      if (already.has(email.ref) || (email.messageId && already.has(email.messageId))) continue;
      const found = await at.open(key, { shared, ref: email.ref });
      if (!found) continue;
      opened += 1;
      await read(async (tx) => {
        // Disconnected while it was being read: nothing more is taken from it.
        const [still] = await tx
          .select({ id: mailboxes.id })
          .from(mailboxes)
          .where(and(eq(mailboxes.id, mailboxId), isConnected))
          .for('share');
        if (!still) return;
        const isTheirs =
          mayOpen(found.from, mailbox.websiteSender) &&
          // The same email may have come by the forwarding rule too.
          (await knownIn(tx, mailboxId, [], [found.messageId])).size === 0;
        const inboundEmailId = isTheirs
          ? await keepEmailIn(
              tx,
              organisationId,
              {
                provider: 'mailbox',
                providerMessageId: found.messageId,
                recipient: mailbox.address!,
                from: found.from,
                senderProven: found.senderProven,
                replyTo: found.replyTo ?? undefined,
                subject: found.subject,
                text: found.text,
                receivedAt: found.receivedAt,
              },
              { mailboxId, ref: email.ref },
            )
          : null;
        if (inboundEmailId) kept += 1;
        await recordEvent(tx, {
          organisationId,
          actor: { type: 'system' },
          type: 'mailbox.email_opened',
          subject: { type: 'mailbox', id: mailboxId },
          data: { mailboxId, inboundEmailId },
        });
      });
    }
    await read((tx) =>
      tx
        .update(mailboxes)
        .set({ readTo: arrived.all ? startedAt : arrived.to })
        .where(eq(mailboxes.id, mailboxId)),
    );
    // More waiting than one look takes, after a long time closed: carry straight on.
    if (!arrived.all) await read((tx) => queueCheckIn(tx, job));
    return { opened, kept };
  } catch (error) {
    if (!(error instanceof MailboxClosed)) throw error;
    await read((tx) => closeIn(tx, organisationId, mailboxId));
    return 'closed';
  }
}

/** Which of these emails Gaff has already, by the inbox's ID or their own. */
async function knownIn(
  tx: Tx,
  mailboxId: string,
  refs: string[],
  messageIds: string[],
): Promise<Set<string>> {
  if (refs.length + messageIds.length === 0) return new Set();
  const rows = await tx
    .select({ ref: inboundEmails.mailboxRef, messageId: inboundEmails.providerMessageId })
    .from(inboundEmails)
    .where(
      or(
        refs.length > 0
          ? and(eq(inboundEmails.mailboxId, mailboxId), inArray(inboundEmails.mailboxRef, refs))
          : undefined,
        messageIds.length > 0 ? inArray(inboundEmails.providerMessageId, messageIds) : undefined,
      ),
    );
  return new Set(rows.flatMap((row) => [row.ref, row.messageId].filter((id) => id !== null)));
}

/**
 * The inbox stopped letting Gaff in: a changed password, most often. Its card says so, and so
 * does one email, because enquiries go unanswered until they sign in again. Where it got to is
 * kept, so those that came in between are read then.
 */
async function closeIn(tx: Tx, organisationId: string, mailboxId: string): Promise<void> {
  const [closed] = await tx
    .update(mailboxes)
    .set({ status: 'closed', closedAt: sql`now()`, key: null })
    .where(and(eq(mailboxes.id, mailboxId), isConnected))
    .returning({ id: mailboxes.id });
  if (!closed) return;
  await recordEvent(tx, {
    organisationId,
    actor: { type: 'system' },
    type: 'mailbox.closed',
    subject: { type: 'mailbox', id: mailboxId },
    data: { mailboxId },
  });
  await enqueue(tx, 'send_account_email', { kind: 'mailbox_closed', organisationId, mailboxId });
}

/** Someone left the team: what only they can open is closed, and the key to it destroyed. */
export async function closeMailboxesOf(
  tx: Tx,
  organisationId: string,
  userId: string,
): Promise<void> {
  const theirs = await tx
    .select({ id: mailboxes.id })
    .from(mailboxes)
    .where(
      and(
        eq(mailboxes.organisationId, organisationId),
        eq(mailboxes.connectedBy, userId),
        isConnected,
      ),
    );
  for (const { id } of theirs) await closeIn(tx, organisationId, id);
  // Anything they'd only begun goes.
  await tx
    .delete(mailboxes)
    .where(
      and(
        eq(mailboxes.organisationId, organisationId),
        eq(mailboxes.connectedBy, userId),
        inArray(mailboxes.status, ['waiting_for_it', 'approved', 'choosing']),
      ),
    );
}
