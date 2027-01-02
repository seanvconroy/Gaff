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

/**
 * People who asked about a home themselves and are in somebody else's application for it, by the
 * address both gave. They hear as part of that household, once.
 */
export async function joinedIn(tx: Tx, lettingId: string): Promise<Map<string, string>> {
  const members = await tx
    .select({
      memberId: householdMembers.id,
      email: householdMembers.emailNormalised,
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
    );
  if (members.length === 0) return new Map();
  const own = await tx
    .select({ id: applications.id, email: applications.emailNormalised })
    .from(applications)
    .where(
      and(
        eq(applications.lettingId, lettingId),
        // Someone who has applied for themselves too is heard as themselves until they join up.
        isNull(applications.appliedAt),
        inArray(
          applications.emailNormalised,
          members.map((each) => each.email),
        ),
      ),
    );
  return new Map(
    own.map(({ id, email }) => [id, members.find((each) => each.email === email)!.memberId]),
  );
}
