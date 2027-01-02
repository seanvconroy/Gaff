import { and, asc, count, desc, eq, inArray, isNotNull, isNull, sql } from 'drizzle-orm';
import { isUnplaced } from '@/server/enquiries/unplaced';
import { z } from 'zod';
import { isInOldLists } from '@/db/added-homes';
import { type Tx, withOrg } from '@/db/client';
import {
  applications,
  developments,
  inboundEmails,
  lettings,
  leases,
  messages,
  operatorQuestions,
  organisations,
} from '@/db/schema';
import { firstNameOf } from '@/domain/accounts/first-run';
import { householdName } from '@/domain/applying/applying';
import { matchHome } from '@/domain/enquiries/match';
import { parseEnquiry } from '@/domain/enquiries/parse';
import { viewingStanding } from '@/domain/viewings/places';
import { sessionsOf, type Viewings, viewingsIn } from '@/server/home-viewings/state';
import {
  cardFor,
  type HomeCard,
  type ListingFacts,
  type ViewingFacts,
  type WaitingQuestion,
} from '@/domain/home-cards/card';
import { runsOnCards } from '@/domain/lettings/home';
import type { Letter } from '@/domain/messages/letter';
import { previewFirstLetterIn, sendWaitingLettersIn } from '@/server/answering/letters';
import { applyingFactsIn } from '@/server/applying/landlord';
import { leaseOnCardIn, toSendBackIn } from '@/server/leases/view';
import { freshnessShownIn } from '@/server/lettings/freshness';
import { coverPhotoHrefsIn } from '@/server/lettings/queries';
import type { Member } from '@/server/auth/member';
import { processInboundEmailIn } from '@/server/enquiries/process';
import { formatEuro } from '@/lib/format';
import { UserFacingError } from '@/server/errors';
import { recordEvent } from '@/server/record/events';
import { movePlacesIn } from '@/server/home-viewings/places';
import { assertMayActOn, requirePermission } from '@/server/team/permissions';

export interface HomeCardOnScreen extends HomeCard {
  id: string;
  address: string;
  /** Whether they may press its button: they lead it, help with it, or are an admin. */
  mayAct: boolean;
  photo: string | null;
  /** It's on Gaff too, so it's changed on its own page there. */
  isListed: boolean;
  /** The rest of its development, which has one card between them. */
  development: { id: string; homes: number; othersNeedYou: number } | null;
  /** "See what Priya gets": the first email, before anyone has said yes to it. */
  preview: { who: string; letter: Letter } | null;
}

/** An enquiry that might be about a home they have already. Asked once. */
export interface WhichHome {
  inboundEmailId: string;
  who: string;
  /** The address as the enquiry gives it. */
  address: string;
  homes: Array<{ id: string; address: string }>;
}

export interface MyHomes {
  /** Every home in one development, where that was asked for. */
  development: string | null;
  cards: HomeCardOnScreen[];
  which: WhichHome | null;
  /** Three homes in, Gaff offers to answer for every new one. */
  offerEveryHome: boolean;
  /** Emails nobody could place, which wait in Inbox. */
  unplaced: number;
  /** Homes added to Gaff with no card here: not live yet, over, or on the old screens. */
  addedHomes: number;
  /** Homes that are let and finished with, each with its lease. */
  hasLet: boolean;
}

const OFFER_AFTER = 3;

/** What a card says about a home's viewings. */
function viewingFacts({ people, times, booked }: Viewings, now: Date): ViewingFacts {
  const who = (applicationId: string) =>
    firstNameOf(people.find((person) => person.id === applicationId)?.name ?? '');
  const sessions = sessionsOf(times);
  const standing = people.map((person) => viewingStanding(person, people, times, null, now).at);
  const count = (...at: Array<(typeof standing)[number]>) =>
    standing.filter((each) => at.includes(each)).length;
  const over = sessions
    .filter((session) => session.endsAt <= now)
    .map((session) => ({
      ...session,
      unmarked: booked.filter((place) => place.sessionId === session.id && !place.marked),
    }))
    .find((session) => session.unmarked.length > 0);
  return {
    toDecide: count('asked'),
    picking: count('pick'),
    withoutTime: count('waiting', 'full', 'cant'),
    coming: sessions
      .filter((session) => session.endsAt > now)
      .map(({ startsAt, endsAt, times: each }) => ({
        startsAt,
        endsAt,
        times: each.map((time) => ({
          startsAt: time.startsAt,
          capacity: time.capacity,
          who: booked
            .filter((place) => place.slotId === time.id)
            .map((place) => who(place.applicationId)),
        })),
      })),
    toMark: over
      ? {
          id: over.id,
          startsAt: over.startsAt,
          people: over.unmarked.map(({ applicationId }) => ({
            id: applicationId,
            who: who(applicationId),
          })),
        }
      : null,
    came: count('came'),
  };
}

