import { and, count, eq, gt } from 'drizzle-orm';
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
    .where(eq(organisations.inboundSlug, address.slug));
  if (!organisation) return 'unknown_recipient';

  return withOrg(organisation.id, async (tx) => {
    if (await tooMany(tx, email, address.ref)) return 'too_many';
    const [stored] = await tx
      .insert(inboundEmails)
      .values({
        organisationId: organisation.id,
        provider: email.provider,
        providerMessageId: email.providerMessageId,
        recipient: email.recipient,
        fromAddress: email.from,
        senderProven: email.senderProven,
        replyTo: email.replyTo ?? null,
        subject: email.subject,
        text: email.text,
        receivedAt: email.receivedAt,
      })
      .onConflictDoNothing()
      .returning({ id: inboundEmails.id });
    if (!stored) return 'duplicate';

    await enqueue(tx, 'process_inbound_email', {
      organisationId: organisation.id,
      inboundEmailId: stored.id,
    });
    await recordEvent(tx, {
      organisationId: organisation.id,
      actor: { type: 'system' },
      type: 'email.received',
      subject: { type: 'inbound_email', id: stored.id },
      data: { inboundEmailId: stored.id },
    });
    return 'stored';
  });
}
