import { and, asc, eq, gt, inArray, isNull } from 'drizzle-orm';
import { z } from 'zod';
import { type Tx, withOrg } from '@/db/client';
import { checkDocuments, checks, organisations } from '@/db/schema';
import { firstNameOf } from '@/domain/accounts/first-run';
import type { DocumentFlag } from '@/domain/documents/flags';
import type { LetterKind } from '@/domain/documents/kinds';
import type { DocumentReading } from '@/domain/documents/reading';
import {
  type Answers,
  doubtsAbout,
  type RefereeDoubt,
  type RefereeIs,
  type Said,
  whatTheySaid,
} from '@/domain/home-checks/references';
import { isAllBack, nextStep, type StepState, stepStates } from '@/domain/home-checks/steps';
import { isWorthChecking } from '@/domain/home-checks/worth';
import { openJson, sealJson } from '@/lib/crypto';
import { answeringHomeIn } from '@/server/answering/home';
import { applicationIn } from '@/server/answering/letters';
import { offeredIn } from '@/server/applying/state';
import type { Member } from '@/server/auth/member';
import { UserFacingError } from '@/server/errors';
import { lockHomeIn } from '@/server/home-viewings/state';
import { recordEvent } from '@/server/record/events';
import { assertMayActOn } from '@/server/team/permissions';
import {
  type Adult,
  adultsIn,
  type Check,
  checksIn,
  checksOf,
  factsOf,
  namesDiffer,
  seenIdOf,
  stopAskingIn,
} from './adults';

/** One document as whoever lets the home sees it. */
export interface SeenPaper {
  id: string;
  kind: LetterKind;
  reading: DocumentReading | null;
  flags: DocumentFlag[];
  /** They say it's right as it is. */
  stands: boolean;
  typedIn: boolean;
  /** There's a file to open. Regular income never has one. */
  opens: boolean;
}

export interface AdultSeen {
  /** Their check's ID, for the one thing that can be done about it. */
  identity: {
    checkId: string;
    state: StepState;
    nameOnId: string | null;
    differs: boolean;
    seen: 'scan' | 'in_person' | 'video';
    asksPerson: boolean;
  };
  pay: { state: StepState; leftToOthers: boolean; papers: SeenPaper[] };
  reference: {
    checkId: string;
    state: StepState;
    name: string | null;
    is: RefereeIs | null;
    said: Said | null;
    doubts: RefereeDoubt[];
    goneWithout: boolean;
  };
  name: string;
  firstName: string;
  hasFinished: boolean;
}

export interface HomeChecks {
  adults: AdultSeen[];
  /** Everything is back. */
  isReady: boolean;
  /** An owner letting their own home hasn't shown who they are yet. */
  needsOwnId: boolean;
  /** An agent is letting it, so the landlord has a say in going on without a reference. */
  hasLandlord: boolean;
}

function adultSeen(
  adult: Adult,
  all: readonly Check[],
  papers: ReadonlyArray<SeenPaper & { checkId: string }>,
  household: readonly string[],
): AdultSeen | null {
  const own = checksOf(all, adult.memberId);
  if (!own) return null;
  const facts = factsOf(own, adult);
  const states = stepStates(facts);
  const id = seenIdOf(own.identity);
  const { reference } = own;
  const { refereeIs: is, refereeName, refereeEmail } = reference;
  const answers =
    is && reference.status === 'answered' && reference.resultSealed
      ? openJson<Answers>(reference.resultSealed)
      : null;
  return {
    name: adult.fullName,
    firstName: firstNameOf(adult.fullName),
    hasFinished: nextStep(facts) === null,
    identity: {
      checkId: own.identity.id,
      state: states.identity,
      nameOnId: id?.verifiedName ?? null,
      differs: namesDiffer(id, adult),
      seen: id?.seen ?? 'scan',
      asksPerson: facts.identity.asksPerson,
    },
    pay: {
      state: states.pay,
      leftToOthers: own.pay.status === 'not_needed',
      papers: papers.filter((paper) => paper.checkId === own.pay.id),
    },
    reference: {
      checkId: reference.id,
      state: states.reference,
      name: refereeName,
      is,
      said: is && answers ? whatTheySaid(is, answers) : null,
      doubts:
        is && refereeName && refereeEmail
          ? doubtsAbout({ is, name: refereeName, email: refereeEmail }, household)
          : [],
      goneWithout: reference.status === 'not_needed',
    },
  };
}

