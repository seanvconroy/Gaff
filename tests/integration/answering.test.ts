import { and, asc, eq } from 'drizzle-orm';
import { beforeEach, describe, expect, it } from 'vitest';
import { db, withOrg } from '@/db/client';
import {
  applications,
  events,
  inboundEmails,
  lettingFacts,
  lettings,
  messages,
  operatorQuestions,
  organisations,
} from '@/db/schema';
import { confirmAgency } from '@/server/accounts/staff';
import { answerQuestion, askOnPage, closeQuestion } from '@/server/answering/answer';
import { draftAnswersFor } from '@/server/answers/draft';
import type { Staff } from '@/server/auth/staff';
import { inboxPromptFactsFor } from '@/server/activation/activation';
import { askFromPage, askToView, homePageFor } from '@/server/answering/page';
import { emailBounced } from '@/server/answering/undelivered';
import { dashboardFor } from '@/server/dashboard/dashboard';
import { myHomes, sayWhichHome, setAnswering, setAnswersNewHomes } from '@/server/home-cards/cards';
import { sendMessage } from '@/server/messages/outbox';
import { sweepPersonalData } from '@/server/retention/sweep';
import { daftEnquiryAsSent, myhomeEnquiry } from '../fixtures/emails';
import { createTestMember, deliverEmail, type Member } from './helpers';

async function onTheNewSide(options: Parameters<typeof createTestMember>[0] = {}): Promise<Member> {
  const member = await createTestMember(options);
  await db()
    .update(organisations)
    .set({ newLettingSince: new Date(), phone: '020 910 0142' })
    .where(eq(organisations.id, member.organisationId));
  return member;
}

/** The same Daft enquiry from somebody else, asking something else. */
const ask = (message: string, name = 'Priya', email = 'priya.nair@example.ie') => ({
  ...daftEnquiryAsSent,
  text: daftEnquiryAsSent.text
    .replace('Hi, is this still available? We could move in January.', message)
    .replace('First name: Priya', `First name: ${name}`)
    .replaceAll('priya.nair@example.ie', email)
    .replaceAll('0871234567', name === 'Priya' ? '0871234567' : `08${email.length}7654321`),
});

const placed = async (member: Member, email: Parameters<typeof deliverEmail>[1]) => {
  const outcome = await deliverEmail(member, email);
  if (!('applicationId' in outcome)) throw new Error(`not placed: ${outcome.kind}`);
  return outcome;
};

const sentTo = (member: Member, applicationId: string) =>
  withOrg(member.organisationId, (tx) =>
    tx
      .select()
      .from(messages)
      .where(and(eq(messages.applicationId, applicationId), eq(messages.direction, 'outbound')))
      .orderBy(asc(messages.createdAt)),
  );

const questionsOn = (member: Member) =>
  withOrg(member.organisationId, (tx) =>
    tx.select().from(operatorQuestions).orderBy(asc(operatorQuestions.createdAt)),
  );

/** A reply to Gaff's own address, read by its job. */
async function reply(member: Member, applicationId: string, text: string) {
  const [application] = await withOrg(member.organisationId, (tx) =>
    tx.select().from(applications).where(eq(applications.id, applicationId)),
  );
  const [organisation] = await db()
    .select({ slug: organisations.inboundSlug })
    .from(organisations)
    .where(eq(organisations.id, member.organisationId));
  const outcome = await deliverEmail(
    member,
    { from: application!.email, subject: 'Re: Yes, it’s still available', text },
    `${organisation!.slug}+${application!.ref}@in.gaff.test`,
  );
  if (outcome.kind !== 'reply') throw new Error(`not a reply: ${outcome.kind}`);
  await draftAnswersFor({ organisationId: member.organisationId, messageId: outcome.messageId });
  return outcome;
}

