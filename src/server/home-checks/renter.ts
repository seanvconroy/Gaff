import { eq } from 'drizzle-orm';
import { z } from 'zod';
import { identityProvider } from '@/adapters/identity';
import { type Tx, withOrg, withPerson } from '@/db/client';
import { checks, householdMembers } from '@/db/schema';
import { firstNameOf } from '@/domain/accounts/first-run';
import { type RefereeIs, refereeIs, isInHousehold } from '@/domain/home-checks/references';
import {
  type CheckStep,
  isAllBack,
  mayScan,
  nextStep,
  type StepState,
  stepStates,
} from '@/domain/home-checks/steps';
import type { KeptIdentity } from '@/domain/identity/identity';
import { offerToKeep } from '@/domain/identity/identity';
import { normaliseEmail } from '@/domain/enquiries/parse';
import { ID_CHECK_NOTICE_VERSION, redactAfter } from '@/domain/identity/attempts';
import { sealJson } from '@/lib/crypto';
import { env } from '@/lib/env';
import { recordProfileEvent } from '@/server/accounts/profile-events';
import { ensureRenterIn } from '@/server/accounts/renter-profile';
import type { AnsweringHome } from '@/server/answering/home';
import { answeringHomeIn } from '@/server/answering/home';
import { applicationIn } from '@/server/answering/letters';
import { holderOfIn, onTheirPage, openRenterLink, type PageHolder } from '@/server/applying/apply';
import { keepIdentityIn, keptIdentityOf } from '@/server/identity/kept';
import { settleIdentityCheck } from '@/server/identity/provider-results';
import { recordEvent } from '@/server/record/events';
import {
  type Adult,
  type AdultChecks,
  adultsIn,
  type Application,
  checksIn,
  checksOf,
  factsOf,
  namesDiffer,
  seenIdOf,
  standsBy,
} from './adults';
import { askRefereeIn } from './referee';

/** Somebody doing their checks: who they are, the home, and the three of their own. */
export interface AtChecks {
  application: Application;
  home: AnsweringHome;
  adult: Adult;
  own: AdultChecks;
  /** Everyone moving in, them included. */
  adults: Adult[];
  /** Every adult's. */
  all: Awaited<ReturnType<typeof checksIn>>;
}

/** Null unless their household has been offered the home, and it's still theirs to take. */
export async function atChecksIn(
  tx: Tx,
  { application, member }: PageHolder,
  home: AnsweringHome,
): Promise<AtChecks | null> {
  if (application.status !== 'offered') return null;
  const all = await checksIn(tx, application.id);
  const own = checksOf(all, member?.id ?? null);
  const adults = await adultsIn(tx, application);
  const adult = adults.find((each) => each.memberId === (member?.id ?? null));
  return own && adult ? { application, home, adult, own, adults, all } : null;
}

/**
 * A renter doing one of their checks. The caller has made sure the page is open: a code from
 * their own inbox, or being signed in with it (`checksOpen` in src/server/home-checks/gate).
 */
export async function onTheirChecks<T>(
  token: string,
  act: (tx: Tx, here: AtChecks) => Promise<T>,
): Promise<T | null> {
  return onTheirPage(token, async (tx, { home, ...holder }) => {
    const here = await atChecksIn(tx, holder, home);
    return here ? act(tx, here) : null;
  });
}

/** What a renter's page shows of the checks. */
export interface RenterChecks {
  states: Record<CheckStep, StepState>;
  next: CheckStep | null;
  /** Every adult's checks are back. */
  isAllBack: boolean;
  identity: {
    mayScan: boolean;
    /** A try that didn't work, in a code. */
    problem: string | null;
    /** The name on it, where it isn't the one they gave. */
    otherName: string | null;
    name: string;
  };
  reference: {
    name: string | null;
    /** They can't give one, didn't answer, or the email came back. */
    missed: 'cant_give' | 'undelivered' | 'no_answer' | null;
  };
  /** Everyone else moving in who has something to do. */
  waitingOn: Array<{ memberId: string | null; name: string; email: string; hasStarted: boolean }>;
  /** Whether anyone else could be paying the rent instead of them. */
  mayLeavePay: boolean;
  others: string[];
  /** They asked about the home, rather than being added. */
  isLead: boolean;
}

export async function renterChecksFor(token: string): Promise<RenterChecks | null> {
  const link = await openRenterLink(token);
  if (!link) return null;
  return withOrg(link.organisationId, async (tx) => {
    const holder = await holderOfIn(tx, link);
    const home = holder ? await answeringHomeIn(tx, holder.application.lettingId) : null;
    const here = holder && home ? await atChecksIn(tx, holder, home) : null;
    return here ? viewOf(here) : null;
  });
}

