import { readMoreFacts } from '@/domain/lettings/more-facts';
import { and, count, eq, gt, inArray } from 'drizzle-orm';
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { db, withOrg, withSystem } from '@/db/client';
import {
  decisions,
  events,
  lettingPhotos,
  lettings,
  memberships,
  organisations,
  users,
  viewingSessions,
} from '@/db/schema';
import { goLiveNeeds } from '@/domain/lettings/setup';
import { placedPoint } from '@/domain/map/pin';
import { resetEnvForTests } from '@/lib/env';
import { checkListing } from '@/server/trust/checks';
import { findMember, type Member } from '@/server/auth/member';
import { photoStore } from '@/adapters/photos';
import { publicDevelopmentPage } from '@/server/developments/public';
import { publicHomePage, publicHomesForSearch } from '@/server/homes/public-homes';
import { goLiveGateFor, isShownOnGaff } from '@/server/lettings/go-live';
import { setHomePoint } from '@/server/lettings/location';
import { addPhoto } from '@/server/lettings/photos';
import { getLetting } from '@/server/lettings/queries';
import { seedTestCopy } from '@/server/dev/seed';
import { keepSeededHomes } from '@/server/dev/seed-upkeep';
import { sweepFreshness } from '@/server/lettings/freshness';
import { seedListers } from '@/server/dev/seed-homes';
import { developments as developmentsTable } from '@/db/schema';
import { aPng } from '../fixtures/photos';
import { aRegisterEntry } from './helpers';

/**
 * BA-4: the test copy's seed, against the real database. The seeded homes are taken off Gaff
 * afterwards, so other tests' searches of Dublin, Galway and Cork see only their own homes.
 */

const emails = seedListers.map((lister) => lister.person.email);
const singles = seedListers.flatMap((lister) => lister.homes);
const seedDevelopments = seedListers.flatMap((lister) => lister.developments ?? []);
const developmentHomes = seedDevelopments.flatMap((d) => d.types.flatMap((type) => type.homes));
/** Every home the seed makes: on their own, and in developments (BA-15). */
const HOMES = singles.length + developmentHomes.length;
/** Every picture the seed adds: homes', floor plans, developments' and their types'. */
const PICTURES =
  singles.reduce((n, home) => n + home.photos.length + (home.floorPlan ? 1 : 0), 0) +
  seedDevelopments.reduce(
    (n, development) =>
      n +
      development.photos.length +
      development.types.reduce((t, type) => t + type.photos.length + (type.floorPlan ? 1 : 0), 0),
    0,
  );

async function seededMembers(): Promise<Member[]> {
  const rows = await db()
    .select({ userId: users.id, organisationId: memberships.organisationId })
    .from(users)
    .innerJoin(memberships, eq(memberships.userId, users.id))
    .where(inArray(users.email, emails));
  const members = await Promise.all(rows.map((r) => findMember(r.userId, r.organisationId)));
  return members.filter((m): m is Member => m !== null);
}

/** Every row the seed writes for its listers, counted, so a second run can be compared. */
async function footprint() {
  const orgIds = (await seededMembers()).map((m) => m.organisationId);
  if (orgIds.length === 0) return null;
  return withSystem(async (tx) => {
    const tally = async (table: typeof lettings | typeof lettingPhotos | typeof viewingSessions) =>
      (await tx.select({ n: count() }).from(table).where(inArray(table.organisationId, orgIds)))[0]!
        .n;
    const [ev] = await tx
      .select({ n: count() })
      .from(events)
      .where(inArray(events.organisationId, orgIds));
    const [dec] = await tx
      .select({ n: count() })
      .from(decisions)
      .where(inArray(decisions.organisationId, orgIds));
    return {
      organisations: orgIds.length,
      lettings: await tally(lettings),
      photos: await tally(lettingPhotos),
      sessions: await tally(viewingSessions),
      events: ev!.n,
      decisions: dec!.n,
    };
  });
}

async function seededLettingIds(): Promise<string[]> {
  const ids: string[] = [];
  for (const member of await seededMembers()) {
    const rows = await withOrg(member.organisationId, (tx) =>
      tx
        .select({ id: lettings.id })
        .from(lettings)
        .where(eq(lettings.organisationId, member.organisationId)),
    );
    ids.push(...rows.map((r) => r.id));
  }
  return ids;
}