describe('Switched on, Gaff answers everyone who asks', () => {
  let member: Member;
  beforeEach(async () => {
    member = await onTheNewSide();
  });

  it('answers whoever was waiting, once each, then each new person as they ask', async () => {
    const priya = await placed(member, ask('Is this still available? Is there parking?'));
    const { lettingId } = priya;
    expect(await sentTo(member, priya.applicationId)).toEqual([]);
    await Promise.all([
      setAnswering(member, lettingId, 'on'),
      setAnswering(member, lettingId, 'on'),
    ]);
    const [letter, ...more] = await sentTo(member, priya.applicationId);
    expect(more).toEqual([]);
    expect(letter).toMatchObject({
      kind: 'first_letter',
      author: 'template',
      status: 'scheduled',
      toAddress: 'priya.nair@example.ie',
      subject: 'Yes, it’s still available: Apartment 9, Linden Court',
    });
    expect(letter!.body).toContain('I’m Gaff, an AI assistant answering for Ann.');
    expect(letter!.body).toContain('I’ve asked Ann about parking');
    expect(letter!.body).toContain('€2,400 a month · BER A3');
    expect(letter!.body).toMatch(/PSRA 001234, 020 910 0142\. Daft passed on your details/);

    const tom = await placed(member, ask('Is it available?', 'Tom', 'tom@example.ie'));
    expect(await sentTo(member, tom.applicationId)).toHaveLength(1);
    // The same person from a second site: one page, one reply.
    await placed(member, ask('Is it available?', 'Tom', 'tom@example.ie'));
    expect(await sentTo(member, tom.applicationId)).toHaveLength(1);
  });

  it('sends the letter laid out, with the same words as its plain text', async () => {
    const { applicationId, lettingId } = await placed(member, ask('Is there parking?'));
    await setAnswering(member, lettingId, 'on');
    const [letter] = await sentTo(member, applicationId);
    const sent = await sendMessage({
      organisationId: member.organisationId,
      messageId: letter!.id,
      attempt: 1,
      maxAttempts: 3,
    });
    expect(sent).toBe('sent');
    const { cards } = await myHomes(member);
    expect(cards[0]).toMatchObject({ title: 'Is there parking?', needsYou: true });
  });

  it('writes to nobody the person letting has answered themselves', async () => {
    const before = await placed(member, ask('Is it available?'));
    await setAnswering(member, before.lettingId, 'off');
    const while_ = await placed(member, ask('Is it available?', 'Tom', 'tom@example.ie'));
    await setAnswering(member, before.lettingId, 'on');
    const after = await placed(member, ask('Is it available?', 'Ana', 'ana.costa@example.ie'));
    expect(await sentTo(member, before.applicationId)).toEqual([]);
    expect(await sentTo(member, while_.applicationId)).toEqual([]);
    expect(await sentTo(member, after.applicationId)).toHaveLength(1);
  });

  it('waits for the agency to be confirmed, then answers them all', async () => {
    const agency = await onTheNewSide({ confirmed: false });
    const { applicationId, lettingId } = await placed(agency, ask('Is it available?'));
    await setAnswering(agency, lettingId, 'on');
    expect(await sentTo(agency, applicationId)).toEqual([]);
    expect((await myHomes(agency)).cards[0]!.title).toBe('We’re confirming your agency');
    await confirmAgency({ userId: agency.userId } as Staff, agency.organisationId);
    expect(await sentTo(agency, applicationId)).toHaveLength(1);
  });

  it('comes from the owner when it’s their own home', async () => {
    const owner = await onTheNewSide({ kind: 'private_landlord', name: 'Niall Byrne' });
    const { applicationId, lettingId } = await placed(owner, ask('Is it available?'));
    await setAnswering(owner, lettingId, 'on');
    const [letter] = await sentTo(owner, applicationId);
    expect(letter!.letter).toMatchObject({ from: { name: 'Niall Byrne' } });
    expect(letter!.body).toContain('answering for Niall, the owner.');
    expect(letter!.body).not.toContain('PSRA');
  });
});