/** The checks of whoever the home is offered to. Null where it isn't offered. */
export async function homeChecksIn(
  tx: Tx,
  lettingId: string,
  now = new Date(),
): Promise<HomeChecks | null> {
  const offered = await offeredIn(tx, lettingId);
  const application = offered ? await applicationIn(tx, offered) : null;
  if (!application) return null;
  const all = await checksIn(tx, application.id);
  if (all.length === 0) return null;
  const rows = await tx
    .select()
    .from(checkDocuments)
    .where(
      and(
        inArray(
          checkDocuments.checkId,
          all.map((check) => check.id),
        ),
        isNull(checkDocuments.deletedAt),
        gt(checkDocuments.deleteAfter, now),
      ),
    )
    .orderBy(asc(checkDocuments.createdAt), asc(checkDocuments.id));
  const papers = rows.map((row) => {
    const reading = row.readingSealed ? openJson<DocumentReading>(row.readingSealed) : null;
    return {
      checkId: row.checkId,
      id: row.id,
      kind: row.kind,
      reading,
      flags: row.flags as DocumentFlag[],
      stands: reading?.stands ?? false,
      typedIn: row.readBy === 'renter',
      opens: row.storageKey !== null,
    };
  });
  const adults = await adultsIn(tx, application);
  const household = adults.map((each) => each.fullName);
  const [organisation] = await tx
    .select({ kind: organisations.kind, verifiedAt: organisations.identityVerifiedAt })
    .from(organisations)
    .where(eq(organisations.id, application.organisationId));
  const owner = organisation?.kind === 'private_landlord';
  const needsOwnId = owner && organisation.verifiedAt === null;
  return {
    adults: adults.flatMap((adult) => adultSeen(adult, all, papers, household) ?? []),
    isReady:
      !needsOwnId &&
      adults.every((adult) => {
        const own = checksOf(all, adult.memberId);
        return own !== null && isAllBack(factsOf(own, adult));
      }),
    needsOwnId,
    hasLandlord: !owner,
  };
}

/** What a home's card says of them. */
export async function checksOnCardIn(tx: Tx, lettingId: string) {
  const seen = await homeChecksIn(tx, lettingId);
  const adults = seen?.adults ?? [];
  return {
    waitingFor: adults
      .filter((adult) =>
        [adult.identity, adult.pay, adult.reference].some((check) => check.state !== 'done'),
      )
      .map((adult) => adult.firstName),
    showsId:
      adults.find((adult) => adult.identity.asksPerson && adult.identity.state !== 'done')
        ?.firstName ?? null,
    isReady: seen?.isReady ?? false,
    worthChecking: adults.some((adult) =>
      Object.values(isWorthChecking).some((isWorth) => isWorth(adult)),
    ),
    needsOwnId: seen?.needsOwnId ?? false,
  };
}

/** Every member sees every home's checks; each opening of a document is recorded. */
export async function homeChecksFor(member: Member, lettingId: string): Promise<HomeChecks | null> {
  if (!z.uuid().safeParse(lettingId).success) return null;
  return withOrg(member.organisationId, (tx) => homeChecksIn(tx, lettingId));
}

/** Someone letting the home doing something about one check of whoever it's offered to. */
async function onCheck(
  member: Member,
  lettingId: string,
  checkId: string,
  act: (tx: Tx, check: Check, adult: Adult) => Promise<void>,
): Promise<void> {
  const gone = new UserFacingError('That’s changed since. Go back and look again.');
  if (![lettingId, checkId].every((id) => z.uuid().safeParse(id).success)) throw gone;
  await withOrg(member.organisationId, async (tx) => {
    await lockHomeIn(tx, lettingId);
    await assertMayActOn(tx, member, lettingId, 'any');
    const home = await answeringHomeIn(tx, lettingId);
    const offered = home ? await offeredIn(tx, lettingId) : null;
    const application = offered ? await applicationIn(tx, offered) : null;
    if (!application) throw gone;
    const check = (await checksIn(tx, application.id)).find((each) => each.id === checkId);
    const adult = (await adultsIn(tx, application)).find(
      (each) => each.memberId === check?.memberId,
    );
    if (!check || !adult) throw gone;
    await act(tx, check, adult);
  });
}

/** They've looked at the ID themselves, and it's the person who applied. */
export async function sawId(
  member: Member,
  lettingId: string,
  checkId: string,
  how: 'in_person' | 'video',
  now = new Date(),
): Promise<void> {
  await onCheck(member, lettingId, checkId, async (tx, check, adult) => {
    if (check.kind !== 'identity' || check.status === 'passed') return;
    await tx
      .update(checks)
      .set({
        status: 'passed',
        reason: null,
        completedAt: now,
        resultSealed: sealJson({
          verifiedName: adult.fullName,
          verifiedAt: now.toISOString(),
          seen: how,
        }),
      })
      .where(eq(checks.id, check.id));
    await recordEvent(tx, {
      organisationId: member.organisationId,
      lettingId,
      actor: { type: 'person', userId: member.userId },
      type: 'check.completed',
      subject: { type: 'check', id: check.id },
      data: { checkId: check.id, kind: 'identity', outcome: 'passed', seen: how },
    });
  });
}

/**
 * Going on without somebody's reference. An agent who agreed to get one needs the landlord's
 * yes in writing first (S.I. 564/2020, regulation 12), and says here that they have it.
 */
export async function goOnWithoutReference(
  member: Member,
  lettingId: string,
  checkId: string,
  now = new Date(),
): Promise<void> {
  await onCheck(member, lettingId, checkId, async (tx, check) => {
    if (check.kind !== 'landlord_reference') return;
    if (check.status === 'answered' || check.status === 'not_needed') return;
    await stopAskingIn(tx, check.id);
    await tx
      .update(checks)
      .set({ status: 'not_needed', completedAt: now })
      .where(eq(checks.id, check.id));
    await recordEvent(tx, {
      organisationId: member.organisationId,
      lettingId,
      actor: { type: 'person', userId: member.userId },
      type: 'check.completed',
      subject: { type: 'check', id: check.id },
      data: { checkId: check.id, kind: 'landlord_reference', outcome: 'not_needed' },
    });
  });
}