/** What to send back to whom. No amount where nobody has said how much had arrived. */
const backFor = (owed: Awaited<ReturnType<typeof toSendBackIn>>) =>
  owed && {
    who: householdName(owed.who),
    amount: owed.cents > 0 ? formatEuro(owed.cents) : null,
  };

/** One card for a development's homes: the first of them, since what needs someone is first. */
function oneForEachDevelopment(
  cards: HomeCardOnScreen[],
  developmentOf: ReadonlyMap<string, string>,
): HomeCardOnScreen[] {
  const together = new Map<string, HomeCardOnScreen[]>();
  for (const card of cards) {
    const id = developmentOf.get(card.id) ?? card.id;
    together.set(id, [...(together.get(id) ?? []), card]);
  }
  return [...together].map(([id, [first, ...others]]) => ({
    ...first!,
    development:
      others.length > 0
        ? {
            id,
            homes: others.length + 1,
            othersNeedYou: others.filter((card) => card.needsYou).length,
          }
        : null,
  }));
}

/** The new letting side's one screen: a card for each home, what needs someone first. */
export async function myHomes(
  member: Member,
  now = new Date(),
  /** Every home in this development, rather than one card for them all. */
  developmentId: string | null = null,
): Promise<MyHomes> {
  return withOrg(member.organisationId, async (tx) => {
    const open = await tx
      .select({
        id: lettings.id,
        origin: lettings.origin,
        address: lettings.addressLine1,
        answering: lettings.answering,
        leadUserId: lettings.leadUserId,
        developmentId: lettings.developmentId,
        hiddenAt: lettings.hiddenAt,
        hiddenStage: lettings.hiddenStage,
      })
      .from(lettings)
      .where(inArray(lettings.status, ['draft', 'live']))
      .orderBy(desc(lettings.createdAt));
    const onCards = open.filter(runsOnCards);
    const homes = developmentId
      ? onCards.filter((home) => home.developmentId === developmentId)
      : onCards;
    const [development] =
      developmentId && homes.length > 0
        ? await tx
            .select({ name: developments.name })
            .from(developments)
            .where(eq(developments.id, developmentId))
        : [];
    const fresh = await freshnessShownIn(
      tx,
      now,
      homes.filter((home) => home.origin === 'added').map((home) => home.id),
    );
    const ids = homes.map((home) => home.id);
    const some = ids.length > 0;
    const people = some
      ? await tx
          .select({
            lettingId: applications.lettingId,
            name: applications.fullName,
          })
          .from(applications)
          .where(
            and(inArray(applications.lettingId, ids), isNull(applications.personalDataDeletedAt)),
          )
          .orderBy(desc(applications.firstEnquiredAt))
      : [];
    const questions = some
      ? await tx
          .select({
            id: operatorQuestions.id,
            lettingId: operatorQuestions.lettingId,
            question: operatorQuestions.question,
            waits: operatorQuestions.reason,
            name: applications.fullName,
            phone: applications.phone,
          })
          .from(operatorQuestions)
          .innerJoin(applications, eq(applications.id, operatorQuestions.applicationId))
          .where(
            and(
              inArray(operatorQuestions.lettingId, ids),
              eq(operatorQuestions.status, 'open'),
              isNull(applications.personalDataDeletedAt),
            ),
          )
          .orderBy(asc(operatorQuestions.createdAt))
      : [];
    const answered = some
      ? await tx
          .selectDistinctOn([messages.lettingId], {
            lettingId: messages.lettingId,
            name: applications.fullName,
            seconds: sql<number>`extract(epoch from ${messages.sentAt} - ${applications.firstEnquiredAt})::float`,
          })
          .from(messages)
          .innerJoin(applications, eq(applications.id, messages.applicationId))
          .where(
            and(
              inArray(messages.lettingId, ids),
              eq(messages.kind, 'first_letter'),
              isNotNull(messages.sentAt),
              isNull(applications.personalDataDeletedAt),
            ),
          )
          .orderBy(messages.lettingId, desc(messages.sentAt))
      : [];
    const covers = await coverPhotoHrefsIn(tx, ids);
    const [organisation] = await tx
      .select()
      .from(organisations)
      .where(eq(organisations.id, member.organisationId));
    const [unplaced] = await tx
      .select({ n: count() })
      .from(inboundEmails)
      .where(and(eq(inboundEmails.status, 'needs_attention'), isUnplaced));
    const [finished] = await tx
      .select({ id: lettings.id })
      .from(lettings)
      .innerJoin(leases, eq(leases.lettingId, lettings.id))
      .where(and(eq(lettings.status, 'let'), isNotNull(leases.keysAt)))
      .limit(1);
    const [others] = await tx.select({ n: count() }).from(lettings).where(isInOldLists);
    const cards: HomeCardOnScreen[] = [];
    for (const home of homes) {
      const asked = people.filter((person) => person.lettingId === home.id);
      const isListed = home.origin === 'added';
      const said = fresh.get(home.id);
      const listing: ListingFacts | null = isListed
        ? {
            takenOff: !home.hiddenAt
              ? null
              : home.hiddenStage === 'decided'
                ? 'decided'
                : 'checking',
            stillAvailable: said
              ? { comesOffOn: said.kind === 'asked' ? said.stepsBackAt : null }
              : null,
          }
        : null;
      // Nobody has asked, so there's nothing further on to look for: a development has many such.
      const begun = asked.length > 0;
      const question = questions.find((each) => each.lettingId === home.id);
      const last = answered.find((each) => each.lettingId === home.id);
      const answering = home.answering ?? 'waiting';
      const first = answering === 'waiting' ? await previewFirstLetterIn(tx, home.id) : null;
      cards.push({
        id: home.id,
        address: home.address,
        mayAct: member.role === 'admin' || home.leadUserId === member.userId,
        photo: covers.get(home.id) ?? null,
        isListed,
        development: null,
        preview:
          first && asked[0] ? { who: firstNameOf(asked[0].name), letter: first.letter } : null,
        ...cardFor(
          {
            answering,
            confirming: organisation?.kind === 'agency' && organisation.confirmedAt === null,
            asked: asked.map((person) => firstNameOf(person.name)),
            question: question
              ? {
                  id: question.id,
                  who: firstNameOf(question.name),
                  phone: question.phone,
                  question: question.question,
                  waits: question.waits as WaitingQuestion['waits'],
                }
              : null,
            answered: last ? { who: firstNameOf(last.name), seconds: last.seconds } : null,
            listing,
            viewings:
              begun && answering === 'on' ? viewingFacts(await viewingsIn(tx, home.id), now) : null,
            applying:
              begun && answering === 'on'
                ? await applyingFactsIn(tx, home.id, organisation?.kind === 'private_landlord')
                : null,
            // A lease goes on whether or not Gaff answers new enquiries.
            lease: begun ? await leaseOnCardIn(tx, member.userId, home.id, now) : null,
            toSendBack: begun ? backFor(await toSendBackIn(tx, home.id)) : null,
          },
          now,
        ),
      });
    }
    const which = await nextWhichHome(tx);
    // What needs someone first; the sort keeps the newest first within each.
    cards.sort((a, b) => Number(b.needsYou) - Number(a.needsYou));
    return {
      development: development?.name ?? null,
      cards: developmentId
        ? cards
        : oneForEachDevelopment(
            cards,
            new Map(
              homes.flatMap((home) => (home.developmentId ? [[home.id, home.developmentId]] : [])),
            ),
          ),
      which,
      offerEveryHome:
        member.role === 'admin' &&
        organisation?.answersNewHomesSince === null &&
        organisation.newHomesOfferClosedAt === null &&
        which === null &&
        !cards.some((card) => card.needsYou) &&
        homes.filter((home) => home.origin === 'enquiry' && home.answering === 'on').length >=
          OFFER_AFTER,
      unplaced: unplaced?.n ?? 0,
      addedHomes: others?.n ?? 0,
      hasLet: finished !== undefined,
    };
  });
}

