import { and, eq, inArray, lt } from 'drizzle-orm';
import { emailSender, senderAddress } from '@/adapters/email';
import { smsSender } from '@/adapters/sms';
import { layOutEmail, layOutLetter } from '@/copy/email-layout';
import { withOrg, withSystem, type Tx } from '@/db/client';
import { applications, messages, organisations, users } from '@/db/schema';
import { senderName } from '@/domain/messages/email';
import type { Letter } from '@/domain/messages/letter';
import { listerFrom } from '@/domain/frame/frame';
import { env } from '@/lib/env';
import { listerColumns } from '@/server/frame/lister';
import { enqueue } from '@/server/jobs/enqueue';
import { noteUndeliveredIn } from '@/server/answering/undelivered';
import { recordEvent } from '@/server/record/events';

export type OutboundKind =
  /** The new letting side: the first email, and a question answered later. */
  | 'first_letter'
  | 'question_answered'
  | 'viewing_asked'
  /** About its viewings: one reminder to pick a time, a no, one called off, and the day after. */
  | 'pick_reminder'
  | 'not_invited'
  | 'viewing_off'
  | 'did_you_come'
  /** Applying: that it arrived, being added to one, a no, and the home coming free again. */
  | 'application_received'
  | 'household_added'
  | 'household_changed'
  | 'not_chosen'
  | 'offer_ended'
  | 'available_again'
  | 'landlord_choice'
  /** The checks: still to do, and a referee who can't or didn't answer. */
  | 'checks_reminder'
  | 'reference_missing'
  /** The lease, paying, the keys, and everyone still on the list once it's let. */
  | 'lease_ready'
  | 'lease_reminder'
  | 'lease_turn'
  | 'lease_signed'
  | 'account_changed'
  | 'money_in'
  | 'welcome'
  | 'page_added'
  | 'home_let'
  | 'first_reply'
  | 'answer'
  | 'operator_answer'
  | 'holding'
  | 'invitation'
  | 'waitlisted'
  | 'booking_confirmation'
  | 'reminder'
  | 'place_offered'
  | 'letting_closed'
  /** UX-LP-5 (BA-14): the fixed reply to an enquiry that came after enquiries closed. */
  | 'enquiries_closed'
  | 'apply_invitation'
  | 'checks_invitation'
  | 'reference_request'
  | 'reference_reminder'
  | 'landlord_approval'
  /** UX-OW-1: the owner's private link to follow the letting, when the agent shares it. */
  | 'owner_link'
  | 'offer'
  | 'offer_expired'
  | 'outcome'
  | 'agreement_ready'
  | 'agreement_signed'
  | 'payment_request'
  | 'payment_received'
  | 'inventory_shared'
  /** UX-NV-18: a message a person wrote themselves, to a renter or to the home's owner. */
  | 'message'
  | 'owner_message';

/** The kinds a person writes themselves, in Inbox: sent as written, and marked as theirs. */
export const WRITTEN_KINDS: readonly OutboundKind[] = ['message', 'owner_message'];

/**
 * Puts a message in the outbox (ADR-0010), in the caller's transaction. AI-written answers
 * wait for approval when approve-before-send is on (R29); fixed templates and a person's own
 * words are scheduled straight away.
 */
