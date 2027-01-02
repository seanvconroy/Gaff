import { and, count, eq, gt, or } from 'drizzle-orm';
import { db, type Tx, withOrg } from '@/db/client';
import { applications, inboundEmails, organisations } from '@/db/schema';
import { env } from '@/lib/env';
import { parseGaffAddress, type InboundEmail } from '@/ports/inbound-email';
import { enqueue } from '@/server/jobs/enqueue';
import { recordEvent } from '@/server/record/events';

export type ReceiveResult = 'stored' | 'duplicate' | 'unknown_recipient' | 'too_many';

/**
 * How many emails whose sender isn't proven one organisation's address takes in an hour. Anyone
 * can write to the address, so without a limit anyone could bury its real enquiries. Mail whose
 * sender is proven, and a renter's reply in their own thread, is never counted or refused.
 */
export const UNPROVEN_AN_HOUR = 100;

async function tooMany(tx: Tx, email: InboundEmail, ref: string | null): Promise<boolean> {
  if (email.senderProven) return false;
  if (ref) {
    const [thread] = await tx
      .select({ id: applications.id })
      .from(applications)
      .where(eq(applications.ref, ref));
    if (thread) return false;
  }
  const [lately] = await tx
    .select({ n: count() })
    .from(inboundEmails)
    .where(
      and(
        eq(inboundEmails.senderProven, false),
        gt(inboundEmails.createdAt, new Date(Date.now() - 60 * 60 * 1000)),
      ),
    );
  return (lately?.n ?? 0) >= UNPROVEN_AN_HOUR;
}

/**
 * R5: stores an email that arrived at a Gaff address, then queues it for reading (R6). It does
 * nothing else, so a parsing problem can never lose an enquiry. Safe to call twice.
 */
export async function receiveInboundEmail(email: InboundEmail): Promise<ReceiveResult> {
  const address = parseGaffAddress(email.recipient, env().INBOUND_DOMAIN);
  if (!address) return 'unknown_recipient';
  const [organisation] = await db()
    .select({ id: organisations.id })
    .from(organisations)
    .where(
      or(
        eq(organisations.inboundSlug, address.slug),
        eq(organisations.forwardingSlug, address.slug),
      ),
    );
  if (!organisation) return 'unknown_recipient';

  return withOrg(organisation.id, async (tx) => {
    if (await tooMany(tx, email, address.ref)) return 'too_many';
    return (await keepEmailIn(tx, organisation.id, email)) ? 'stored' : 'duplicate';
  });
}

/** Longer than any enquiry. */
const LONGEST_TEXT = 100_000;
/** Postgres holds no NUL, and refusing one would fail a job over and over. */
const plain = (words: string, longest = 1000) => words.replaceAll('\0', '').slice(0, longest);

/** Keeps an email and queues it for reading. Null when it's been kept already. */
export async function keepEmailIn(
  tx: Tx,
  organisationId: string,
  email: Omit<InboundEmail, 'provider'> & { provider: InboundEmail['provider'] | 'mailbox' },
  /** The connected inbox it was opened in, and that inbox's own ID for it. */
  from?: { mailboxId: string; ref: string },
): Promise<string | null> {
  const [stored] = await tx
    .insert(inboundEmails)
    .values({
      organisationId,
      provider: email.provider,
      providerMessageId: email.providerMessageId,
      recipient: email.recipient,
      fromAddress: plain(email.from),
      senderProven: email.senderProven,
      replyTo: email.replyTo ? plain(email.replyTo) : null,
      subject: plain(email.subject),
      text: plain(email.text, LONGEST_TEXT),
      receivedAt: email.receivedAt,
      mailboxId: from?.mailboxId ?? null,
      mailboxRef: from?.ref ?? null,
    })
    .onConflictDoNothing()
    .returning({ id: inboundEmails.id });
  if (!stored) return null;

  await enqueue(tx, 'process_inbound_email', { organisationId, inboundEmailId: stored.id });
  await recordEvent(tx, {
    organisationId,
    actor: { type: 'system' },
    type: 'email.received',
    subject: { type: 'inbound_email', id: stored.id },
    data: { inboundEmailId: stored.id },
  });
  return stored.id;
}