/** The enquiry that has waited longest to be told which home it's about. */
async function nextWhichHome(tx: Tx): Promise<WhichHome | null> {
  const emails = await tx
    .select()
    .from(inboundEmails)
    .where(
      and(eq(inboundEmails.status, 'needs_attention'), eq(inboundEmails.problem, 'which_home')),
    )
    .orderBy(asc(inboundEmails.receivedAt))
    .limit(5);
  if (emails.length === 0) return null;
  const homes = await tx
    .select()
    .from(lettings)
    .where(inArray(lettings.status, ['draft', 'live']));
  for (const email of emails) {
    const parsed = parseEnquiry({
      from: email.fromAddress,
      replyTo: email.replyTo,
      subject: email.subject,
      text: email.text,
    });
    if (!parsed.ok) continue;
    const match = matchHome(parsed.enquiry, email.subject, homes);
    const ids = match.kind === 'which' ? match.ids : match.kind === 'one' ? [match.id] : [];
    return {
      inboundEmailId: email.id,
      who: firstNameOf(parsed.enquiry.name),
      address: parsed.enquiry.addressHint ?? email.subject,
      homes: ids.map((id) => ({
        id,
        address: homes.find((home) => home.id === id)!.addressLine1,
      })),
    };
  }
  return null;
}