export async function queueMessage(
  tx: Tx,
  input: {
    organisationId: string;
    lettingId: string;
    /** Null for messages to a landlord or referee about the letting as a whole. */
    applicationId: string | null;
    kind: OutboundKind;
    author: 'template' | 'ai' | 'person';
    authorUserId?: string;
    templateKey?: string;
    toAddress: string;
    subject: string;
    body: string;
    inReplyToId?: string;
    sendAt?: Date;
    awaitApproval?: boolean;
    channel?: 'email' | 'sms';
    bookingId?: string;
    /** The new letting side: the same words, in parts, to lay out. */
    letter?: Letter;
    /** R18: the check a reference request or reminder belongs to. */
    checkId?: string;
  },
): Promise<string> {
  if (input.author === 'ai' && input.kind !== 'answer' && input.kind !== 'question_answered') {
    // CLAUDE.md rule 7: the AI writes only answers; everything else is a fixed template.
    throw new Error('The AI may only write answers to renters’ questions');
  }
  const sendAt = input.sendAt ?? new Date();
  const status = input.awaitApproval ? 'awaiting_approval' : 'scheduled';
  const [message] = await tx
    .insert(messages)
    .values({
      organisationId: input.organisationId,
      lettingId: input.lettingId,
      applicationId: input.applicationId,
      direction: 'outbound',
      channel: input.channel ?? 'email',
      bookingId: input.bookingId ?? null,
      checkId: input.checkId ?? null,
      kind: input.kind,
      templateKey: input.templateKey ?? null,
      author: input.author,
      authorUserId: input.authorUserId ?? null,
      toAddress: input.toAddress,
      subject: input.subject,
      body: input.body,
      letter: input.letter ?? null,
      status,
      sendAt,
      inReplyToId: input.inReplyToId ?? null,
    })
    .returning({ id: messages.id });
  if (status === 'scheduled') {
    await enqueue(
      tx,
      'send_message',
      { organisationId: input.organisationId, messageId: message!.id },
      { runAt: sendAt, jobKey: `send:${message!.id}` },
    );
  }
  return message!.id;
}

/** Schedules a message a person has approved (R29). */
export async function scheduleApproved(tx: Tx, organisationId: string, messageId: string) {
  await enqueue(tx, 'send_message', { organisationId, messageId }, { jobKey: `send:${messageId}` });
}

/** A send takes seconds. After this long as "sending", whatever was sending it has stopped. */
const STUCK_AFTER_MINUTES = 10;
/** The email provider remembers a message's key for a day, so asking again can't send it twice. */
const RETRY_WITHIN_HOURS = 23;
const ago = (minutes: number) => new Date(Date.now() - minutes * 60_000);

/**
 * Messages whose send was cut off (a server stopped mid-way) are queued again, each run of due
 * jobs. One stuck for longer than the provider remembers it may have gone already, so it's shown
 * as not sent and a person decides.
 */
export async function rescueStuckMessages(): Promise<void> {
  const stuck = await withSystem((tx) =>
    tx
      .select({ id: messages.id, organisationId: messages.organisationId })
      .from(messages)
      .where(and(eq(messages.status, 'sending'), lt(messages.updatedAt, ago(STUCK_AFTER_MINUTES))))
      .limit(100),
  );
  for (const { id, organisationId } of stuck) {
    await withOrg(organisationId, async (tx) => {
      const [message] = await tx
        .select()
        .from(messages)
        .where(
          and(
            eq(messages.id, id),
            eq(messages.status, 'sending'),
            lt(messages.updatedAt, ago(STUCK_AFTER_MINUTES)),
          ),
        )
        .for('update');
      if (!message) return;
      if (message.updatedAt > ago(RETRY_WITHIN_HOURS * 60)) {
        await tx.update(messages).set({ status: 'scheduled' }).where(eq(messages.id, id));
        await scheduleApproved(tx, organisationId, id);
        return;
      }
      await tx
        .update(messages)
        .set({ status: 'failed', failure: 'The send was cut off' })
        .where(eq(messages.id, id));
      await recordEvent(tx, {
        organisationId,
        lettingId: message.lettingId,
        actor: { type: 'system' },
        type: 'message.failed',
        subject: { type: 'message', id },
        data: { messageId: id, attempts: 1 },
      });
    });
  }
}

/**
 * The outbox dispatcher (runs in the worker). Sends a scheduled message once; a provider
 * failure is retried with backoff, and the last failure is shown to the operator.
 */
