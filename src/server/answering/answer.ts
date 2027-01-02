import { and, eq, isNull } from 'drizzle-orm';
import { z } from 'zod';
import type { Tx } from '@/db/client';
import { withOrg } from '@/db/client';
import { aiDrafts, applications, lettingFacts, messages, operatorQuestions } from '@/db/schema';
import { asASentence } from '@/domain/answers/sentences';
import { checkDraftItem, type Fact, redact } from '@/domain/answers/guardrails';
import {
  asksToView,
  isAboutTheHome,
  isTopic,
  isYesOrNo,
  saidAs,
  sameWords,
  topics,
} from '@/domain/questions/topics';
import type { RenterAnswers } from '@/domain/criteria/answers';
import { enqueue } from '@/server/jobs/enqueue';
import { runAi } from '@/server/ai/usage';
import type { Member } from '@/server/auth/member';
import { UserFacingError } from '@/server/errors';
import { recordEvent } from '@/server/record/events';
import { assertMayActOn } from '@/server/team/permissions';
import { type AnsweringHome, answeringHomeIn } from './home';
import { applicationIn, sendAnswersIn, sendFirstLetterIn, sendViewingAskedIn } from './letters';
import {
  type AskedFrom,
  factsOfHomeIn,
  keepQuestionsIn,
  type Resolved,
  resolveKnownIn,
  whatIsAsked,
} from './questions';

type AiNote = { model: string; promptVersion: string; refused: boolean };

/** Questions nobody has answered, put to the AI over the home's facts, each answer checked. */
async function askTheAi(
  organisationId: string,
  home: AnsweringHome,
  renterName: string,
  facts: readonly Fact[],
  resolved: Resolved[],
): Promise<{ resolved: Resolved[]; ai: AiNote | null }> {
  const open = resolved.filter((each) => each.answer === null && each.waits === 'no_facts');
  if (open.length === 0) return { resolved, ai: null };
  const run = await runAi({
    task: 'answers',
    organisationId,
    call: (provider) =>
      provider.draftAnswers({
        operatorName: home.from.name,
        facts: [...facts],
        questions: open.map((each) => redact(each.question, renterName)),
      }),
  });
  const items = run.output?.items ?? [];
  const answered = new Map(
    open.flatMap((each, i) => {
      const item = items[i];
      if (!item) return [];
      const checked = checkDraftItem(asASentence({ ...item, question: each.question }, facts), [
        ...facts,
      ]);
      return checked.outcome === 'answered' ? [[each, checked] as const] : [];
    }),
  );
  return {
    resolved: resolved.map((each) => {
      const checked = answered.get(each);
      if (!checked) return each;
      const factId = checked.factIds.find((id) => z.uuid().safeParse(id).success) ?? null;
      return { ...each, answer: checked.answer, factId, by: 'ai' as const };
    }),
    ai: {
      model:
        run.outcome === 'ok' || run.outcome === 'refused' || run.outcome === 'invalid'
          ? run.model
          : 'unavailable',
      promptVersion: run.promptVersion,
      refused: run.outcome === 'refused',
    },
  };
}

/**
 * Answers a renter's message kept a moment ago: from what Gaff knows, then from the home's facts
 * by the AI, and the rest waits for a person. No transaction is open while the AI is asked.
 * Null where the home isn't on the new letting side, or the message was answered before.
 */