beforeAll(async () => {
  // The sample register's two agencies, as the daily job's first refresh leaves them. The seed
  // refreshes the register itself only when they're missing, which would touch other tests'.
  await aRegisterEntry({
    licenceNumber: '001239',
    registeredName: 'Liffey Quay Estates Limited',
    tradingName: 'Liffey Quay',
    county: 'Dublin',
  });
  await aRegisterEntry({
    licenceNumber: '001236',
    registeredName: 'Corrib Homes Limited',
    county: 'Galway',
  });
});

afterAll(async () => {
  const ids = await seededLettingIds();
  if (ids.length === 0) return;
  await withSystem((tx) =>
    tx.update(lettings).set({ status: 'withdrawn' }).where(inArray(lettings.id, ids)),
  );
});

describe('BA-4: the test copy’s seed', () => {
  it('BA-4: never runs in production, and writes nothing there', async () => {
    // A production deployment's settings: real providers only (made-up values).
    const production = {
      GAFF_ENV: 'production',
      DEV_TOOLS: '0',
      CRON_SECRET: 'a-cron-secret-of-sixteen-or-more',
      DATA_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString('base64'),
      EMAIL_PROVIDER: 'resend',
      RESEND_API_KEY: 're_made_up',
      RESEND_WEBHOOK_SECRET: 'whsec_made_up',
      SMS_PROVIDER: 'sinch',
      SINCH_SERVICE_PLAN_ID: 'made-up',
      SINCH_API_TOKEN: 'made-up',
      SINCH_FROM: 'Gaff',
      AI_PROVIDER: 'bedrock',
      ANTHROPIC_API_KEY: '',
      IDENTITY_PROVIDER: 'none',
      DOCUMENT_STORE: 'supabase',
      PSRA_REGISTER_SOURCE: 'url',
      PSRA_REGISTER_URL: 'https://register.example.ie/register.csv',
      ADDRESS_SEARCH: 'off',
      PHOTO_STORE: 'supabase',
      SUPABASE_URL: 'https://made-up.supabase.example',
      SUPABASE_SERVICE_ROLE_KEY: 'made-up',
      TEST_EMAIL_RECIPIENTS: '',
      TEST_STAFF_EMAILS: '',
    };
    for (const [name, value] of Object.entries(production)) vi.stubEnv(name, value);
    resetEnvForTests();
    try {
      await expect(seedTestCopy()).rejects.toThrow('The seed never runs in production');
    } finally {
      vi.unstubAllEnvs();
      resetEnvForTests();
    }
    expect(await db().select().from(users).where(inArray(users.email, emails))).toEqual([]);
  });

  it('BA-4: the daily upkeep makes nothing where the seed hasn’t run', async () => {
    expect(await keepSeededHomes()).toEqual({ homes: 0, cameBack: 0, viewingTimesAdded: 0 });
    expect(await db().select().from(users).where(inArray(users.email, emails))).toEqual([]);
  });

  it('BA-4, BA-15: seeds two confirmed agencies and a verified landlord, with nine homes and two developments, all live', async () => {
    const report = await seedTestCopy();
    expect(HOMES).toBe(22);
    expect(report).toMatchObject({
      listers: { created: 3, existing: 0, skipped: 0 },
      homes: { added: HOMES, existing: 0, finished: 0, closed: 0, notLive: 0 },
      developments: { created: 2, existing: 0, homes: developmentHomes.length },
      // A pin for each home on its own, and one for each development, which its homes share.
      pinsPlaced: singles.length + seedDevelopments.length,
      viewingTimesAdded: HOMES * 2,
      registerLoaded: false,
    });
    expect(report.photosAdded).toBe(PICTURES);

    const members = await seededMembers();
    expect(members.map((m) => m.organisationKind).sort()).toEqual([
      'agency',
      'agency',
      'private_landlord',
    ]);
    const orgs = await db()
      .select()
      .from(organisations)
      .where(
        inArray(
          organisations.id,
          members.map((m) => m.organisationId),
        ),
      );
    for (const org of orgs) {
      if (org.kind === 'agency') {
        expect(org.confirmedAt, org.name).not.toBeNull();
        expect(['001236', '001239']).toContain(org.psraLicenceNumber);
        // Q43, UX-LS-16: its office number, and its logo, made through the logo pipeline.
        expect(org.phone, org.name).toMatch(/^020 91/);
        expect(org.logoKey, org.name).not.toBeNull();
        expect((await photoStore().get(org.logoKey!))?.contentType).toBe('image/png');
      } else {
        expect(org.identityVerifiedAt).not.toBeNull();
        expect(org.phone).toBeNull();
        expect(org.logoKey).toBeNull();
      }
    }
  }, 120_000);

  it('BA-4: leaves every seeded home passing the checks a real go-live passes', async () => {
    const shown = new Map((await publicHomesForSearch()).map((home) => [home.home.ref, home]));
    let homes = 0;
    for (const member of await seededMembers()) {
      const { gate } = await goLiveGateFor(member);
      expect(gate).toEqual({ open: true });
      const lister = seedListers.find((l) =>
        member.organisationKind === 'private_landlord'
          ? l.kind === 'private_landlord'
          : l.kind === 'agency',
      )!;
      const rows = await withOrg(member.organisationId, (tx) =>
        tx
          .select({ id: lettings.id, developmentId: lettings.developmentId })
          .from(lettings)
          .where(eq(lettings.organisationId, member.organisationId)),
      );
      for (const { id, developmentId } of rows) {
        homes += 1;
        const detail = (await getLetting(member, id))!;
        const address = detail.letting.addressLine1;
        expect(detail.letting.status, address).toBe('live');
        expect(
          goLiveNeeds({ ...detail.letting, rentCheckDone: detail.setup.rentCheckDone, gate }),
        ).toEqual([]);
        expect(detail.setup.criteriaSet, address).toBe(true);
        expect(isShownOnGaff(detail), address).toBe(true);
        // BA-10 (M29, M48): every check a home passes as it goes public, honestly: not held, and
        // clear when it's looked at again in full.
        expect(detail.letting.hiddenAt, address).toBeNull();
        expect(
          await checkListing({
            organisationId: member.organisationId,
            lettingId: id,
            part: 'all',
          }),
          address,
        ).toEqual({ outcome: 'clear' });
        // UX-LS-12: photos enough to fill the page's grid of five.
        expect(detail.photos.length, address).toBeGreaterThanOrEqual(5);
        if (!developmentId) {
          // BA-14: what renters ask is in the further facts now (floor, heating and the rest),
          // with the free-text facts beside them: more than three in all, and four or more.
          const more = Object.keys(readMoreFacts(detail.letting.moreFacts)).length;
          expect(more, address).toBeGreaterThanOrEqual(4);
          expect(detail.facts.length + more, address).toBeGreaterThan(3);
        }
        expect(placedPoint(detail.letting), address).not.toBeNull();
        expect(
          detail.sessions.filter((s) => s.startsAt > new Date()).length,
          address,
        ).toBeGreaterThanOrEqual(2);
        // Put live by its own member's decision (rule 1), with its event.
        const [decision] = await withOrg(member.organisationId, (tx) =>
          tx
            .select()
            .from(decisions)
            .where(and(eq(decisions.lettingId, id), eq(decisions.kind, 'confirm_setup'))),
        );
        expect(decision?.decidedBy, address).toBe(member.userId);
        // On Gaff: found by search, with a pin, and a public page with its photos.
        const ref = detail.letting.publicRef;
        expect(shown.get(ref)?.point, address).not.toBeNull();
        const page = await publicHomePage(ref);
        expect(page?.state, address).toBe('live');
        if (page?.state === 'live') {
          expect(page.home.photos.length).toBeGreaterThanOrEqual(5);
          // UX-LS-15: the page's map, with the home at its pin or, a landlord's, near it.
          expect(page.where, address).not.toBeNull();
          expect(page.where!.approximate).toBe(member.organisationKind === 'private_landlord');
          // UX-LS-16: an agency's logo beside its homes; never a person's.
          expect(page.home.logo === null).toBe(member.organisationKind === 'private_landlord');
        }
        expect(lister).toBeDefined();
      }
      // The pin is where the lister put it, in the area its address names (M126).
      const pinned = await withOrg(member.organisationId, (tx) =>
        tx
          .select({ data: events.data })
          .from(events)
          .where(
            and(
              eq(events.organisationId, member.organisationId),
              eq(events.type, 'letting.point_set'),
            ),
          ),
      );
      // A development's homes share their development's pin, placed once.
      expect(pinned.map((e) => (e.data as { check: string }).check)).toEqual(
        rows.filter((row) => !row.developmentId).map(() => 'inside'),
      );
    }
    expect(homes).toBe(HOMES);
  });

  it('BA-15, UX-LS-17: each development has its page, with its types, their photos, its pin and its agency', async () => {
    const rows = await withSystem((tx) =>
      tx
        .select({ name: developmentsTable.name, ref: developmentsTable.publicRef })
        .from(developmentsTable)
        .where(
          inArray(
            developmentsTable.name,
            seedDevelopments.map((d) => d.name),
          ),
        ),
    );
    expect(rows.map((row) => row.name).sort()).toEqual(seedDevelopments.map((d) => d.name).sort());
    for (const row of rows) {
      const seeded = seedDevelopments.find((d) => d.name === row.name)!;
      const page = (await publicDevelopmentPage(row.ref))!;
      expect(page.types.map((type) => type.name)).toEqual(seeded.types.map((t) => t.type.name));
      expect(page.free).toBe(seeded.types.reduce((n, type) => n + type.homes.length, 0));
      expect(page.point).not.toBeNull();
      expect(page.logo).not.toBeNull();
      expect(page.phone).toMatch(/^020 91/);
      expect(page.photos).toHaveLength(
        seeded.photos.length + seeded.types.reduce((n, type) => n + type.photos.length, 0),
      );
      for (const type of page.types) expect(type.photo, type.name).not.toBeNull();
    }
  });

  it('BA-4: runs again without changing anything', async () => {
    const before = await footprint();
    const report = await seedTestCopy();
    expect(report).toEqual({
      listers: { created: 0, existing: 3, skipped: 0 },
      homes: { added: 0, existing: HOMES, finished: 0, closed: 0, notLive: 0 },
      developments: { created: 0, existing: 2, homes: 0 },
      photosAdded: 0,
      pinsPlaced: 0,
      viewingTimesAdded: 0,
      registerLoaded: false,
    });
    expect(await footprint()).toEqual(before);
  });

  it('BA-4: keeps what a tester changed, and tops up viewing times later on', async () => {
    const [agency] = (await seededMembers()).filter((m) => m.organisationKind === 'agency');
    const [first, second] = await withOrg(agency!.organisationId, (tx) =>
      tx
        .select({ id: lettings.id })
        .from(lettings)
        .where(eq(lettings.organisationId, agency!.organisationId))
        .orderBy(lettings.createdAt),
    );
    // A tester adds a photo and moves a pin on one home, and closes another.
    const photosBefore = (await getLetting(agency!, first!.id))!.photos.length;
    expect((await addPhoto(agency!, first!.id, aPng([90, 140, 200]))).ok).toBe(true);
    const moved = { lat: 53.3251, lng: -6.2551 };
    expect((await setHomePoint(agency!, first!.id, moved)).ok).toBe(true);
    await withOrg(agency!.organisationId, (tx) =>
      tx.update(lettings).set({ status: 'withdrawn' }).where(eq(lettings.id, second!.id)),
    );

    // Ten days on, the next deploy.
    const later = new Date(Date.now() + 10 * 86_400_000);
    const report = await seedTestCopy(later);
    expect(report.homes).toMatchObject({ added: 0, closed: 1 });
    expect(report.photosAdded).toBe(0);
    expect(report.pinsPlaced).toBe(0);
    // Every live home had none ahead of then, so each gets two more.
    expect(report.viewingTimesAdded).toBe((HOMES - 1) * 2);

    const detail = (await getLetting(agency!, first!.id))!;
    expect(detail.photos).toHaveLength(photosBefore + 1);
    expect(placedPoint(detail.letting)).toEqual(moved);
    expect((await getLetting(agency!, second!.id))!.letting.status).toBe('withdrawn');
    const ahead = await withOrg(agency!.organisationId, (tx) =>
      tx
        .select({ id: viewingSessions.id })
        .from(viewingSessions)
        .where(and(eq(viewingSessions.lettingId, first!.id), gt(viewingSessions.startsAt, later))),
    );
    expect(ahead).toHaveLength(2);
  }, 60_000);

  it('M49 (BA-13): each run counts as its listers saying every home is still available', async () => {
    const members = await seededMembers();
    const [agency] = members.filter((m) => m.organisationKind === 'agency');
    const [live] = await withOrg(agency!.organisationId, (tx) =>
      tx
        .select({ id: lettings.id, ref: lettings.publicRef })
        .from(lettings)
        .where(
          and(eq(lettings.organisationId, agency!.organisationId), eq(lettings.status, 'live')),
        )
        .limit(1),
    );
    // A home that stepped back while the test copy sat undeployed.
    await withOrg(agency!.organisationId, (tx) =>
      tx.update(lettings).set({ staleAt: new Date() }).where(eq(lettings.id, live!.id)),
    );
    expect(await publicHomePage(live!.ref)).toBeNull();
    // Forty days on, the next deploy: every home is confirmed, and that one is back.
    const later = new Date(Date.now() + 40 * 86_400_000);
    await seedTestCopy(later);
    expect(await publicHomePage(live!.ref)).not.toBeNull();
    for (const member of members) {
      expect(
        await sweepFreshness(new Date(later.getTime() + 86_400_000), member.organisationId),
      ).toEqual({
        asked: 0,
        steppedBack: 0,
      });
    }
  }, 60_000);

  it('BA-4, M49: between deploys, the daily upkeep keeps every seeded home on Gaff', async () => {
    const members = await seededMembers();
    const [agency] = members.filter((m) => m.organisationKind === 'agency');
    const live = await withSystem((tx) =>
      tx
        .select({ id: lettings.id, ref: lettings.publicRef, org: lettings.organisationId })
        .from(lettings)
        .where(
          and(
            inArray(
              lettings.organisationId,
              members.map((m) => m.organisationId),
            ),
            eq(lettings.status, 'live'),
          ),
        ),
    );
    // One home was closed by a tester, earlier in this file.
    expect(live).toHaveLength(HOMES - 1);
    // Three weeks with no deploy: nobody answered for the made-up listers, and one stepped back.
    const stale = live.find((home) => home.org === agency!.organisationId)!;
    await withSystem((tx) =>
      tx.update(lettings).set({ staleAt: new Date() }).where(eq(lettings.id, stale.id)),
    );
    expect(await publicHomePage(stale.ref)).toBeNull();
    const before = (await footprint())!;

    const day = new Date(Date.now() + 70 * 86_400_000);
    expect(await keepSeededHomes(day)).toEqual({
      homes: HOMES - 1,
      cameBack: 1,
      viewingTimesAdded: (HOMES - 1) * 2,
    });
    expect(await publicHomePage(stale.ref)).not.toBeNull();
    const shown = new Set((await publicHomesForSearch()).map((home) => home.home.ref));
    for (const home of live) expect(shown.has(home.ref), home.ref).toBe(true);

    // It looks after what's there: no organisation, home, photo or decision is made (rule 1),
    // and the closed home stays closed.
    const after = (await footprint())!;
    expect(after).toMatchObject({
      organisations: before.organisations,
      lettings: before.lettings,
      photos: before.photos,
      decisions: before.decisions,
      sessions: before.sessions + (HOMES - 1) * 2,
    });
    // A second run that day adds nothing, and writes no event.
    expect(await keepSeededHomes(day)).toEqual({
      homes: HOMES - 1,
      cameBack: 0,
      viewingTimesAdded: 0,
    });
    expect((await footprint())!.events).toBe(after.events);
    // Run each day, the freshness sweep never has anyone to ask.
    for (const member of members) {
      expect(
        await sweepFreshness(new Date(day.getTime() + 86_400_000), member.organisationId),
      ).toEqual({ asked: 0, steppedBack: 0 });
    }
  }, 60_000);
});