export async function sendMessage(input: {
  organisationId: string;
  messageId: string;
  attempt: number;
  maxAttempts: number;
}): Promise<'sent' | 'skipped'> {
  const claimed = await withOrg(input.organisationId, async (tx) => {
    const [row] = await tx
      .select({
        message: messages,
        ref: applications.ref,
        writer: users.name,
        operatorName: organisations.name,
        slug: organisations.inboundSlug,
        organisation: listerColumns,
      })
      .from(messages)
      .leftJoin(applications, eq(applications.id, messages.applicationId))
      .leftJoin(users, eq(users.id, messages.authorUserId))
      .innerJoin(organisations, eq(organisations.id, messages.organisationId))
      .where(and(eq(messages.id, input.messageId), eq(messages.status, 'scheduled')))
      .for('update', { of: messages });
    if (!row) return null;
    await tx.update(messages).set({ status: 'sending' }).where(eq(messages.id, input.messageId));
    return row;
  });
  if (!claimed) return 'skipped';

  const { message, ref, writer, operatorName, slug } = claimed;
  const config = env();
  // UX-PP-10: an email goes out in the one layout. Its words are the message's, unchanged, and
  // the message as it was written is still sent beside it as plain text.
  const email =
    message.channel === 'sms'
      ? null
      : message.letter
        ? layOutLetter({
            subject: message.subject ?? '',
            text: message.body,
            letter: message.letter,
            appUrl: config.APP_URL,
          })
        : layOutEmail({
            kind: message.kind,
            author: message.author as 'template' | 'ai' | 'person',
            subject: message.subject ?? '',
            body: message.body,
            lister: listerFrom(claimed.organisation),
            appUrl: config.APP_URL,
          });
  try {
    const { providerMessageId } =
      email === null
        ? await smsSender().send({ to: message.toAddress!, body: message.body })
        : await emailSender().send({
            to: message.toAddress!,
            from: {
              // UX-NV-18: a message a person wrote themselves says so, in who it is from.
              name: senderName({
                kind: message.kind,
                operatorName,
                writer: message.author === 'person' ? writer : null,
              }),
              address: senderAddress(slug),
            },
            // A renter's replies thread to their application. Anyone else's (a referee, a
            // landlord) go to the operator's own Gaff address, where a person sees them.
            replyTo:
              ref && !message.checkId
                ? `${slug}+${ref}@${config.INBOUND_DOMAIN}`
                : `${slug}@${config.INBOUND_DOMAIN}`,
            subject: message.subject ?? '',
            text: email.text,
            html: email.html,
            idempotencyKey: `message/${message.id}`,
          });
    await withOrg(input.organisationId, async (tx) => {
      await tx
        .update(messages)
        .set({ status: 'sent', sentAt: new Date(), providerMessageId, failure: null })
        .where(eq(messages.id, message.id));
      await recordEvent(tx, {
        organisationId: input.organisationId,
        lettingId: message.lettingId,
        actor:
          message.author === 'person'
            ? { type: 'person', userId: message.authorUserId! }
            : message.author === 'ai'
              ? { type: 'ai' }
              : { type: 'system' },
        type: 'message.sent',
        subject: { type: 'message', id: message.id },
        data: {
          messageId: message.id,
          kind: message.kind as OutboundKind,
          channel: message.channel === 'sms' ? 'sms' : 'email',
          author: message.author as 'template' | 'ai' | 'person',
          applicationId: message.applicationId,
          checkId: message.checkId,
        },
      });
    });
    return 'sent';
  } catch (error) {
    const lastTry = input.attempt >= input.maxAttempts;
    await withOrg(input.organisationId, async (tx) => {
      await tx
        .update(messages)
        .set({
          status: lastTry ? 'failed' : 'scheduled',
          failure: error instanceof Error ? error.message.slice(0, 500) : 'Unknown error',
        })
        .where(eq(messages.id, message.id));
      if (lastTry) {
        await recordEvent(tx, {
          organisationId: input.organisationId,
          lettingId: message.lettingId,
          actor: { type: 'system' },
          type: 'message.failed',
          subject: { type: 'message', id: message.id },
          data: { messageId: message.id, attempts: input.attempt },
        });
        await noteUndeliveredIn(tx, message);
      }
    });
    throw error;
  }
}

/** Cancels a booking's confirmation and reminders that haven't gone yet (R13). */
export async function cancelBookingMessages(tx: Tx, bookingId: string): Promise<void> {
  await tx
    .update(messages)
    .set({ status: 'cancelled' })
    .where(
      and(
        eq(messages.bookingId, bookingId),
        inArray(messages.status, ['scheduled', 'awaiting_approval']),
      ),
    );
}