async function answerMessage(
  organisationId: string,
  messageId: string,
  /** By email, or there and then to somebody on their own page. */
  says: 'by_email' | 'on_page',
) {
  const asked = await withOrg(organisationId, async (tx) => {
    const [message] = await tx.select().from(messages).where(eq(messages.id, messageId));
    if (!message?.applicationId) return null;
    const home = await answeringHomeIn(tx, message.lettingId);
    const application = await applicationIn(tx, message.applicationId);
    if (!home || !application) return null;
    const [done] = await tx
      .select({ id: operatorQuestions.id })
      .from(operatorQuestions)
      .where(eq(operatorQuestions.sourceMessageId, messageId))
      .limit(1);
    if (done) return null;
    const from: AskedFrom = message.channel === 'page' ? 'page' : 'reply';
    const questions = whatIsAsked(message.body, from, application.fullName);
    return {
      from,
      message,
      home,
      application,
      // Switched off, Gaff says nothing by itself: what they ask goes to the person letting.
      resolved:
        home.answering === 'on'
          ? await resolveKnownIn(tx, home, questions)
          : questions.map((each) => ({
              ...each,
              answer: null,
              factId: null,
              by: 'person' as const,
            })),
      facts: await factsOfHomeIn(tx, home),
    };
  });
  if (!asked) return null;
  const { home, application, message, from } = asked;
  const { resolved, ai } =
    home.answering === 'on'
      ? await askTheAi(organisationId, home, application.fullName, asked.facts, asked.resolved)
      : { resolved: asked.resolved, ai: null };
  return withOrg(organisationId, async (tx) => {
    const kept = await keepQuestionsIn(tx, {
      home,
      applicationId: application.id,
      messageId,
      from,
      questions: resolved,
    });
    if (ai) {
      const [logged] = await tx
        .insert(aiDrafts)
        .values({
          organisationId,
          sourceMessageId: messageId,
          ...ai,
          factIds: resolved.flatMap((each) =>
            each.by === 'ai' && each.factId ? [each.factId] : [],
          ),
          answered: resolved.filter((each) => each.by === 'ai').length,
          toOperator: resolved.filter((each) => each.answer === null).length,
        })
        .onConflictDoNothing()
        .returning({ id: aiDrafts.id });
      if (!logged) return null;
    }
    const byAi = resolved.some((each) => each.by === 'ai');
    if (says === 'by_email') {
      if (resolved.length > 0) {
        if (home.answering === 'on' && home.mayWrite) {
          await sendAnswersIn(tx, {
            home,
            application,
            answers: kept.answers,
            passedOn: kept.passedOn,
            author: byAi ? 'ai' : 'template',
            inReplyToId: messageId,
          });
        }
      } else if (asksToView(message.body) && application.askedToViewAt === null) {
        await askToViewIn(tx, application);
        if (home.answering === 'on' && home.mayWrite) {
          await sendViewingAskedIn(tx, home, application, messageId);
        }
      }
    }
    return { ...kept, byAi, home };
  });
}

/** The background job, for a reply by email or a question sent with an enquiry on Gaff. */
export async function answerReply(input: {
  organisationId: string;
  messageId: string;
}): Promise<void> {
  await answerMessage(input.organisationId, input.messageId, 'by_email');
}

/** They asked to view: their place in the order is when they did. Asked again, it stands. */
export async function askToViewIn(
  tx: Tx,
  application: Pick<typeof applications.$inferSelect, 'id' | 'organisationId' | 'lettingId'>,
  at: Date = new Date(),
): Promise<void> {
  const [first] = await tx
    .update(applications)
    .set({ askedToViewAt: at })
    .where(and(eq(applications.id, application.id), isNull(applications.askedToViewAt)))
    .returning({ id: applications.id });
  if (!first) return;
  await recordEvent(tx, {
    organisationId: application.organisationId,
    lettingId: application.lettingId,
    actor: { type: 'renter', applicationId: application.id },
    type: 'viewing.asked_for',
    subject: { type: 'application', id: application.id },
    data: { applicationId: application.id },
  });
}

/** Something typed on Gaff, kept as they wrote it. Its ID. */
async function keepTypedIn(
  tx: Tx,
  application: Pick<typeof applications.$inferSelect, 'id' | 'organisationId' | 'lettingId'>,
  text: string,
): Promise<string> {
  const [message] = await tx
    .insert(messages)
    .values({
      organisationId: application.organisationId,
      lettingId: application.lettingId,
      applicationId: application.id,
      direction: 'inbound',
      channel: 'page',
      kind: 'question',
      author: 'renter',
      body: text,
      status: 'received',
    })
    .returning({ id: messages.id });
  return message!.id;
}

