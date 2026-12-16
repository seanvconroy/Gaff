import { and, desc, eq, gt, inArray } from 'drizzle-orm';
import { db, withOrg } from '@/db/client';
import {
  developments,
  lettings,
  memberships,
  organisations,
  users,
  viewingSessions,
} from '@/db/schema';
import { viewingSessionSchema, type ViewingSession } from '@/domain/viewings/viewing-session';
import { env } from '@/lib/env';
import { irishToday } from '@/lib/format';
import { findMember, type Member } from '@/server/auth/member';
import { confirmStillAvailable } from '@/server/lettings/freshness';
import { addViewingSession } from '@/server/lettings/viewing-sessions';
import { seedListers, type SeedHome, type SeedLister } from './seed-homes';

/**
 * BA-4, M49 (BA-13): looking after the test copy's made-up homes once they're there. Their
 * listers are made-up people, so nobody answers "Still available?" for them or adds viewing
 * times: left alone, every one of them steps back from Gaff's pages 17 days after the last
 * deploy. So this runs at each deploy (as the last step of the seed) and once a day between
 * deploys (the `test_copy_upkeep` job), and counts as each lister saying their homes are still
 * available and keeping viewing times ahead.
 *
 * It only looks after what the seed made: it makes no person, organisation or home, puts nothing
 * live and makes no decision (src/server/dev/seed.ts does those, at a deploy). A home a tester
 * closed stays closed, and a tester's own homes are theirs to confirm. It never runs in
 * production.
 */

/** Two sessions ahead is enough; with fewer, each run adds the next two. */
const VIEWING_SESSIONS_AHEAD = 2;

export interface UpkeepReport {
  /** Live seeded homes looked after. */
  homes: number;
  /** Of those, the ones that had stepped back and are on Gaff's pages again. */
  cameBack: number;
  viewingTimesAdded: number;
}

/** Whether the daily upkeep runs here: on the test copy alone (GAFF_ENV=staging). */
export function upkeepRuns(gaffEnv: string | undefined): boolean {
  return gaffEnv === 'staging';
}

export function daysFrom(now: Date, days: number): string {
  return irishToday(new Date(now.getTime() + days * 86_400_000));
}

/** Two viewing times in the next week: an evening of slots, and a late-morning group viewing. */
function viewingTimes(now: Date): ViewingSession[] {
  const schema = viewingSessionSchema(now);
  return [
    schema.parse({
      date: daysFrom(now, 3),
      start: '18:00',
      end: '19:00',
      kind: 'slots',
      slotMinutes: '15',
    }),
    schema.parse({
      date: daysFrom(now, 6),
      start: '11:00',
      end: '12:00',
      kind: 'group',
      capacity: '8',
    }),
  ];
}

/** Keeps viewing times ahead: with fewer than two sessions to come, the next two are added. */
export async function topUpViewings(member: Member, lettingId: string, now: Date): Promise<number> {
  const ahead = await withOrg(member.organisationId, (tx) =>
    tx
      .select({ id: viewingSessions.id })
      .from(viewingSessions)
      .where(and(eq(viewingSessions.lettingId, lettingId), gt(viewingSessions.startsAt, now))),
  );
  if (ahead.length >= VIEWING_SESSIONS_AHEAD) return 0;
  let added = 0;
  for (const session of viewingTimes(now)) {
    try {
      await addViewingSession(member, lettingId, session);
      added += 1;
    } catch {
      // A time a tester added overlaps it; theirs stays.
    }
  }
  return added;
}

/** The lister's letting for a seeded home, by its address: the newest, if there are several. */
export async function seededLettingOf(member: Member, home: SeedHome): Promise<string | null> {
  const [row] = await withOrg(member.organisationId, (tx) =>
    tx
      .select({ id: lettings.id })
      .from(lettings)
      .where(
        and(
          eq(lettings.organisationId, member.organisationId),
          eq(lettings.addressLine1, home.letting.addressLine1!),
        ),
      )
      .orderBy(desc(lettings.createdAt))
      .limit(1),
  );
  return row?.id ?? null;
}

