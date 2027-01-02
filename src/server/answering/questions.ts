import { and, asc, eq, isNotNull, isNull } from 'drizzle-orm';
import type { Tx } from '@/db/client';
import { addedHomes } from '@/db/added-homes';
import { lettingFacts, operatorQuestions } from '@/db/schema';
import type { PassedOn } from '@/copy/templates/letters';
import {
  asksForAPerson,
  type Fact,
  fixedAnswerFor,
  questionsIn,
} from '@/domain/answers/guardrails';
import {
  answerFromHome,
  askedInFirstMessage,
  asksForAnAdjustment,
  asksToView,
  sameWords,
  saysNothingMore,
  topicOf,
} from '@/domain/questions/topics';
import { readMoreFacts } from '@/domain/lettings/more-facts';
import { answerFromListing } from '@/domain/questions/listed';
import { formatRent } from '@/lib/format';
import { factsFor } from '@/server/answers/facts';
import { recordEvent } from '@/server/record/events';
import type { AnsweringHome } from './home';

/** Where a question came from. An enquiry's own words never go to the AI, whatever inbox. */
export type AskedFrom = 'enquiry' | 'reply' | 'page';

/** Why a question waits for a person. */
export type Waits =
  | 'no_facts'
  /** They asked for a person, or need something changed because of a disability or illness. */
  | 'asked_for_person'
  | 'adjustment'
  /** A reply by email that asks nothing, and isn't only a thank you. */
  | 'message'
  /** Our email didn't reach them: someone rings instead. */
  | 'undelivered';

export interface ToAnswer {
  question: string;
  waits: Waits;
}

const MAX_KEPT = 1000;

/** What a renter's words ask, read by plain code. */
export function whatIsAsked(text: string, from: AskedFrom, name = ''): ToAnswer[] {
  const whole = text.trim().slice(0, MAX_KEPT);
  if (!whole) return [];
  // Kept whole, so a person reads exactly what was said.
  if (asksForAnAdjustment(whole)) return [{ question: whole, waits: 'adjustment' }];
  if (asksForAPerson(whole)) return [{ question: whole, waits: 'asked_for_person' }];
  const asked = from === 'enquiry' ? askedInFirstMessage(whole) : questionsIn(whole);
  const questions = asked.map((question) => ({ question, waits: 'no_facts' as const }));
  if (from === 'page') {
    return questions.length > 1 ? questions : [{ question: whole, waits: 'no_facts' }];
  }
  if (from === 'reply' && questions.length === 0) {
    return saysNothingMore(whole, name) || asksToView(whole)
      ? []
      : [{ question: whole, waits: 'message' }];
  }
  return questions;
}

const keyOf = (question: string) => topicOf(question) ?? sameWords(question);

/** What Gaff knows already: its own fixed words, the home's record, or an earlier answer. */
export async function knownAnswerIn(
  tx: Tx,
  home: AnsweringHome,
  asked: ToAnswer,
): Promise<{ answer: string; factId: string | null } | null> {
  if (asked.waits !== 'no_facts') return null;
  const said =
    fixedAnswerFor(asked.question) ?? answerFromHome(asked.question, home.home, home.offered);
  if (said) return { answer: said, factId: null };
  const topic = topicOf(asked.question);
  if (topic) {
    const [fact] = await tx
      .select({ id: lettingFacts.id, answer: lettingFacts.answer })
      .from(lettingFacts)
      .where(
        and(
          eq(lettingFacts.lettingId, home.id),
          eq(lettingFacts.topic, topic),
          isNull(lettingFacts.retiredAt),
        ),
      )
      .limit(1);
    if (fact) return { answer: fact.answer, factId: fact.id };
    const listing = home.isListed ? await listingIn(tx, home.id) : null;
    const listed =
      listing &&
      answerFromListing(topic, {
        parking: listing.parking,
        more: readMoreFacts(listing.moreFacts),
      });
    return listed ? { answer: listed, factId: null } : null;
  }
  const shared = await tx
    .select({ question: operatorQuestions.question, answer: operatorQuestions.answer })
    .from(operatorQuestions)
    .where(
      and(
        eq(operatorQuestions.lettingId, home.id),
        eq(operatorQuestions.shared, true),
        isNotNull(operatorQuestions.answer),
      ),
    );
  const same = shared.find((each) => sameWords(each.question) === sameWords(asked.question));
  return same ? { answer: same.answer!, factId: null } : null;
}

async function listingIn(tx: Tx, lettingId: string) {
  const [listing] = await tx.select().from(addedHomes).where(eq(addedHomes.id, lettingId));
  return listing ?? null;
}