/**
 * Somebody asked to view from the home's own page on Gaff: their answers, their place in the
 * order, and one email back, with their question answered in it where Gaff knows. Anything else
 * they asked is answered by a job, since the AI may be needed. What they asked, by its ID.
 */
export async function askedOnGaffIn(
  tx: Tx,
  input: {
    applicationId: string;
    answers: RenterAnswers;
    question: string | null;
    at: Date;
    /** They've had their first email, and opened it. */
    hasFirstLetter: boolean;
  },
): Promise<string | null> {
  const before = await applicationIn(tx, input.applicationId);
  const home = before ? await answeringHomeIn(tx, before.lettingId) : null;
  if (!before || !home) return null;
  await tx
    .update(applications)
    .set({
      confirmedAt: before.confirmedAt ?? new Date(),
      ...(Object.keys(input.answers).length > 0
        ? { answers: { ...before.answers, ...input.answers }, answersAt: new Date() }
        : {}),
    })
    .where(eq(applications.id, before.id));
  await askToViewIn(tx, before, input.at);
  const messageId = input.question ? await keepTypedIn(tx, before, input.question) : null;
  // Switched off, whoever lets the home answers it themselves.
  if (home.answering !== 'on') return messageId;
  const questions =
    messageId && !input.hasFirstLetter
      ? await resolveKnownIn(tx, home, whatIsAsked(input.question!, 'page'))
      : [];
  const known = questions.length > 0 && questions.every((each) => each.answer !== null);
  if (!input.hasFirstLetter) {
    const answers = questions.map(({ question, answer }) => ({ question, answer: answer ?? '' }));
    const sent = await sendFirstLetterIn(tx, home, before.id, known ? answers : []);
    if (sent && known) {
      await keepQuestionsIn(tx, {
        home,
        applicationId: before.id,
        messageId: messageId!,
        from: 'page',
        questions,
      });
      return messageId;
    }
  }
  if (!messageId) return null;
  await enqueue(
    tx,
    'draft_answers',
    { organisationId: before.organisationId, messageId },
    { jobKey: `draft:${messageId}` },
  );
  return messageId;
}

/** Something typed on a renter's own page: answered there and then where Gaff can. */
export async function askOnPage(input: {
  organisationId: string;
  applicationId: string;
  text: string;
}): Promise<{
  answer: string | null;
  /** They wrote something a person reads whole, rather than asked a question. */
  isMessage: boolean;
  person: string;
} | null> {
  const messageId = await withOrg(input.organisationId, async (tx) => {
    const application = await applicationIn(tx, input.applicationId);
    if (!application) return null;
    return keepTypedIn(tx, application, input.text);
  });
  if (!messageId) return null;
  const kept = await answerMessage(input.organisationId, messageId, 'on_page');
  if (!kept) return null;
  return {
    answer: kept.answers.length > 0 ? kept.answers.map((each) => each.answer).join('\n') : null,
    isMessage: kept.passedOn.some((each) => each.kind === 'message'),
    person: kept.home.from.person,
  };
}

const replySchema = z
  .string()
  .trim()
  .min(1, { error: 'Write your reply' })
  .max(1000, { error: 'Keep it under 1,000 characters' });

async function openQuestionIn(tx: Tx, member: Member, questionId: string) {
  if (!z.uuid().safeParse(questionId).success) {
    throw new UserFacingError('We couldn’t find that question.');
  }
  const [question] = await tx
    .select()
    .from(operatorQuestions)
    .where(eq(operatorQuestions.id, questionId))
    .for('update');
  if (!question) throw new UserFacingError('We couldn’t find that question.');
  await assertMayActOn(tx, member, question.lettingId, 'any');
  return question;
}

/**
 * The person letting answers a question, with a tap or in their own words. Everyone who asked
 * the same hears at once, and from now on anyone who asks is told by Gaff. What someone asked
 * about themselves, or because of a disability, is answered to them alone.
 */
