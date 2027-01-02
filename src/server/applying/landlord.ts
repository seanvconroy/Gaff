import { and, asc, desc, eq, inArray, notInArray, sql } from 'drizzle-orm';
import { z } from 'zod';
import { type Tx, withOrg } from '@/db/client';
import { applications, homeLandlords, landlords, lettings, messages } from '@/db/schema';
import { firstNameOf } from '@/domain/accounts/first-run';
import { householdName } from '@/domain/applying/applying';
import type { ApplyingFacts } from '@/domain/home-cards/card';
import { type AnsweringHome, answeringHomeIn } from '@/server/answering/home';
import type { Member } from '@/server/auth/member';
import { landlordVisitFrom } from '@/server/decisions/landlord-visit';
import { UserFacingError } from '@/server/errors';
import { checksOnCardIn } from '@/server/home-checks/team';
import { lockHomeIn } from '@/server/home-viewings/state';
import { recordEvent } from '@/server/record/events';
import { assertMayActOn } from '@/server/team/permissions';
import { sendLandlordLettersIn } from './letters';
import { type HouseholdShown, householdsIn } from './state';

export interface LandlordDetails {
  name: string;
  email: string;
}

export const ownersIn = (tx: Tx, lettingId: string) =>
  tx
    .select({ id: landlords.id, name: landlords.name, email: landlords.email })
    .from(homeLandlords)
    .innerJoin(landlords, eq(landlords.id, homeLandlords.landlordId))
    .where(eq(homeLandlords.lettingId, lettingId))
    .orderBy(asc(homeLandlords.createdAt), asc(homeLandlords.id));

const firstNames = (owners: readonly { name: string }[]) =>
  owners.length > 0 ? householdName(owners.map((each) => each.name)) : null;

const askedAtIn = async (tx: Tx, lettingId: string) => {
  const [letting] = await tx
    .select({ askedAt: lettings.landlordAskedAt })
    .from(lettings)
    .where(eq(lettings.id, lettingId));
  return letting?.askedAt ?? null;
};

/** What a home's card says once people are applying. */
export async function applyingFactsIn(
  tx: Tx,
  lettingId: string,
  owner: boolean,
): Promise<ApplyingFacts> {
  const rows = await tx
    .select({
      id: applications.id,
      status: applications.status,
      passedOver: applications.passedOver,
      appliedAt: applications.appliedAt,
      phone: applications.phone,
    })
    .from(applications)
    .where(
      and(
        eq(applications.lettingId, lettingId),
        inArray(applications.status, ['applied', 'offered', 'declined', 'not_chosen']),
      ),
    )
    .orderBy(desc(applications.offeredAt));
  const nobody: ApplyingFacts = {
    owner,
    applied: 0,
    fresh: 0,
    offered: null,
    saidNo: false,
    noneChosen: false,
    landlord: null,
    asked: false,
    unreached: false,
  };
  if (rows.length === 0) return nobody;
  const applied = rows.filter((row) => row.status === 'applied');
  const offered = rows.find((row) => row.status === 'offered');
  const askedAt = await askedAtIn(tx, lettingId);
  const [last] = askedAt
    ? await tx
        .select({ status: messages.status })
        .from(messages)
        .where(and(eq(messages.lettingId, lettingId), eq(messages.kind, 'landlord_choice')))
        .orderBy(desc(messages.createdAt))
        .limit(1)
    : [];
  return {
    ...nobody,
    applied: applied.length,
    fresh: applied.filter((row) => !askedAt || row.appliedAt! > askedAt).length,
    offered: offered
      ? {
          who: (await householdsIn(tx, lettingId, 'offered'))[0]?.name ?? '',
          phone: offered.phone,
          ...(await checksOnCardIn(tx, lettingId)),
        }
      : null,
    saidNo: rows.some((row) => row.status === 'declined'),
    noneChosen: rows.some((row) => row.passedOver === 'none_chosen'),
    landlord: firstNames(await ownersIn(tx, lettingId)),
    asked: askedAt !== null,
    unreached: last?.status === 'failed',
  };
}

/** Everyone applying for a home, for whoever lets it. */
export interface ApplicationsView {
  home: AnsweringHome;
  households: HouseholdShown[];
  /** Who it's offered to, if it is. */
  offered: HouseholdShown | null;
  /** Whoever owns it, where an agent is letting it, with what was typed. */
  landlords: LandlordDetails[];
  /** "Declan", "Declan and Niamh". Null until somebody says who owns it. */
  landlord: string | null;
  /** The applications have been sent to them. */
  asked: boolean;
  /** Applied since they were sent. */
  fresh: number;
  /** Landlords of the agency's other homes: picked by name rather than typed again. */
  known: LandlordDetails[];
}

/** Every member sees every home; acting on one is checked when they act. */
export async function applicationsFor(
  member: Member,
  lettingId: string,
): Promise<ApplicationsView | null> {
  if (!z.uuid().safeParse(lettingId).success) return null;
  return withOrg(member.organisationId, async (tx) => {
    const home = await answeringHomeIn(tx, lettingId);
    if (!home) return null;
    const owners = await ownersIn(tx, lettingId);
    const facts = await applyingFactsIn(tx, lettingId, home.from.owner);
    const known = home.from.owner
      ? []
      : await tx
          .selectDistinct({ name: landlords.name, email: landlords.email })
          .from(landlords)
          .orderBy(asc(landlords.name));
    return {
      home,
      households: await householdsIn(tx, lettingId, 'applied'),
      offered: (await householdsIn(tx, lettingId, 'offered'))[0] ?? null,
      landlords: owners.map(({ name, email }) => ({ name, email })),
      landlord: firstNames(owners),
      asked: facts.asked,
      fresh: facts.fresh,
      known,
    };
  });
}