describe('A question is answered once, for everyone', () => {
  async function aQuestion(message = 'Is there parking?') {
    const member = await onTheNewSide();
    const priya = await placed(member, ask(message));
    await setAnswering(member, priya.lettingId, 'on');
    const [question] = await questionsOn(member);
    return { member, priya, lettingId: priya.lettingId, question: question! };
  }

  it('one tap tells everyone who asked, and then anyone who does', async () => {
    const { member, priya, question } = await aQuestion();
    const tom = await placed(member, ask('Does it have a parking space?', 'Tom', 'tom@example.ie'));
    await answerQuestion(member, question.id, { tap: 'yes' });
    for (const { applicationId } of [priya, tom]) {
      const letters = await sentTo(member, applicationId);
      expect(letters.map((each) => [each.kind, each.author])).toEqual([
        ['first_letter', 'template'],
        ['question_answered', 'person'],
      ]);
      expect(letters[1]!.body).toContain('Yes, there is.');
    }
    const ana = await placed(member, ask('Is there any parking?', 'Ana', 'ana.costa@example.ie'));
    const [first, ...more] = await sentTo(member, ana.applicationId);
    expect(more).toEqual([]);
    expect(first!.body).toContain('Is there any parking?\nYes, there is.');
    expect((await questionsOn(member)).every((each) => each.status === 'answered')).toBe(true);
    expect((await myHomes(member)).cards[0]!.needsYou).toBe(false);
  });

  it('what someone asks about themselves is answered to them alone', async () => {
    const { member, priya, question } = await aQuestion('Could I move in on the 1st?');
    const tom = await placed(member, ask('Could I move in on the 1st?', 'Tom', 'tom@example.ie'));
    await answerQuestion(member, question.id, { reply: 'Yes, that suits us.' });
    expect(await sentTo(member, priya.applicationId)).toHaveLength(2);
    expect(await sentTo(member, tom.applicationId)).toHaveLength(1);
    expect((await myHomes(member)).cards[0]!.reply!.questionId).not.toBe(question.id);
  });

  it('an enquiry’s own words never become a fact the AI reads; its topic may', async () => {
    const { member, lettingId, question } = await aQuestion('What’s the heating like?');
    await answerQuestion(member, question.id, { reply: 'Gas, with a new boiler.' });
    const facts = () =>
      withOrg(member.organisationId, (tx) =>
        tx.select().from(lettingFacts).where(eq(lettingFacts.lettingId, lettingId)),
      );
    expect(await facts()).toEqual([]);
    // The same words from someone else still get the answer.
    const tom = await placed(member, ask('What’s the heating like?', 'Tom', 'tom@example.ie'));
    expect((await sentTo(member, tom.applicationId))[0]!.body).toContain('Gas, with a new boiler.');
    const ana = await placed(member, ask('Is there a lift?', 'Ana', 'ana.costa@example.ie'));
    const lift = (await questionsOn(member)).find(
      (each) => each.applicationId === ana.applicationId,
    );
    await answerQuestion(member, lift!.id, { tap: 'no' });
    expect(await facts()).toMatchObject([{ question: 'Is there a lift?', topic: 'lift' }]);
  });

  it('needing something changed goes to a person, in full, and is never remembered', async () => {
    const { member, lettingId, question } = await aQuestion('I use a wheelchair. Is there a lift?');
    expect(question).toMatchObject({
      reason: 'adjustment',
      question: 'I use a wheelchair. Is there a lift?',
    });
    await answerQuestion(member, question.id, { reply: 'Yes, and the door is step-free.' });
    const [stored] = await questionsOn(member);
    expect(stored).toMatchObject({ shared: false, answerFactId: null });
    const tom = await placed(member, ask('Is there a lift?', 'Tom', 'tom@example.ie'));
    expect((await sentTo(member, tom.applicationId))[0]!.body).toContain(
      'I’ve asked Ann about a lift',
    );
    expect(lettingId).toBe(tom.lettingId);
  });

  it('only the home’s own people answer, and the first answer stands', async () => {
    const { member, priya, question } = await aQuestion();
    const stranger = await onTheNewSide();
    await expect(answerQuestion(stranger, question.id, { tap: 'no' })).rejects.toThrow(
      'We couldn’t find that question.',
    );
    await expect(answerQuestion(member, question.id, { reply: '  ' })).rejects.toThrow(
      'Write your reply',
    );
    await Promise.all([
      answerQuestion(member, question.id, { tap: 'yes' }),
      answerQuestion(member, question.id, { tap: 'yes' }),
    ]);
    expect(await sentTo(member, priya.applicationId)).toHaveLength(2);
  });

  it('shows on none of the old screens, and nothing anyone wrote is in the record', async () => {
    const { member, question } = await aQuestion('Is there a secret garden?');
    const { today } = await dashboardFor(member);
    expect(JSON.stringify(today)).not.toMatch(/Priya|question/i);
    expect((await inboxPromptFactsFor(member)).repeatedQuestion).toBeNull();
    await answerQuestion(member, question.id, { reply: 'There is, behind the wall.' });
    expect(JSON.stringify(await dashboardFor(member))).not.toMatch(/secret garden|Priya/);
    const log = await withOrg(member.organisationId, (tx) => tx.select().from(events));
    expect(JSON.stringify(log)).not.toMatch(/secret|wall|Priya/);
    expect(log.map((each) => each.type)).toEqual(
      expect.arrayContaining(['question.asked', 'question.answered']),
    );
  });
});