function viewOf(here: AtChecks): RenterChecks {
  const { adult, own, adults, all } = here;
  const facts = factsOf(own, adult);
  const id = seenIdOf(own.identity);
  const others = adults.filter((each) => each.memberId !== adult.memberId);
  const theirs = others.flatMap((each) => {
    const checksOfTheirs = checksOf(all, each.memberId);
    return checksOfTheirs ? [{ each, theirs: checksOfTheirs }] : [];
  });
  const { reference } = own;
  return {
    states: stepStates(facts),
    next: nextStep(facts),
    isAllBack:
      isAllBack(facts) && theirs.every((other) => isAllBack(factsOf(other.theirs, other.each))),
    identity: {
      mayScan: mayScan(own.identity.attempts, identityProvider() !== null),
      problem: own.identity.status === 'not_passed' ? (own.identity.reason ?? 'other') : null,
      otherName: facts.identity.asksName ? id!.verifiedName : null,
      name: adult.fullName,
    },
    reference: {
      name: reference.refereeName,
      missed:
        reference.status === 'no_answer'
          ? reference.reason === 'cant_give' || reference.reason === 'undelivered'
            ? reference.reason
            : 'no_answer'
          : null,
    },
    waitingOn: theirs
      .filter((other) => nextStep(factsOf(other.theirs, other.each)) !== null)
      .map(({ each, theirs: checksOfTheirs }) => ({
        memberId: each.memberId,
        name: firstNameOf(each.fullName),
        email: each.email,
        hasStarted: Object.values(checksOfTheirs).some((check) => check.status !== 'to_do'),
      })),
    mayLeavePay: theirs.some((other) => other.theirs.pay.status !== 'not_needed'),
    others: others.map((each) => firstNameOf(each.fullName)),
    isLead: adult.memberId === null,
  };
}

const actorOf = ({ application }: AtChecks) => ({
  type: 'renter' as const,
  applicationId: application.id,
});

/** "Scan it": where the ID service does it. Null where it can't be scanned (again). */
export async function startScan(token: string, now = new Date()): Promise<string | null> {
  const provider = identityProvider();
  if (!provider) return null;
  const here = await onTheirChecks(token, (_tx, found) => Promise.resolve(found));
  const check = here?.own.identity;
  if (!check || !mayScan(check.attempts, true)) return null;
  // The wrong card, or somebody else's: until they say both names are theirs, they can scan again.
  const id = seenIdOf(check);
  const isAnother = check.status === 'passed' && namesDiffer(id, here.adult) && !id?.stands;
  if (check.status === 'passed' && !isAnother) return null;
  const attempt = check.attempts + 1;
  const started = await provider.start({
    checkId: check.id,
    kind: 'letting',
    returnUrl: `${env().APP_URL}/checks/done?kind=identity`,
    // One session for every try, as Stripe advises; never one from another provider, or one that's
    // finished with.
    providerRef: check.provider === provider.name && !isAnother ? check.providerRef : null,
    attempt,
  });
  await withOrg(check.organisationId, async (tx) => {
    await tx
      .update(checks)
      .set({
        status: 'in_progress',
        provider: provider.name,
        providerRef: started.providerRef,
        requestedAt: now,
        completedAt: null,
        resultSealed: null,
        reason: null,
        attempts: attempt,
        inPersonAt: null,
        consentVersion: ID_CHECK_NOTICE_VERSION,
        redactAfter: redactAfter(now),
      })
      .where(eq(checks.id, check.id));
    await recordEvent(tx, {
      organisationId: check.organisationId,
      lettingId: check.lettingId,
      actor: { type: 'renter', applicationId: check.applicationId },
      type: 'check.started',
      subject: { type: 'check', id: check.id },
      data: { checkId: check.id, kind: 'identity', attempt },
    });
  });
  return started.redirectUrl;
}

/** Back from the ID service: its result is read now, in case its own word is still on the way. */
export async function settleScan(token: string): Promise<void> {
  const here = await onTheirChecks(token, (_tx, found) => Promise.resolve(found));
  if (here) await settleIdentityCheck({ kind: 'letting', checkId: here.own.identity.id });
}

/** Nobody has to scan an ID or take a selfie: whoever lets the home can look at it instead. */
export async function showInPerson(token: string, now = new Date()): Promise<void> {
  await onTheirChecks(token, async (tx, here) => {
    const { identity } = here.own;
    if (identity.status === 'passed' || identity.inPersonAt) return;
    await tx.update(checks).set({ inPersonAt: now }).where(eq(checks.id, identity.id));
    await recordEvent(tx, {
      organisationId: here.home.organisationId,
      lettingId: here.home.id,
      actor: actorOf(here),
      type: 'check.in_person_asked',
      subject: { type: 'check', id: identity.id },
      data: { checkId: identity.id },
    });
  });
}

/** The name on their ID isn't the one they gave: both are theirs. Nobody is asked why. */
export async function bothNamesAreMine(token: string): Promise<void> {
  await onTheirChecks(token, async (tx, { own, adult }) => {
    const id = seenIdOf(own.identity);
    if (!id || !namesDiffer(id, adult)) return;
    await tx
      .update(checks)
      .set({ resultSealed: standsBy(id) })
      .where(eq(checks.id, own.identity.id));
  });
}

