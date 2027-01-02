import { and, eq } from 'drizzle-orm';
import { type Tx, withOrg, withSystem } from '@/db/client';
import { messages, operatorQuestions } from '@/db/schema';
import { referenceMissedIn } from '@/server/home-checks/referee';
import { recordEvent } from '@/server/record/events';

/**
 * An email on the new letting side didn't reach the renter: whoever lets the home sees it on
 * the home's card, with the renter's number to ring. Once for each renter, however many fail.
 */
export async function noteUndeliveredIn(
  tx: Tx,
  message: Pick<
    typeof messages.$inferSelect,
    'id' | 'organisationId' | 'lettingId' | 'applicationId' | 'letter' | 'checkId' | 'toAddress'
  >,
): Promise<void> {
  if (!message.letter || !message.applicationId) return;
  // One to a referee: the renter gave us the address, and can put it right.
  if (message.checkId) {
    return referenceMissedIn(tx, message.checkId, 'undelivered', message.toAddress ?? '');
  }
  const [waiting] = await tx
    .select({ id: operatorQuestions.id })
    .from(operatorQuestions)
    .where(
      and(
        eq(operatorQuestions.applicationId, message.applicationId),
        eq(operatorQuestions.reason, 'undelivered'),
        eq(operatorQuestions.status, 'open'),
      ),
    )
    .limit(1);
  if (waiting) return;
  await tx.insert(operatorQuestions).values({
    organisationId: message.organisationId,
    lettingId: message.lettingId,
    applicationId: message.applicationId,
    sourceMessageId: message.id,
    question: '',
    reason: 'undelivered',
  });
}

/** The email provider says an address turned an email away, after it was sent. */
export async function emailBounced(providerMessageId: string): Promise<void> {
  const [found] = await withSystem((tx) =>
    tx
      .select({ id: messages.id, organisationId: messages.organisationId })
      .from(messages)
      .where(and(eq(messages.providerMessageId, providerMessageId), eq(messages.status, 'sent'))),
  );
  if (!found) return;
  await withOrg(found.organisationId, async (tx) => {
    const [message] = await tx
      .update(messages)
      .set({ status: 'failed', failure: 'The address turned it away' })
      .where(and(eq(messages.id, found.id), eq(messages.status, 'sent')))
      .returning();
    if (!message) return;
    await recordEvent(tx, {
      organisationId: message.organisationId,
      lettingId: message.lettingId,
      actor: { type: 'system' },
      type: 'message.failed',
      subject: { type: 'message', id: message.id },
      data: { messageId: message.id, attempts: 1 },
    });
    await noteUndeliveredIn(tx, message);
  });
}
