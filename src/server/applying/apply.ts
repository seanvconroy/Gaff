import { and, eq, isNull, sql } from 'drizzle-orm';
import {
  addedLetter,
  appliedLetter,
  applicationEndedLetter,
  memberLeftLetter,
} from '@/copy/templates/applying-letters';
import { type Tx, withOrg } from '@/db/client';
import { applications, householdMembers } from '@/db/schema';
import { firstNameOf } from '@/domain/accounts/first-run';
import {
  applyingStanding,
  type ApplyingStanding,
  householdName,
  LONGEST_WORDS,
} from '@/domain/applying/applying';
import { createAccessLink, resolveAccessLink } from '@/server/access/links';
import { type AnsweringHome, answeringHomeIn } from '@/server/answering/home';
import { applicationIn } from '@/server/answering/letters';
import { UserFacingError } from '@/server/errors';
import { closeChecksIn } from '@/server/home-checks/adults';
import { endLeaseIn } from '@/server/leases/end';
import { openLeaseIn } from '@/server/leases/state';
import { lockHomeIn } from '@/server/home-viewings/state';
import {
  addHouseholdMemberIn,
  householdOf,
  removeHouseholdMemberIn,
} from '@/server/household/household';
import { recordEvent } from '@/server/record/events';
import { sendApplyingLetterIn } from './letters';
import { openAgainIn, putBackIn } from './offer';
import { addedElsewhereIn } from './state';

type Application = NonNullable<Awaited<ReturnType<typeof applicationIn>>>;

/** Who has a renter's page open: whoever asked about the home, or an adult moving in with them. */
export interface PageHolder {
  /** The application their household is in: their own, or the one they were added to. */
  application: Application;
  /** Their row in it, where they were added by somebody. */
  member: { id: string; fullName: string } | null;
  /**
   * Somebody has added them, and they asked about the home themselves. The page asks if they're
   * together, and their own enquiry stands until they say so.
   */
  asked: { memberId: string; by: string } | null;
}

/** Someone added to an application, if they still are. */
async function memberIn(tx: Tx, memberId: string): Promise<PageHolder | null> {
  const [member] = await tx
    .select({
      id: householdMembers.id,
      fullName: householdMembers.fullName,
      applicationId: householdMembers.applicationId,
    })
    .from(householdMembers)
    .where(
      and(
        eq(householdMembers.id, memberId),
        isNull(householdMembers.removedAt),
        isNull(householdMembers.personalDataDeletedAt),
      ),
    );
  const application = member ? await applicationIn(tx, member.applicationId) : null;
  return member && application ? { application, member, asked: null } : null;
}

/** Someone who asked for themselves, and may have been added to another's application since. */
export async function holderIn(tx: Tx, application: Application): Promise<PageHolder> {
  const added = (await addedElsewhereIn(tx, application.lettingId)).filter(
    (each) => each.applicationId === application.id,
  );
  const into = added.find((each) => each.isIn);
  const asked = added.find((each) => each.isAsked);
  return (
    (into ? await memberIn(tx, into.memberId) : null) ?? {
      application,
      member: null,
      asked: asked ? { memberId: asked.memberId, by: firstNameOf(asked.by) } : null,
    }
  );
}

/** Whoever a link belongs to, for a link of either kind. */
export async function openRenterLink(token: string) {
  const own = await resolveAccessLink(token, 'renter');
  if (own) return { ...own, isMember: false };
  const added = await resolveAccessLink(token, 'household_member');
  return added ? { ...added, isMember: true } : null;
}

export async function holderOfIn(
  tx: Tx,
  link: NonNullable<Awaited<ReturnType<typeof openRenterLink>>>,
): Promise<PageHolder | null> {
  if (link.isMember) {
    const member = await memberIn(tx, link.subjectId);
    if (!member) return null;
    const added = await addedElsewhereIn(tx, member.application.lettingId);
    const own = added.find((each) => each.memberId === link.subjectId && each.isAsked);
    const application = own ? await applicationIn(tx, own.applicationId) : null;
    return application
      ? {
          application,
          member: null,
          asked: { memberId: link.subjectId, by: firstNameOf(own!.by) },
        }
      : member;
  }
  const application = await applicationIn(tx, link.subjectId);
  return application ? holderIn(tx, application) : null;
}

/** What a renter's page shows about applying. */
export interface RenterApplying {
  standing: ApplyingStanding | null;
  /** Who added them, where it isn't settled yet whether they're together: "Ana". */
  askedBy: string | null;
  /** They were added by somebody, rather than asking themselves. */
  isMember: boolean;
  /** Everyone else in the household: "Luís", "Ana and Femi". Null alone. */
  others: string | null;
}