/** Everything the AI may answer from: the home's own record and what has been answered. */
export async function factsOfHomeIn(tx: Tx, home: AnsweringHome): Promise<Fact[]> {
  const listing = home.isListed ? await listingIn(tx, home.id) : null;
  // When viewings are is for the people invited to them.
  if (listing) return (await factsFor(tx, listing)).filter((fact) => fact.id !== 'core:viewings');
  const { address, monthlyRentCents, berRating } = home.home;
  const added = await tx
    .select({ id: lettingFacts.id, question: lettingFacts.question, answer: lettingFacts.answer })
    .from(lettingFacts)
    .where(and(eq(lettingFacts.lettingId, home.id), isNull(lettingFacts.retiredAt)))
    .orderBy(asc(lettingFacts.createdAt));
  return [
    { id: 'core:address', text: `Address: ${address}` },
    ...(monthlyRentCents === null
      ? []
      : [{ id: 'core:rent', text: `Rent: ${formatRent(monthlyRentCents)}` }]),
    ...(berRating ? [{ id: 'core:ber-rating', text: `BER rating: ${berRating}` }] : []),
    ...added.map((fact) => ({
      id: fact.id,
      text: fact.question ? `Asked: ${fact.question} Answer: ${fact.answer}` : fact.answer,
    })),
  ];
}

/** A question, with its answer where there is one. */
export interface Resolved extends ToAnswer {
  answer: string | null;
  factId: string | null;
  by: 'known' | 'ai' | 'person';
}

/**
 * Keeps what one renter asked, each question once. One they have asked before gives the answer
 * they were given, or is still on its way.
 */
export async function keepQuestionsIn(
  tx: Tx,
  input: {
    home: AnsweringHome;
    applicationId: string;
    messageId: string;
    from: AskedFrom;
    questions: readonly Resolved[];
  },
): Promise<{
  answers: Array<{ question: string; answer: string }>;
  passedOn: PassedOn[];
  /** Whether any of it is something they hadn't asked before. */
  anyNew: boolean;
}> {
  const { home, applicationId } = input;
  const before = await tx
    .select({
      question: operatorQuestions.question,
      status: operatorQuestions.status,
      answer: operatorQuestions.answer,
    })
    .from(operatorQuestions)
    .where(eq(operatorQuestions.applicationId, applicationId));
  const answers: Array<{ question: string; answer: string }> = [];
  const passedOn: PassedOn[] = [];
  let anyNew = false;
  for (const asked of input.questions) {
    const earlier = before.find((each) => keyOf(each.question) === keyOf(asked.question));
    const answer = asked.answer ?? earlier?.answer ?? null;
    const topic = topicOf(asked.question);
    const said = saidOf(asked, answer);
    answers.push(...said.answers);
    passedOn.push(...said.passedOn);
    if (earlier && (earlier.status === 'open' || earlier.answer === answer)) continue;
    anyNew = true;
    const [row] = await tx
      .insert(operatorQuestions)
      .values({
        organisationId: home.organisationId,
        lettingId: home.id,
        applicationId,
        sourceMessageId: input.messageId,
        question: asked.question,
        reason: asked.waits,
        topic,
        ...(answer
          ? {
              status: 'answered' as const,
              answer,
              answerFactId: asked.factId,
              answeredAt: new Date(),
            }
          : {}),
      })
      .returning({ id: operatorQuestions.id });
    await recordEvent(tx, {
      organisationId: home.organisationId,
      lettingId: home.id,
      actor: { type: 'renter', applicationId },
      type: 'question.asked',
      subject: { type: 'application', id: applicationId },
      data: {
        applicationId,
        questionId: row!.id,
        from: input.from,
        answer: answer ? asked.by : 'person',
      },
    });
  }
  return { answers, passedOn, anyNew };
}

/** What a letter says of each question: its answer, or that it has been passed on. */
export function saidOf(asked: ToAnswer, answer: string | null) {
  return {
    answers: answer ? [{ question: asked.question, answer }] : [],
    passedOn: answer
      ? []
      : [
          asked.waits === 'no_facts'
            ? { kind: 'question' as const, topic: topicOf(asked.question) }
            : { kind: 'message' as const },
        ],
  };
}

/** Each question with what Gaff already knows. No AI. */
export async function resolveKnownIn(
  tx: Tx,
  home: AnsweringHome,
  questions: readonly ToAnswer[],
): Promise<Resolved[]> {
  const resolved: Resolved[] = [];
  for (const asked of questions) {
    const known = await knownAnswerIn(tx, home, asked);
    resolved.push({
      ...asked,
      answer: known?.answer ?? null,
      factId: known?.factId ?? null,
      by: known ? 'known' : 'person',
    });
  }
  return resolved;
}