/**
 * M49 (BA-13): each run counts as its lister saying the home is still available, so a seeded
 * home never steps back from Gaff's pages because nobody confirmed it. A home that stepped back
 * anyway comes back through the product's own use case, so what waited is answered; otherwise
 * only the date moves, and the run adds no event. Says whether a live home was kept, and whether
 * it had stepped back.
 */
export async function keepFresh(
  member: Member,
  lettingId: string,
  now: Date,
): Promise<{ live: boolean; cameBack: boolean }> {
  const [row] = await withOrg(member.organisationId, (tx) =>
    tx
      .select({ status: lettings.status, staleAt: lettings.staleAt })
      .from(lettings)
      .where(eq(lettings.id, lettingId)),
  );
  if (row?.status !== 'live') return { live: false, cameBack: false };
  if (row.staleAt) {
    await confirmStillAvailable(member, lettingId, now);
    return { live: true, cameBack: true };
  }
  await withOrg(member.organisationId, (tx) =>
    tx.update(lettings).set({ confirmedAvailableAt: now }).where(eq(lettings.id, lettingId)),
  );
  return { live: true, cameBack: false };
}

/** BA-15: the homes of the lister's seeded developments, known by each development's name. */
async function seededDevelopmentHomes(member: Member, lister: SeedLister): Promise<string[]> {
  const names = (lister.developments ?? []).map((development) => development.name);
  if (names.length === 0) return [];
  const rows = await withOrg(member.organisationId, (tx) =>
    tx
      .select({ id: lettings.id })
      .from(lettings)
      .innerJoin(developments, eq(developments.id, lettings.developmentId))
      .where(
        and(eq(lettings.organisationId, member.organisationId), inArray(developments.name, names)),
      ),
  );
  return rows.map((row) => row.id);
}

/** A made-up lister as the seed left them, or null where the seed hasn't made them. */
async function seededMember(lister: SeedLister): Promise<Member | null> {
  const [found] = await db()
    .select({ userId: users.id, organisationId: organisations.id })
    .from(users)
    .innerJoin(memberships, eq(memberships.userId, users.id))
    .innerJoin(organisations, eq(organisations.id, memberships.organisationId))
    .where(
      and(
        eq(users.email, lister.person.email),
        lister.kind === 'agency'
          ? and(
              eq(organisations.kind, 'agency'),
              eq(organisations.psraLicenceNumber, lister.licenceNumber!),
            )
          : eq(organisations.kind, 'private_landlord'),
      ),
    )
    .limit(1);
  return found ? findMember(found.userId, found.organisationId) : null;
}

/**
 * The test copy's daily upkeep: every live seeded home is confirmed still available by its
 * made-up lister, comes back if it had stepped back, and has viewing times ahead. Safe to run
 * any number of times. Never runs in production.
 */
export async function keepSeededHomes(now: Date = new Date()): Promise<UpkeepReport> {
  if (env().GAFF_ENV === 'production') throw new Error('The seed never runs in production');
  const report: UpkeepReport = { homes: 0, cameBack: 0, viewingTimesAdded: 0 };
  for (const lister of seedListers) {
    const member = await seededMember(lister);
    if (!member) continue;
    const lettingIds: string[] = [];
    for (const home of lister.homes) {
      const lettingId = await seededLettingOf(member, home);
      if (lettingId) lettingIds.push(lettingId);
    }
    // BA-15: and the homes of its made-up developments.
    lettingIds.push(...(await seededDevelopmentHomes(member, lister)));
    for (const lettingId of lettingIds) {
      const kept = await keepFresh(member, lettingId, now);
      if (!kept.live) continue;
      report.homes += 1;
      if (kept.cameBack) report.cameBack += 1;
      report.viewingTimesAdded += await topUpViewings(member, lettingId, now);
    }
  }
  return report;
}
