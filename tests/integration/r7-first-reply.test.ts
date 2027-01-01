import { and, desc, eq } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { db, withOrg } from '@/db/client';
import { devOutbox, events, messages } from '@/db/schema';
import { createLetting } from '@/server/lettings/create-letting';
import { startTakingEnquiries } from '@/server/lettings/go-live';
import { recordRentCheck } from '@/server/lettings/rent-check';
import { setCriteria } from '@/server/lettings/set-criteria';
import { addViewingSession } from '@/server/lettings/viewing-sessions';
import { queueMessage, rescueStuckMessages, sendMessage } from '@/server/messages/outbox';
import { daftEnquiry, myhomeEnquiry } from '../fixtures/emails';
import { aLetting, aViewingSession } from '../fixtures/lettings';
import { aLiveLetting, createTestMember, deliverEmail, queuedJobs } from './helpers';

async function firstReplies(organisationId: string, applicationId: string) {
  return withOrg(organisationId, (tx) =>
    tx
      .select()
      .from(messages)
      .where(and(eq(messages.applicationId, applicationId), eq(messages.kind, 'first_reply'))),
  );
}

describe('R7: the first reply', () => {
  it('is queued with the enquiry, as fixed wording, even with approve-before-send on (Q1)', async () => {
    const member = await createTestMember();
    await aLiveLetting(member);
    const outcome = await deliverEmail(member, daftEnquiry);
    if (outcome.kind !== 'enquiry') throw new Error('expected an enquiry');
    const [reply] = await firstReplies(member.organisationId, outcome.applicationId);
    expect(reply).toMatchObject({
      direction: 'outbound',
      author: 'template',
      templateKey: 'first_reply@1',
      status: 'scheduled',
      toAddress: 'aoife.byrne@example.ie',
      subject: 'Your enquiry about 12 Ranelagh Road',
    });
    expect(reply!.body).toContain('AI assistant');
    expect(reply!.body).toMatch(/http:\/\/localhost:3000\/r\/[A-Za-z0-9_-]{43}/);
    const jobs = await queuedJobs('send_message');
    expect(jobs.some((job) => job.messageId === reply!.id)).toBe(true);
  });

  it('is sent from the operator, with replies coming back to Gaff in the renter’s thread', async () => {
    const member = await createTestMember({ organisation: 'Halcyon Lettings' });
    await aLiveLetting(member);
    const outcome = await deliverEmail(member, daftEnquiry);
    if (outcome.kind !== 'enquiry') throw new Error('expected an enquiry');
    const [reply] = await firstReplies(member.organisationId, outcome.applicationId);
    expect(
      await sendMessage({
        organisationId: member.organisationId,
        messageId: reply!.id,
        attempt: 1,
        maxAttempts: 10,
      }),
    ).toBe('sent');
    const [mail] = await db()
      .select()
      .from(devOutbox)
      .where(eq(devOutbox.toAddress, 'aoife.byrne@example.ie'))
      .orderBy(desc(devOutbox.createdAt))
      .limit(1);
    expect(mail?.fromAddress).toMatch(
      /^"Halcyon Lettings via Gaff" <halcyon-lettings(-\d+)?@mail\.gaff\.test>$/,
    );
    expect(mail?.replyTo).toMatch(/^halcyon-lettings(-\d+)?\+[a-z0-9]{12}@in\.gaff\.test$/);
    const [sent] = await firstReplies(member.organisationId, outcome.applicationId);
    expect(sent?.status).toBe('sent');
    expect(sent?.sentAt).not.toBeNull();
    // A second run of the same job sends nothing more.
    expect(
      await sendMessage({
        organisationId: member.organisationId,
        messageId: reply!.id,
        attempt: 2,
        maxAttempts: 10,
      }),
    ).toBe('skipped');
    const sentEvents = await withOrg(member.organisationId, (tx) =>
      tx.select().from(events).where(eq(events.type, 'message.sent')),
    );
    expect(sentEvents.map((e) => e.data)).toEqual([
      {
        messageId: reply!.id,
        kind: 'first_reply',
        channel: 'email',
        author: 'template',
        // UX-ME-1: whose it was, as an ID, so the renter's funnel can count it as delivered.
        applicationId: outcome.applicationId,
        checkId: null,
      },
    ]);
  });

  it('UX-PP-10, UX-AI-10: goes out in the email layout, with its words unchanged as plain text', async () => {
    const member = await createTestMember({ organisation: 'Halcyon Lettings' });
    await aLiveLetting(member);
    const outcome = await deliverEmail(member, daftEnquiry);
    if (outcome.kind !== 'enquiry') throw new Error('expected an enquiry');
    const [reply] = await firstReplies(member.organisationId, outcome.applicationId);
    await sendMessage({
      organisationId: member.organisationId,
      messageId: reply!.id,
      attempt: 1,
      maxAttempts: 10,
    });
    const [mail] = await db()
      .select()
      .from(devOutbox)
      .where(eq(devOutbox.toAddress, 'aoife.byrne@example.ie'))
      .orderBy(desc(devOutbox.createdAt))
      .limit(1);
    // The plain-text alternative is the fixed wording, byte for byte.
    expect(mail!.text).toBe(reply!.body);
    expect(mail!.subject).toBe('Your enquiry about 12 Ranelagh Road');
    const html = mail!.html!;
    // Rule 6: the first message still says who is writing, and how to reach a person.
    expect(html).toContain('I’m Halcyon Lettings’ AI assistant.');
    expect(html).toContain('If you’d rather talk to a person, just reply and say so.');
    // The renter's link is one button with a label, not a web address to read.
    const link = /http:\/\/localhost:3000\/r\/[A-Za-z0-9_-]{43}/.exec(reply!.body)![0];
    expect(html).toContain(`<a href="${link}" data-email="button"`);
    expect(html).toContain('>Answer a few questions</a>');
    expect(html.replace(/<[^>]+>/g, '')).not.toMatch(/https?:\/\//);
    // A renter's email is Gaff's, with the lister named in its footer.
    expect(html).toContain('<img src="http://localhost:3000/email/wordmark.png"');
    expect(html).toContain('alt="Gaff"');
    expect(html).toContain('Halcyon Lettings</span>');
  });

  it('is sent once per renter, even when they enquire on both portals', async () => {
    const member = await createTestMember();
    await aLiveLetting(member);
    const first = await deliverEmail(member, daftEnquiry);
    await deliverEmail(member, {
      ...myhomeEnquiry,
      text: myhomeEnquiry.text.replace('ciaran.os@example.ie', 'aoife.byrne@example.ie'),
    });
    if (first.kind !== 'enquiry') throw new Error('expected an enquiry');
    expect(await firstReplies(member.organisationId, first.applicationId)).toHaveLength(1);
  });

  it('waits while the home is being set up, then goes out when it goes live', async () => {
    const member = await createTestMember();
    const { lettingId } = await createLetting(member, aLetting());
    const outcome = await deliverEmail(member, daftEnquiry);
    if (outcome.kind !== 'enquiry') throw new Error('expected an enquiry');
    expect(await firstReplies(member.organisationId, outcome.applicationId)).toEqual([]);
    await addViewingSession(member, lettingId, aViewingSession());
    await setCriteria(member, lettingId, { noPets: false });
    await recordRentCheck(member, lettingId, { lastLet: 'never' }, 185_000);
    await startTakingEnquiries(member, lettingId);
    const [reply] = await firstReplies(member.organisationId, outcome.applicationId);
    expect(reply?.status).toBe('scheduled');
    // No criteria, so no questions to answer and no private link.
    expect(reply?.body).toContain('You don’t need to do anything else for now.');
  });
});

describe('R7: a message whose send was cut off', () => {
  async function stuckFor(hours: number) {
    const member = await createTestMember();
    await aLiveLetting(member);
    const outcome = await deliverEmail(member, daftEnquiry);
    if (outcome.kind !== 'enquiry') throw new Error('expected an enquiry');
    const [reply] = await firstReplies(member.organisationId, outcome.applicationId);
    await withOrg(member.organisationId, (tx) =>
      tx
        .update(messages)
        .set({ status: 'sending', updatedAt: new Date(Date.now() - hours * 3_600_000) })
        .where(eq(messages.id, reply!.id)),
    );
    await rescueStuckMessages();
    const [after] = await firstReplies(member.organisationId, outcome.applicationId);
    return { member, reply: after! };
  }

  it('is queued again, and goes', async () => {
    const { member, reply } = await stuckFor(1);
    expect(reply.status).toBe('scheduled');
    const sent = await sendMessage({
      organisationId: member.organisationId,
      messageId: reply.id,
      attempt: 1,
      maxAttempts: 10,
    });
    expect(sent).toBe('sent');
  });

  it('is left alone while it may still be sending', async () => {
    expect((await stuckFor(0.1)).reply.status).toBe('sending');
  });

  it('is shown as not sent once it’s too old to send without the risk of sending twice', async () => {
    expect((await stuckFor(48)).reply.status).toBe('failed');
  });
});

describe('Compliance: the AI writes only answers (CLAUDE.md rule 7)', () => {
  it('refuses an AI-written message of any other kind', async () => {
    const member = await createTestMember();
    const { lettingId } = await aLiveLetting(member);
    const outcome = await deliverEmail(member, daftEnquiry);
    if (outcome.kind !== 'enquiry') throw new Error('expected an enquiry');
    await expect(
      withOrg(member.organisationId, (tx) =>
        queueMessage(tx, {
          organisationId: member.organisationId,
          lettingId,
          applicationId: outcome.applicationId,
          kind: 'invitation',
          author: 'ai',
          toAddress: 'aoife.byrne@example.ie',
          subject: 'x',
          body: 'x',
        }),
      ),
    ).rejects.toThrow(/only write answers/);
  });
});