const notFound = () => new UserFacingError('We couldn’t find that home.');

/**
 * "Gaff answers", switched on or off for one home by someone who may act on it. Said yes to for
 * the first time, everyone who has asked so far is answered. Switched on again after answering
 * them themselves, only people who ask from then on are: nobody is written to twice.
 */
export async function setAnswering(
  member: Member,
  lettingId: string,
  answering: 'on' | 'off',
): Promise<void> {
  if (!z.uuid().safeParse(lettingId).success) throw notFound();
  await withOrg(member.organisationId, async (tx) => {
    const [home] = await tx
      .select({ origin: lettings.origin, answering: lettings.answering })
      .from(lettings)
      .where(eq(lettings.id, lettingId))
      .for('update');
    if (!home || !runsOnCards(home)) throw notFound();
    await assertMayActOn(tx, member, lettingId, 'any');
    // Pressed twice, or by two people at once: once is enough.
    if (home.answering === answering) return;
    await tx
      .update(lettings)
      .set({ answering, answeringChangedAt: new Date() })
      .where(eq(lettings.id, lettingId));
    await recordEvent(tx, {
      organisationId: member.organisationId,
      lettingId,
      actor: { type: 'person', userId: member.userId },
      type: 'letting.answering_changed',
      subject: { type: 'letting', id: lettingId },
      data: { answering },
    });
    if (answering === 'on' && home.answering === 'waiting') {
      await sendWaitingLettersIn(tx, lettingId);
    }
    // Viewings wait while it's off, and carry on from where they were.
    if (answering === 'on') await movePlacesIn(tx, lettingId, new Date());
  });
}

/** Which home an enquiry is about, said by a person, or that it's another one altogether. */
export async function sayWhichHome(
  member: Member,
  inboundEmailId: string,
  which: { lettingId: string } | 'another',
): Promise<void> {
  if (!z.uuid().safeParse(inboundEmailId).success) throw notFound();
  await withOrg(member.organisationId, async (tx) => {
    const [email] = await tx
      .select({ id: inboundEmails.id, problem: inboundEmails.problem })
      .from(inboundEmails)
      .where(eq(inboundEmails.id, inboundEmailId))
      .for('update');
    if (email?.problem !== 'which_home') return;
    if (which !== 'another') {
      if (!z.uuid().safeParse(which.lettingId).success) throw notFound();
      await assertMayActOn(tx, member, which.lettingId, 'any');
    }
    const { organisationId } = member;
    await processInboundEmailIn(tx, {
      organisationId,
      inboundEmailId,
      ...(which === 'another' ? { isAnotherHome: true } : { forcedLettingId: which.lettingId }),
    });
    // Anyone else who asked about it from the same advert can be placed now too.
    const rest = await tx
      .select({ id: inboundEmails.id })
      .from(inboundEmails)
      .where(
        and(eq(inboundEmails.status, 'needs_attention'), eq(inboundEmails.problem, 'which_home')),
      )
      .orderBy(asc(inboundEmails.receivedAt));
    for (const { id } of rest) {
      await processInboundEmailIn(tx, { organisationId, inboundEmailId: id });
    }
  });
}

/** Whether Gaff answers for every new home without asking, from the offer or from Enquiries. */
export async function setAnswersNewHomes(member: Member, on: boolean): Promise<void> {
  await requirePermission(member, 'change_settings');
  await withOrg(member.organisationId, async (tx) => {
    await tx
      .update(organisations)
      .set({
        answersNewHomesSince: on ? new Date() : null,
        newHomesOfferClosedAt: on ? null : new Date(),
      })
      .where(eq(organisations.id, member.organisationId));
    await recordEvent(tx, {
      organisationId: member.organisationId,
      actor: { type: 'person', userId: member.userId },
      type: 'organisation.answers_new_homes',
      data: { on },
    });
  });
}