export async function renterApplyingIn(
  tx: Tx,
  { application, member, asked }: PageHolder,
  isOffered: boolean,
): Promise<RenterApplying> {
  const everyone = [
    { id: null, fullName: application.fullName },
    ...(await householdOf(tx, application.id)),
  ];
  const others = everyone.filter((each) => each.id !== (member?.id ?? null));
  return {
    standing: applyingStanding(application, isOffered),
    askedBy: asked?.by ?? null,
    isMember: member !== null,
    others: others.length > 0 ? householdName(others.map((each) => each.fullName)) : null,
  };
}

/** A renter doing something about applying, one at a time for each home. */
export async function onTheirPage<T>(
  token: string,
  act: (tx: Tx, here: PageHolder & { home: AnsweringHome }) => Promise<T>,
): Promise<T | null> {
  const link = await openRenterLink(token);
  if (!link) return null;
  return withOrg(link.organisationId, async (tx) => {
    const found = await holderOfIn(tx, link);
    if (!found) return null;
    await lockHomeIn(tx, found.application.lettingId);
    // Read again now that nobody else can change it.
    const holder = await holderOfIn(tx, link);
    const home = await answeringHomeIn(tx, found.application.lettingId);
    return holder && home ? act(tx, { ...holder, home }) : null;
  });
}

/**
 * "Apply": who's moving in, and a few words if they like. Nothing about work, money or
 * documents is asked until somebody is chosen (rule 2). Every adult hears by email, which is
 * the written confirmation of their offer to rent. Pressed twice, once is enough.
 */
export async function applyForHome(
  token: string,
  input: { others: ReadonlyArray<{ fullName: string; email: string }>; words: string },
  now = new Date(),
): Promise<void> {
  const done = await onTheirPage(token, async (tx, { application, member, asked, home }) => {
    if (asked) return false;
    if (member || application.status === 'applied') return true;
    if (home.offered || application.status !== 'attended') return false;
    const { organisationId, lettingId, id: applicationId } = application;
    for (const other of input.others) await addHouseholdMemberIn(tx, applicationId, other);
    await tx
      .update(applications)
      .set({
        status: 'applied',
        appliedAt: now,
        words: input.words.trim().slice(0, LONGEST_WORDS) || null,
        confirmedAt: sql`coalesce(${applications.confirmedAt}, now())`,
      })
      .where(eq(applications.id, applicationId));
    await recordEvent(tx, {
      organisationId,
      lettingId,
      actor: { type: 'renter', applicationId },
      type: 'application.submitted',
      subject: { type: 'application', id: applicationId },
      data: { applicationId, changed: false },
    });
    const household = await householdOf(tx, applicationId);
    const others =
      household.length > 0 ? householdName(household.map((each) => each.fullName)) : null;
    await sendApplyingLetterIn(tx, {
      home,
      applicationId,
      kind: 'application_received',
      to: 'applicant',
      write: (to) => appliedLetter(to, others),
    });
    const added = household.length > 0 ? await addedElsewhereIn(tx, lettingId) : [];
    for (const { id } of household) {
      await sendApplyingLetterIn(tx, {
        home,
        applicationId,
        kind: 'household_added',
        to: { memberId: id },
        write: (to) =>
          addedLetter(
            to,
            firstNameOf(application.fullName),
            added.some((each) => each.memberId === id && each.isAsked),
          ),
      });
    }
    return true;
  });
  if (!done) throw new UserFacingError('You can’t apply for this home just now.');
}

/** "Stay on the list", by any adult in a household that wasn't chosen. */
export async function stayOnList(token: string, now = new Date()): Promise<boolean> {
  const done = await onTheirPage(token, async (tx, { application, home }) => {
    const standing = applyingStanding(application, home.offered);
    if (standing?.at !== 'someone_else') return false;
    if (standing.stays) return true;
    const { organisationId, lettingId, id: applicationId } = application;
    await tx
      .update(applications)
      .set({
        status: 'not_chosen',
        passedOver: 'someone_else',
        staysOnListAt: now,
        // Someone who first asked once it was offered is in line from now.
        askedToViewAt: sql`coalesce(${applications.askedToViewAt}, ${now.toISOString()}::timestamptz)`,
        confirmedAt: sql`coalesce(${applications.confirmedAt}, now())`,
      })
      .where(eq(applications.id, applicationId));
    await recordEvent(tx, {
      organisationId,
      lettingId,
      actor: { type: 'renter', applicationId },
      type: 'application.stays_on_list',
      subject: { type: 'application', id: applicationId },
      data: { applicationId },
    });
    // It has come free since they were told: they're straight back where they were.
    if (!home.offered) await putBackIn(tx, home, applicationId);
    return true;
  });
  return done ?? false;
}