describe('A reply by email is read as if they’d used their page', () => {
  async function anEnquirer() {
    const member = await onTheNewSide();
    const priya = await placed(member, ask('Is it available?'));
    await setAnswering(member, priya.lettingId, 'on');
    return { member, ...priya };
  }

  it('asks to view, asks a question, or only says thanks', async () => {
    const { member, applicationId } = await anEnquirer();
    await reply(member, applicationId, 'Thanks a million!\nPriya');
    expect(await sentTo(member, applicationId)).toHaveLength(1);
    await reply(member, applicationId, 'Is it still available?');
    await reply(member, applicationId, 'Yes please, we’d love to see it.');
    const view = (await sentTo(member, applicationId)).at(-1)!;
    expect(view).toMatchObject({ kind: 'viewing_asked', templateKey: 'viewing_asked@1' });
    await reply(member, applicationId, 'How much is the rent?');
    expect((await sentTo(member, applicationId)).at(-1)!.body).toContain('It’s €2,400 a month.');
    const [application] = await withOrg(member.organisationId, (tx) =>
      tx.select().from(applications),
    );
    expect(application!.confirmedAt).not.toBeNull();
    expect(application!.askedToViewAt).not.toBeNull();
    expect((await myHomes(member)).cards[0]!.title).toBe('1 person would like to see it');
  });

  it('anything else waits for a person, who can write back or leave it', async () => {
    const { member, applicationId } = await anEnquirer();
    await reply(member, applicationId, 'We’ve found somewhere else in the end.');
    const { cards } = await myHomes(member);
    expect(cards[0]).toMatchObject({
      title: 'Priya wrote to you',
      line: '“We’ve found somewhere else in the end.”',
      reply: { how: 'write_or_leave' },
    });
    const before = (await sentTo(member, applicationId)).length;
    await closeQuestion(member, cards[0]!.reply!.questionId);
    expect(await sentTo(member, applicationId)).toHaveLength(before);
    expect((await myHomes(member)).cards[0]!.needsYou).toBe(false);
  });

  it('a question on their own page is answered from what’s known, or goes to the person', async () => {
    const { member, applicationId } = await anEnquirer();
    const asked = (text: string) =>
      askOnPage({ organisationId: member.organisationId, applicationId, text });
    expect(await asked('What’s the rent?')).toMatchObject({ answer: 'It’s €2,400 a month.' });
    expect(await asked('Is there parking?')).toMatchObject({ answer: null, person: 'Ann' });
    const [open] = (await questionsOn(member)).filter((each) => each.status === 'open');
    await answerQuestion(member, open!.id, { reply: 'One space underground.' });
    expect(await asked('Is there any parking?')).toMatchObject({
      answer: 'One space underground.',
    });
  });
});

describe('An email that doesn’t arrive becomes a call to make', () => {
  it('shows their number once, and is done when they say so', async () => {
    const member = await onTheNewSide();
    const { lettingId, applicationId } = await placed(member, ask('Is it available?'));
    await setAnswering(member, lettingId, 'on');
    const [letter] = await sentTo(member, applicationId);
    await sendMessage({
      organisationId: member.organisationId,
      messageId: letter!.id,
      attempt: 1,
      maxAttempts: 1,
    });
    const [sent] = await sentTo(member, applicationId);
    await emailBounced(sent!.providerMessageId!);
    await emailBounced(sent!.providerMessageId!);
    await emailBounced('someone-elses');
    const [card] = (await myHomes(member)).cards;
    expect(card).toMatchObject({
      title: 'Our email didn’t reach Priya',
      reply: { how: 'ring', ring: '087 123 4567' },
    });
    await closeQuestion(member, card!.reply!.questionId);
    expect((await myHomes(member)).cards[0]!.needsYou).toBe(false);
  });
});