/** A landlord's own page, by link. It always holds everyone who is applying. */
export interface LandlordChoice {
  home: AnsweringHome;
  landlord: string;
  households: HouseholdShown[];
  offered: HouseholdShown | null;
}

export async function landlordChoiceFor(token: string): Promise<LandlordChoice | null> {
  const visit = await landlordVisitFrom(token);
  if (!visit) return null;
  return withOrg(visit.organisationId, async (tx) => {
    const home = await answeringHomeIn(tx, visit.lettingId);
    const [landlord] = await tx
      .select({ name: landlords.name })
      .from(landlords)
      .where(eq(landlords.id, visit.landlordId));
    if (!home || !landlord) return null;
    return {
      home,
      landlord: firstNameOf(landlord.name),
      households: await householdsIn(tx, visit.lettingId, 'applied'),
      offered: (await householdsIn(tx, visit.lettingId, 'offered'))[0] ?? null,
    };
  });
}

const detailsSchema = z.object({
  name: z.string().trim().min(1, 'Enter their name.').max(120, 'Enter a shorter name.'),
  email: z
    .string()
    .trim()
    .pipe(z.email({ error: 'Enter their email address.' })),
});

/** What was typed, or the field to put right: `name`, `email`, `name2` or `email2`. */
export function readLandlords(typed: readonly LandlordDetails[]): LandlordDetails[] {
  return typed.map((each, i) => {
    const parsed = detailsSchema.safeParse(each);
    if (parsed.success) return parsed.data;
    const [issue] = parsed.error.issues;
    throw new UserFacingError(issue!.message, `${String(issue!.path[0])}${i === 0 ? '' : i + 1}`);
  });
}

/**
 * "Send to Declan": the applications go to whoever owns the home, on a page of their own.
 * `typed` is who that is, the first time or to put it right; it's kept for their other homes.
 */
export async function sendToLandlord(
  member: Member,
  lettingId: string,
  typed: readonly LandlordDetails[] | null,
  now = new Date(),
): Promise<void> {
  if (!z.uuid().safeParse(lettingId).success)
    throw new UserFacingError('We couldn’t find that home.');
  const details = typed ? readLandlords(typed) : null;
  await withOrg(member.organisationId, async (tx) => {
    await lockHomeIn(tx, lettingId);
    const home = await answeringHomeIn(tx, lettingId);
    if (!home || home.from.owner) throw new UserFacingError('We couldn’t find that home.');
    await assertMayActOn(tx, member, lettingId, 'any');
    if (home.answering !== 'on' || !home.mayWrite) {
      throw new UserFacingError('Switch Gaff on for this home first.');
    }
    if (home.offered) throw new UserFacingError('Somebody has already been chosen.');
    if (details) await setOwnersIn(tx, member, lettingId, details);
    const owners = await ownersIn(tx, lettingId);
    if (owners.length === 0) throw new UserFacingError('Enter their name.', 'name');
    const applied = (await householdsIn(tx, lettingId, 'applied', now)).length;
    if (applied === 0) throw new UserFacingError('Nobody is applying just now.');
    const askedAt = await askedAtIn(tx, lettingId);
    await tx.update(lettings).set({ landlordAskedAt: now }).where(eq(lettings.id, lettingId));
    await sendLandlordLettersIn(tx, home, applied, askedAt && !details ? 'more' : 'first');
    await recordEvent(tx, {
      organisationId: member.organisationId,
      lettingId,
      actor: { type: 'person', userId: member.userId },
      type: 'landlord.asked',
      subject: { type: 'letting', id: lettingId },
      data: { landlords: owners.length, applied },
    });
  });
}

/** Who owns the home, from now on. Somebody taken off it has no page to choose from any more. */
export async function setOwnersIn(
  tx: Tx,
  member: Member,
  lettingId: string,
  details: readonly LandlordDetails[],
): Promise<void> {
  const { organisationId } = member;
  const ids: string[] = [];
  for (const { name, email } of details) {
    const [known] = await tx
      .select({ id: landlords.id })
      .from(landlords)
      .where(sql`lower(${landlords.email}) = ${email.toLowerCase()}`)
      .orderBy(asc(landlords.createdAt))
      .limit(1);
    if (known) await tx.update(landlords).set({ name }).where(eq(landlords.id, known.id));
    const id =
      known?.id ??
      (
        await tx
          .insert(landlords)
          .values({ organisationId, name, email })
          .returning({ id: landlords.id })
      )[0]!.id;
    if (!ids.includes(id)) ids.push(id);
    await recordEvent(tx, {
      organisationId,
      lettingId,
      actor: { type: 'person', userId: member.userId },
      type: 'letting.landlord_added',
      subject: { type: 'letting', id: lettingId },
      data: { updated: known !== undefined },
    });
  }
  await tx
    .delete(homeLandlords)
    .where(and(eq(homeLandlords.lettingId, lettingId), notInArray(homeLandlords.landlordId, ids)));
  for (const landlordId of ids) {
    await tx
      .insert(homeLandlords)
      .values({ organisationId, lettingId, landlordId, createdAt: sql`clock_timestamp()` })
      .onConflictDoNothing();
  }
  await tx.update(lettings).set({ landlordId: ids[0]! }).where(eq(lettings.id, lettingId));
}
