import { and, asc, eq, inArray, isNotNull, isNull } from 'drizzle-orm';
import type { Tx } from '@/db/client';
import { applications, householdMembers } from '@/db/schema';
import { toldLine } from '@/domain/enquiries/told';
import { householdName } from '@/domain/applying/applying';
import { irishToday } from '@/lib/format';

/** Who the home is offered to now, if it is. */
export async function offeredIn(tx: Tx, lettingId: string): Promise<string | null> {
  const [offered] = await tx
    .select({ id: applications.id })
    .from(applications)
    .where(and(eq(applications.lettingId, lettingId), eq(applications.status, 'offered')));
  return offered?.id ?? null;
}

/** A household as whoever chooses sees it: names, what they told us, and their own words. */
export interface HouseholdShown {
  id: string;
  /** "Ana and Luís". */
  name: string;
  fullNames: string[];
  /** "2 people · 15 March · two years". */
  told: string | null;
  words: string | null;
}

/** The households applying, or the one offered the home, in the order they applied. */
export async function householdsIn(
  tx: Tx,
  lettingId: string,
  status: 'applied' | 'offered',
  now = new Date(),
): Promise<HouseholdShown[]> {
  const rows = await tx
    .select({
      id: applications.id,
      fullName: applications.fullName,
      answers: applications.answers,
      words: applications.words,
    })
    .from(applications)
    .where(
      and(
        eq(applications.lettingId, lettingId),
        eq(applications.status, status),
        isNull(applications.personalDataDeletedAt),
      ),
    )
    .orderBy(asc(applications.appliedAt), asc(applications.createdAt));
  const others =
    rows.length > 0
      ? await othersIn(
          tx,
          rows.map((row) => row.id),
        )
      : [];
  return rows.map((row) => {
    const fullNames = [
      row.fullName,
      ...others.filter((each) => each.applicationId === row.id).map((each) => each.fullName),
    ];
    return {
      id: row.id,
      name: householdName(fullNames),
      fullNames,
      told: toldLine(row.answers, irishToday(now)),
      words: row.words,
    };
  });
}

const othersIn = (tx: Tx, ids: string[]) =>
  tx
    .select({ applicationId: householdMembers.applicationId, fullName: householdMembers.fullName })
    .from(householdMembers)
    .where(and(inArray(householdMembers.applicationId, ids), isNull(householdMembers.removedAt)))
    .orderBy(asc(householdMembers.createdAt), asc(householdMembers.id));

/** Somebody with an enquiry of their own who has been added to another person's application. */
interface Added {
  /** Their own enquiry. */
  applicationId: string;
  memberId: string;
  /** Who added them. */
  by: string;
  /** The household they were added to, and whether it's been offered the home. */
  householdId: string;
  isOffered: boolean;
  /** They're in that household, and hear as part of it. */
  isIn: boolean;
  /** Nobody has answered: their own enquiry stands until they say yes. */
  isAsked: boolean;
}

/** With an enquiry that could still come to something, which nobody else can end for them. */
const IN_THE_RUNNING = ['enquired', 'invited', 'waitlisted', 'booked', 'attended', 'applied'];

/** By the address both gave. One they said yes to comes first, then the one that was offered. */
export async function addedElsewhereIn(tx: Tx, lettingId: string): Promise<Added[]> {
  const members = await tx
    .select({
      memberId: householdMembers.id,
      email: householdMembers.emailNormalised,
      joinedAt: householdMembers.joinedAt,
      householdId: applications.id,
      by: applications.fullName,
      status: applications.status,
    })
    .from(householdMembers)
    .innerJoin(applications, eq(applications.id, householdMembers.applicationId))
    .where(
      and(
        eq(applications.lettingId, lettingId),
        isNotNull(applications.appliedAt),
        inArray(applications.status, ['applied', 'offered', 'not_chosen']),
        isNull(householdMembers.removedAt),
        isNull(householdMembers.personalDataDeletedAt),
      ),
    )
    .orderBy(asc(householdMembers.createdAt), asc(householdMembers.id));
  if (members.length === 0) return [];
  const own = await tx
    .select({
      id: applications.id,
      email: applications.emailNormalised,
      status: applications.status,
    })
    .from(applications)
    .where(
      and(
        eq(applications.lettingId, lettingId),
        inArray(
          applications.emailNormalised,
          members.map((each) => each.email),
        ),
      ),
    );
  return own
    .flatMap(({ id, email, status }) =>
      members
        .filter((each) => each.email === email)
        .map((each) => {
          const isOffered = each.status === 'offered';
          const isRunning = IN_THE_RUNNING.includes(status);
          return {
            applicationId: id,
            memberId: each.memberId,
            by: each.by,
            householdId: each.householdId,
            isOffered,
            isIn: each.joinedAt !== null || isOffered || !isRunning,
            isAsked: each.joinedAt === null && isRunning && each.status === 'applied',
            order: each.joinedAt ? 0 : isOffered ? 1 : 2,
          };
        }),
    )
    .sort((a, b) => a.order - b.order)
    .map(({ order: _, ...each }) => each);
}

/** Whoever is in somebody else's application now, by their own. They hear as part of it, once. */
export async function joinedIn(tx: Tx, lettingId: string): Promise<Map<string, string>> {
  const joined = new Map<string, string>();
  for (const each of await addedElsewhereIn(tx, lettingId)) {
    if (each.isIn && !joined.has(each.applicationId)) {
      joined.set(each.applicationId, each.memberId);
    }
  }
  return joined;
}