export async function answerQuestion(
  member: Member,
  questionId: string,
  said: { tap: 'yes' | 'no' } | { reply: string },
): Promise<void> {
  await withOrg(member.organisationId, async (tx) => {
    const question = await openQuestionIn(tx, member, questionId);
    // Two colleagues, or two presses: the first stands.
    if (question.status !== 'open') return;
    const home = await answeringHomeIn(tx, question.lettingId);
    if (!home) throw new UserFacingError('We couldn’t find that question.');
    if ('tap' in said && !isYesOrNo(question.question)) {
      throw new UserFacingError('Write your reply', 'reply');
    }
    const parsed = 'tap' in said ? null : replySchema.safeParse(said.reply);
    if (parsed && !parsed.success) {
      throw new UserFacingError(parsed.error.issues[0]!.message, 'reply');
    }
    const answer = 'tap' in said ? saidAs(said.tap, question.question) : parsed!.data!;
    const shared = question.reason === 'no_facts' && isAboutTheHome(question.question);

    const open = shared
      ? await tx
          .select()
          .from(operatorQuestions)
          .where(
            and(
              eq(operatorQuestions.lettingId, question.lettingId),
              eq(operatorQuestions.status, 'open'),
              eq(operatorQuestions.reason, 'no_facts'),
            ),
          )
      : [question];
    const same = open.filter(
      (each) =>
        each.id === question.id ||
        (question.topic
          ? each.topic === question.topic
          : sameWords(each.question) === sameWords(question.question)),
    );

    let factId: string | null = null;
    const [source] = await tx
      .select({ kind: messages.kind })
      .from(messages)
      .where(eq(messages.id, question.sourceMessageId));
    // The AI answers from these, so an enquiry's own words never become one: only its topic does.
    if (shared && (question.topic || source?.kind !== 'enquiry')) {
      const [fact] = await tx
        .insert(lettingFacts)
        .values({
          organisationId: member.organisationId,
          lettingId: question.lettingId,
          question: isTopic(question.topic) ? topics[question.topic].ask : question.question,
          answer,
          topic: question.topic,
          source: 'operator_answer',
          createdBy: member.userId,
        })
        .returning({ id: lettingFacts.id });
      factId = fact!.id;
    }
    const now = new Date();
    for (const each of same) {
      await tx
        .update(operatorQuestions)
        .set({
          status: 'answered',
          answer,
          shared,
          answerFactId: factId,
          answeredBy: member.userId,
          answeredAt: now,
        })
        .where(eq(operatorQuestions.id, each.id));
      await recordEvent(tx, {
        organisationId: member.organisationId,
        lettingId: question.lettingId,
        actor: { type: 'person', userId: member.userId },
        type: 'question.answered',
        data: { questionId: each.id, remembered: shared },
      });
      const application = await applicationIn(tx, each.applicationId);
      if (!application) continue;
      await sendAnswersIn(tx, {
        home,
        application,
        // A question is shown back whole; a message someone wrote is answered, not quoted.
        answers: [
          {
            question: each.reason === 'no_facts' ? each.question : 'Your message',
            answer,
          },
        ],
        passedOn: [],
        author: 'person',
        authorUserId: member.userId,
        inReplyToId: each.sourceMessageId,
      });
    }
  });
}

/** Nothing to send: a message that needs no reply, or someone they've rung. */
export async function closeQuestion(member: Member, questionId: string): Promise<void> {
  await withOrg(member.organisationId, async (tx) => {
    const question = await openQuestionIn(tx, member, questionId);
    if (question.status !== 'open') return;
    await tx
      .update(operatorQuestions)
      .set({ status: 'closed', answeredBy: member.userId, answeredAt: new Date() })
      .where(eq(operatorQuestions.id, questionId));
    await recordEvent(tx, {
      organisationId: member.organisationId,
      lettingId: question.lettingId,
      actor: { type: 'person', userId: member.userId },
      type: 'question.closed',
      data: { questionId },
    });
  });
}
