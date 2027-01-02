import { and, desc, eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import { fakeAi } from '@/adapters/ai/fake';
import { withOrg } from '@/db/client';
import { aiDrafts, decisions, lettingFacts, messages, operatorQuestions } from '@/db/schema';
import { draftAnswersFor } from '@/server/answers/draft';
import {
  answerQuestion,
  approveMessage,
  discardDraft,
  setApproveBeforeSend,
} from '@/server/answers/review';
import { inboxFor, threadFor } from '@/server/inbox/queries';
import { sweepPersonalData } from '@/server/retention/sweep';
import { daftEnquiry } from '../fixtures/emails';
import { aLiveLetting, createTestMember, deliverEmail, type Member } from './helpers';

/** A Daft enquiry from a given renter asking the given message, processed and drafted. */
async function ask(
  member: Member,
  message: string,
  email = 'aoife.byrne@example.ie',
  phone = '087 123 4567',
) {
  const outcome = await deliverEmail(member, {
    ...daftEnquiry,
    replyTo: `Renter <${email}>`,
    text: daftEnquiry.text
      .replace('aoife.byrne@example.ie', email)
      .replace('087 123 4567', phone)
      .replace('Hi, is the apartment still available? Is there parking?\nThanks, Aoife', message),
  });
  if (outcome.kind !== 'enquiry' && outcome.kind !== 'repeat') {
    throw new Error('expected an enquiry');
  }
  const [inbound] = await withOrg(member.organisationId, (tx) =>
    tx
      .select({ id: messages.id })
      .from(messages)
      .where(
        and(eq(messages.applicationId, outcome.applicationId), eq(messages.direction, 'inbound')),
      )
      .orderBy(desc(messages.createdAt))
      .limit(1),
  );
  await draftAnswersFor({ organisationId: member.organisationId, messageId: inbound!.id });
  return { applicationId: outcome.applicationId, inboundId: inbound!.id };
}

async function answerMessages(member: Member, applicationId: string) {
  return withOrg(member.organisationId, (tx) =>
    tx
      .select()
      .from(messages)
      .where(and(eq(messages.applicationId, applicationId), eq(messages.kind, 'answer'))),
  );
}

/** UX-NV-2: questions only a person can answer wait in the renter's conversation, in Inbox. */
async function openQuestions(member: Member, applicationId: string) {
  const thread = await threadFor(member, { kind: 'renter', id: applicationId });
  if (thread?.kind !== 'renter' || thread.reply.kind === 'write') return [];
  return thread.reply.questions;
}

describe('R8 and R29: answers from the facts, approved by a person', () => {
  it('drafts an answer from the facts, and holds it for approval (R29 on by default)', async () => {
    const member = await createTestMember();
    await aLiveLetting(member);
    const { applicationId, inboundId } = await ask(member, 'Is there parking?');
    const [answer] = await answerMessages(member, applicationId);
    expect(answer).toMatchObject({
      author: 'ai',
      status: 'awaiting_approval',
      inReplyToId: inboundId,
    });
    expect(answer!.body).toContain('You asked: Is there parking?\nYes, there’s on-street parking.');
    expect(answer!.body).toMatch(/AI assistant$/);
    const [draft] = await withOrg(member.organisationId, (tx) =>
      tx.select().from(aiDrafts).where(eq(aiDrafts.sourceMessageId, inboundId)),
    );
    expect(draft).toMatchObject({
      factIds: ['core:parking'],
      answered: 1,
      toOperator: 0,
      model: 'fake',
    });
    // UX-NV-2: it waits in the renter's conversation, in Inbox, which needs the member.
    const { conversations } = await inboxFor(member);
    expect(conversations).toMatchObject([
      { key: `renter-${applicationId}`, waiting: 'draft', needsYou: true },
    ]);
  });

  it('sends it once a person approves, as their recorded decision', async () => {
    const member = await createTestMember();
    await aLiveLetting(member);
    const { applicationId } = await ask(member, 'Is there parking?');
    const [answer] = await answerMessages(member, applicationId);
    await approveMessage(member, answer!.id, `${answer!.body}\n\nP.S. It's a quiet street.`);
    const [approved] = await answerMessages(member, applicationId);
    expect(approved).toMatchObject({ status: 'scheduled', approvedBy: member.userId });
    expect(approved!.body).toContain("P.S. It's a quiet street.");
    const [decision] = await withOrg(member.organisationId, (tx) =>
      tx.select().from(decisions).where(eq(decisions.kind, 'approve_message')),
    );
    expect(decision).toMatchObject({
      decidedBy: member.userId,
      basis: { messageId: answer!.id, edited: true },
    });
  });

  it('sends AI answers straight away when the admin switches approve-before-send off', async () => {
    const member = await createTestMember();
    await aLiveLetting(member);
    await setApproveBeforeSend(member, false);
    const { applicationId } = await ask(member, 'Is there parking?');
    const [answer] = await answerMessages(member, applicationId);
    expect(answer?.status).toBe('scheduled');
  });

  it('answers protected-ground questions with fixed, lawful wording, no AI, no approval (Q7)', async () => {
    const member = await createTestMember();
    await aLiveLetting(member);
    const { applicationId } = await ask(member, 'Do you accept HAP?');
    const [answer] = await answerMessages(member, applicationId);
    expect(answer).toMatchObject({ author: 'template', status: 'scheduled' });
    expect(answer!.body).toContain('Housing Assistance Payment (HAP) is welcome here');
  });

  it('passes what the facts don’t cover to a person, who answers once for everyone', async () => {
    const member = await createTestMember();
    const { lettingId } = await aLiveLetting(member);
    const first = await ask(member, 'Is there a garden?');
    expect(await answerMessages(member, first.applicationId)).toEqual([]);
    const [question] = await openQuestions(member, first.applicationId);
    expect(question).toMatchObject({ question: 'Is there a garden?', reason: 'no_facts' });

    await answerQuestion(member, question!.id, 'Yes, a small back garden.', true);
    const [reply] = await withOrg(member.organisationId, (tx) =>
      tx
        .select()
        .from(messages)
        .where(
          and(
            eq(messages.applicationId, first.applicationId),
            eq(messages.kind, 'operator_answer'),
          ),
        ),
    );
    expect(reply).toMatchObject({
      author: 'person',
      authorUserId: member.userId,
      status: 'scheduled',
    });
    const facts = await withOrg(member.organisationId, (tx) =>
      tx.select().from(lettingFacts).where(eq(lettingFacts.lettingId, lettingId)),
    );
    expect(facts.map((f) => f.question)).toContain('Is there a garden?');

    // The next renter who asks gets the answer from the remembered fact.
    const second = await ask(member, 'Does it have a garden?', 'ciaran@example.ie', '086 765 4321');
    const [answer] = await answerMessages(member, second.applicationId);
    expect(answer!.body).toContain('Yes, a small back garden.');
  });

  it('remembers the question without the name or number of whoever asked it, and only while they’re on Gaff', async () => {
    const member = await createTestMember();
    const { lettingId } = await aLiveLetting(member);
    const { applicationId } = await ask(
      member,
      'Is there a garden for Aoife Byrne to ring 087 123 4567 about?',
    );
    const [question] = await openQuestions(member, applicationId);
    await answerQuestion(member, question!.id, 'Yes, a small back garden.', true);
    const kept = () =>
      withOrg(member.organisationId, (tx) =>
        tx
          .select()
          .from(lettingFacts)
          .where(
            and(eq(lettingFacts.lettingId, lettingId), eq(lettingFacts.source, 'operator_answer')),
          ),
      );
    const [fact] = await kept();
    expect(fact!.question).toBe('Is there a garden for [name] [name] to ring [phone] about?');
    await sweepPersonalData(new Date(Date.now() + 400 * 86_400_000), member.organisationId);
    const [after] = await kept();
    expect(after).toMatchObject({ question: null, retiredAt: expect.any(Date) });
  });

  it('won’t remember or send an operator answer that touches a protected ground', async () => {
    const member = await createTestMember();
    await aLiveLetting(member);
    const { applicationId } = await ask(member, 'Is there a garden?');
    const [question] = await openQuestions(member, applicationId);
    await expect(
      answerQuestion(member, question!.id, 'Yes, ideal for kids.', true),
    ).rejects.toThrow(/family status/);
  });

  it('sends a request for a person straight to a person, with no AI', async () => {
    const member = await createTestMember();
    await aLiveLetting(member);
    const { inboundId } = await ask(member, 'Could I speak to someone about this please?');
    const questions = await withOrg(member.organisationId, (tx) =>
      tx.select().from(operatorQuestions).where(eq(operatorQuestions.sourceMessageId, inboundId)),
    );
    expect(questions.map((q) => q.reason)).toEqual(['asked_for_person']);
    const drafts = await withOrg(member.organisationId, (tx) =>
      tx.select().from(aiDrafts).where(eq(aiDrafts.sourceMessageId, inboundId)),
    );
    expect(drafts).toEqual([]);
  });

  it('when a person won’t send a draft, the questions go to them instead', async () => {
    const member = await createTestMember();
    await aLiveLetting(member);
    const { applicationId } = await ask(member, 'Is there parking?');
    const [answer] = await answerMessages(member, applicationId);
    await discardDraft(member, answer!.id);
    expect((await answerMessages(member, applicationId))[0]?.status).toBe('discarded');
    expect((await openQuestions(member, applicationId)).map((q) => q.reason)).toEqual([
      'draft_not_sent',
    ]);
  });

  it('if the AI is down, nothing is lost: the questions go to a person', async () => {
    const member = await createTestMember();
    await aLiveLetting(member);
    const spy = vi.spyOn(fakeAi, 'draftAnswers').mockRejectedValueOnce(new Error('timeout'));
    vi.spyOn(console, 'error').mockImplementationOnce(() => {});
    const { applicationId } = await ask(member, 'Is there parking?');
    spy.mockRestore();
    expect((await openQuestions(member, applicationId)).map((q) => q.question)).toEqual([
      'Is there parking?',
    ]);
  });

  it('only sends the AI redacted questions, never the renter’s name or contact details', async () => {
    const member = await createTestMember();
    await aLiveLetting(member);
    const spy = vi.spyOn(fakeAi, 'draftAnswers');
    await ask(member, 'Hi, Aoife Byrne here (087 123 4567). Is there parking, Aoife?');
    const sent = JSON.stringify(spy.mock.calls[0]?.[0]?.questions);
    spy.mockRestore();
    // A phone number as written above: a bare "087" also turns up inside random IDs.
    expect(sent).not.toMatch(/Aoife|Byrne|087 \d{3} \d{4}|example\.ie/);
    expect(sent).toContain('[name]');
  });
});