/**
 * They don't want the home after all. Whoever applied takes the household's application back;
 * somebody they added takes only themselves off it. If it had been offered to them, the home is
 * open again to everyone who stayed on its list.
 */
export async function withdraw(token: string): Promise<boolean> {
  const done = await onTheirPage(token, async (tx, { application, member, home }) => {
    const standing = applyingStanding(application, home.offered);
    if (standing?.at !== 'applied' && standing?.at !== 'offered') return false;
    const open = await openLeaseIn(tx, application.lettingId);
    // Their name is on a lease: one of several can't step off it, and nobody can once it's
    // signed by everyone. That takes a call to whoever lets the home.
    if (open && (member || open.lease.status === 'signed')) return false;
    if (member) {
      await leaveIn(tx, home, application, member);
      return true;
    }
    await takeBackIn(tx, home, application, standing.at === 'offered');
    return true;
  });
  return done ?? false;
}

/** One adult steps off an application, and whoever made it hears. */
async function leaveIn(
  tx: Tx,
  home: AnsweringHome,
  application: Application,
  member: { id: string; fullName: string },
): Promise<void> {
  await removeHouseholdMemberIn(tx, application.id, member.id);
  await closeChecksIn(tx, application, { memberId: member.id }, new Date());
  await sendApplyingLetterIn(tx, {
    home,
    applicationId: application.id,
    kind: 'household_changed',
    to: 'applicant',
    write: (to) => memberLeftLetter(to, firstNameOf(member.fullName)),
  });
}

/** An application taken back, and everyone in it told. */
async function takeBackIn(
  tx: Tx,
  home: AnsweringHome,
  application: Application,
  wasOffered: boolean,
): Promise<void> {
  const { organisationId, lettingId, id: applicationId } = application;
  await tx
    .update(applications)
    .set({ status: wasOffered ? 'declined' : 'withdrawn' })
    .where(eq(applications.id, applicationId));
  await recordEvent(tx, {
    organisationId,
    lettingId,
    actor: { type: 'renter', applicationId },
    type: 'application.withdrawn',
    subject: { type: 'application', id: applicationId },
    data: { applicationId, wasOffered },
  });
  for (const { id } of await householdOf(tx, applicationId)) {
    await sendApplyingLetterIn(tx, {
      home,
      applicationId,
      kind: 'household_changed',
      to: { memberId: id },
      write: (to) => applicationEndedLetter(to, firstNameOf(application.fullName)),
    });
  }
  if (wasOffered) {
    await endLeaseIn(tx, home, 'renter', new Date());
    await closeChecksIn(tx, application, 'everyone', new Date());
    await openAgainIn(tx, home, { applicationId, by: 'renter' });
  }
}

/**
 * "Are you moving in with Ana?" Somebody who asked about the home themselves, and was added to
 * another's application, stays in the running until they say yes here. A no takes them off it,
 * and their own enquiry carries on. Returns the link to their page from now on.
 */
export async function sayTogether(token: string, isTogether: boolean): Promise<string> {
  const link = await openRenterLink(token);
  const next = await onTheirPage(token, async (tx, { application, asked, home }) => {
    const into = asked ? await memberIn(tx, asked.memberId) : null;
    if (!into?.member) return token;
    const { organisationId, lettingId } = application;
    const { id: memberId } = into.member;
    if (!isTogether) {
      await leaveIn(tx, home, into.application, into.member);
      // The link they were sent as one of the household ends with it.
      return link!.isMember
        ? createAccessLink(tx, { organisationId, purpose: 'renter', subjectId: application.id })
        : token;
    }
    if (application.status === 'applied') await takeBackIn(tx, home, application, false);
    await tx
      .update(householdMembers)
      .set({ joinedAt: new Date() })
      .where(eq(householdMembers.id, memberId));
    await recordEvent(tx, {
      organisationId,
      lettingId,
      actor: { type: 'renter', applicationId: application.id },
      type: 'household.member_joined',
      subject: { type: 'household_member', id: memberId },
      data: { applicationId: into.application.id, memberId },
    });
    return token;
  });
  return next ?? token;
}