describe('The renter’s own page', () => {
  async function opened(message = 'Is there parking?') {
    const member = await onTheNewSide();
    const priya = await placed(member, ask(message));
    await setAnswering(member, priya.lettingId, 'on');
    const [letter] = await sentTo(member, priya.applicationId);
    const token = new URL(letter!.letter!.button.url).pathname.split('/')[2]!;
    return { member, token, ...priya };
  }

  it('opens by its link alone, and asking to view twice counts once', async () => {
    const { member, token } = await opened();
    expect(await homePageFor('a'.repeat(43))).toBeNull();
    expect(await homePageFor(token)).toMatchObject({ renter: 'Priya', viewing: null });
    await askToView(token);
    await askToView(token);
    expect(await homePageFor(token)).toMatchObject({
      viewing: { standing: { at: 'asked' } },
    });
    const log = await withOrg(member.organisationId, (tx) => tx.select().from(events));
    expect(log.filter((each) => each.type === 'viewing.asked_for')).toHaveLength(1);
    expect(await askFromPage(token, '   ')).toEqual({ ok: false });
  });

  it('shows what they asked once it has an answer', async () => {
    const { member, token } = await opened();
    expect((await homePageFor(token))!.answers).toEqual([]);
    expect(await askFromPage(token, 'Is there a lift?')).toEqual({
      ok: true,
      said: 'I’ll ask Ann, and email you the answer.',
    });
    for (const question of await questionsOn(member)) {
      await answerQuestion(member, question.id, { tap: 'no' });
    }
    expect((await homePageFor(token))!.answers).toEqual([
      { question: 'Is there parking?', answer: 'No, sorry, there isn’t any.' },
      { question: 'Is there a lift?', answer: 'No, sorry, there isn’t one.' },
    ]);
  });

  it('the email they sent isn’t kept once it has been read, and the rest goes when it’s due', async () => {
    const { member, applicationId, lettingId, token } = await opened();
    const email = await withOrg(member.organisationId, (tx) => tx.select().from(inboundEmails));
    expect(email.map((each) => [each.text, each.subject])).toEqual([['', '']]);
    await answerQuestion(member, (await questionsOn(member))[0]!.id, { tap: 'yes' });
    await withOrg(member.organisationId, (tx) =>
      tx
        .update(applications)
        .set({ deleteAfter: '2020-01-01' })
        .where(eq(applications.id, applicationId)),
    );
    await sweepPersonalData(new Date(), member.organisationId);
    expect(await homePageFor(token)).toBeNull();
    const left = JSON.stringify([
      await sentTo(member, applicationId),
      await questionsOn(member),
      await withOrg(member.organisationId, (tx) => tx.select().from(applications)),
    ]);
    expect(left).not.toMatch(/Priya|priya|0871234567|Is there/);
    // What the home has is the home's, in Gaff's own words, and stays.
    const facts = await withOrg(member.organisationId, (tx) =>
      tx.select().from(lettingFacts).where(eq(lettingFacts.lettingId, lettingId)),
    );
    expect(facts).toMatchObject([{ question: 'Is there parking?', retiredAt: null }]);
  });
});

describe('“Which home?” is asked once, and nothing is sent until it’s answered', () => {
  const building = {
    ...myhomeEnquiry,
    subject: 'MyHome.ie enquiry - Linden Court, Dublin 8',
    text: myhomeEnquiry.text.replace('12-ranelagh-road/4567890', 'linden-court/7000001'),
  };

  it('asks, places it, and knows the advert from then on', async () => {
    const member = await onTheNewSide();
    const { lettingId } = await placed(member, ask('Is it available?'));
    await setAnswering(member, lettingId, 'on');
    expect((await deliverEmail(member, building)).kind).toBe('needs_attention');
    const { which, unplaced } = await myHomes(member);
    expect(which).toMatchObject({
      who: 'Ciarán',
      homes: [{ id: lettingId, address: 'Apartment 9, Linden Court' }],
    });
    expect(unplaced).toBe(0);
    await sayWhichHome(member, which!.inboundEmailId, { lettingId });
    expect((await myHomes(member)).which).toBeNull();
    const next = {
      ...building,
      text: building.text
        .replaceAll('ciaran.os@example.ie', 'rita@example.ie')
        .replace('86 765 4321', '86 111 2222'),
    };
    expect(await deliverEmail(member, next)).toMatchObject({ kind: 'enquiry', lettingId });
  });

  it('can be another home altogether', async () => {
    const member = await onTheNewSide();
    const first = await placed(member, ask('Is it available?'));
    await deliverEmail(member, building);
    const { which } = await myHomes(member);
    await sayWhichHome(member, which!.inboundEmailId, 'another');
    const homes = await withOrg(member.organisationId, (tx) => tx.select().from(lettings));
    expect(homes).toHaveLength(2);
    const [email] = await withOrg(member.organisationId, (tx) =>
      tx.select().from(inboundEmails).where(eq(inboundEmails.id, which!.inboundEmailId)),
    );
    expect(email!.lettingId).not.toBe(first.lettingId);
  });
});

describe('Every new home, without being asked', () => {
  it('is offered after three, and then each starts answering by itself', async () => {
    const member = await onTheNewSide();
    for (const n of [1, 2, 3]) {
      const email = ask('Is it available?');
      const { lettingId } = await placed(member, {
        ...email,
        subject: email.subject.replace('Apartment 9', `Apartment 2${n}`),
        text: email.text
          .replaceAll('Apartment 9', `Apartment 2${n}`)
          .replaceAll('7654321', `765430${n}`),
      });
      expect((await myHomes(member)).offerEveryHome).toBe(false);
      await setAnswering(member, lettingId, 'on');
    }
    expect((await myHomes(member)).offerEveryHome).toBe(true);
    await setAnswersNewHomes(member, true);
    expect((await myHomes(member)).offerEveryHome).toBe(false);
    const next = await placed(member, ask('Is it available?'));
    expect(await sentTo(member, next.applicationId)).toHaveLength(1);
  });
});