/** The ID check they keep on their own profile, used here because they said yes to it. */
export async function useKeptId(token: string, userId: string, now = new Date()): Promise<void> {
  const kept = await keptIdentityOf(userId);
  if (!kept) return;
  const applicationId = await onTheirChecks(token, async (tx, here) => {
    const { identity } = here.own;
    if (identity.status === 'passed') return null;
    await tx
      .update(checks)
      .set({
        status: 'passed',
        provider: null,
        providerRef: null,
        reason: null,
        inPersonAt: null,
        requestedAt: identity.requestedAt ?? now,
        completedAt: now,
        resultSealed: sealJson({
          verifiedName: kept.verifiedName,
          verifiedAt: kept.verifiedAt.toISOString(),
        }),
      })
      .where(eq(checks.id, identity.id));
    await recordEvent(tx, {
      organisationId: here.home.organisationId,
      lettingId: here.home.id,
      actor: actorOf(here),
      type: 'check.completed',
      subject: { type: 'check', id: identity.id },
      data: { checkId: identity.id, kind: 'identity', outcome: 'passed', kept: true },
    });
    return here.application.id;
  });
  if (!applicationId) return;
  await withPerson(userId, (tx) =>
    recordProfileEvent(tx, userId, 'profile.identity_used', { applicationId }),
  );
}

/** Their ID for this home, once scanned: what "keep it for next time" would keep. */
async function scannedId(token: string): Promise<KeptIdentity | null> {
  const here = await onTheirChecks(token, (_tx, found) => Promise.resolve(found));
  const id = here ? seenIdOf(here.own.identity) : null;
  // One somebody letting a home looked at says nothing to the next person who lets one.
  if (!id || id.seen || !here!.own.identity.provider) return null;
  return { verifiedName: id.verifiedName, verifiedAt: here!.own.identity.completedAt! };
}

/** Whether to offer to keep it: only to somebody signed in who doesn't keep it already. */
export async function mayKeepId(token: string, userId: string): Promise<boolean> {
  const passed = await scannedId(token);
  return passed !== null && offerToKeep({ passed, kept: await keptIdentityOf(userId) });
}

export async function keepId(token: string, userId: string): Promise<void> {
  const passed = await scannedId(token);
  if (!passed) return;
  await withPerson(userId, async (tx) => {
    await ensureRenterIn(tx, userId);
    await keepIdentityIn(tx, userId, passed, 'check');
  });
}

/** "Luís is paying": somebody else in the household shows they can pay, and not them. */
export async function leavePayToOthers(token: string, now = new Date()): Promise<boolean> {
  const done = await onTheirChecks(token, async (tx, here) => {
    if (!viewOf(here).mayLeavePay || here.own.pay.status === 'answered') return false;
    await tx
      .update(checks)
      .set({ status: 'not_needed', completedAt: now })
      .where(eq(checks.id, here.own.pay.id));
    await recordEvent(tx, {
      organisationId: here.home.organisationId,
      lettingId: here.home.id,
      actor: actorOf(here),
      type: 'check.completed',
      subject: { type: 'check', id: here.own.pay.id },
      data: { checkId: here.own.pay.id, kind: 'income', outcome: 'not_needed' },
    });
    return true;
  });
  return done ?? false;
}

const refereeSchema = z.object({
  is: z.enum(refereeIs),
  name: z.string().trim().min(1, 'Enter their name.').max(120, 'Enter a shorter name.'),
  email: z
    .string()
    .trim()
    .pipe(z.email({ error: 'Enter their email address.' })),
});

/** Who knows them as a tenant, or at work or college. They're emailed straight away. */
export async function nameReferee(
  token: string,
  typed: { is: string; name: string; email: string },
  now = new Date(),
): Promise<Record<string, string>> {
  const parsed = refereeSchema.safeParse(typed);
  if (!parsed.success) {
    return Object.fromEntries(
      parsed.error.issues.map((issue) => [String(issue.path[0]), issue.message]),
    );
  }
  const referee: { is: RefereeIs; name: string; email: string } = parsed.data;
  const problem = await onTheirChecks(token, async (tx, here) => {
    const { status } = here.own.reference;
    if (status === 'answered' || status === 'not_needed') return null;
    const emails = here.adults.map((each) => each.email);
    if (isInHousehold(referee.email, emails)) {
      return normaliseEmail(referee.email) === normaliseEmail(here.adult.email)
        ? 'That’s your own email. Enter theirs.'
        : 'They’re moving in with you. Ask somebody else.';
    }
    await askRefereeIn(tx, here, referee, now);
    return null;
  });
  return problem ? { email: problem } : {};
}

/** Who a page's code goes to: whoever holds the link, and nobody else in the household. */
export async function emailBehind(token: string): Promise<string | null> {
  const link = await openRenterLink(token);
  if (!link) return null;
  return withOrg(link.organisationId, async (tx) => {
    if (!link.isMember) return (await applicationIn(tx, link.subjectId))?.email ?? null;
    const [member] = await tx
      .select({ email: householdMembers.email })
      .from(householdMembers)
      .where(eq(householdMembers.id, link.subjectId));
    return member?.email ?? null;
  });
}
