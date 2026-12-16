import { and, asc, eq, inArray, isNull } from 'drizzle-orm';
import { registerSource } from '@/adapters/register';
import { db, withOrg, withPerson } from '@/db/client';
import {
  developments,
  lettings,
  memberships,
  organisations,
  psraRegister,
  unitTypes,
  users,
} from '@/db/schema';
import { unitTypeRentSchema, unitTypeSchema } from '@/domain/developments/development';
import { newLettingSchema } from '@/domain/lettings/new-letting';
import { env } from '@/lib/env';
import { claimAgency, findRegisterEntryByLicence } from '@/server/accounts/agencies';
import { ensureOwnHomes, type SignedInPerson } from '@/server/accounts/contexts';
import { confirmAgency } from '@/server/accounts/staff';
import { findMember, type Member } from '@/server/auth/member';
import {
  addUnitType,
  changeDevelopment,
  changeUnitType,
  createDevelopment,
  makeHomesOfType,
  putTypeLive,
  reachDevelopmentStep,
  recordTypeRentCheck,
  setTypeDetails,
  sharedPhotos,
} from '@/server/developments/developments';
import type { Staff } from '@/server/auth/staff';
import { keepIdentityIn, keptIdentityIn } from '@/server/identity/kept';
import { createLetting } from '@/server/lettings/create-letting';
import { startTakingEnquiries } from '@/server/lettings/go-live';
import { setHomePoint } from '@/server/lettings/location';
import { addPhoto, setPhotoKind } from '@/server/lettings/photos';
import { lettingDetailIn } from '@/server/lettings/queries';
import { recordRentCheck } from '@/server/lettings/rent-check';
import { setLettingDetails } from '@/server/lettings/set-criteria';
import { setListerLogo } from '@/server/organisations/logo';
import { setListerPhone } from '@/server/organisations/phone';
import { refreshRegister } from '@/server/register/refresh';
import {
  seedListers,
  type SeedDevelopment,
  type SeedHome,
  type SeedLister,
  type SeedType,
} from './seed-homes';
import { seedFloorPlan, seedLogo, seedPhoto, type SeedPhoto } from './seed-photos';
import { daysFrom, keepFresh, seededLettingOf, topUpViewings } from './seed-upkeep';

/**
 * BA-4: the test copy's made-up agencies, private landlord and homes, so it is useful the moment
 * it opens: homes to search, find on the map and ask to view, and lettings to run. Everything is
 * made through the product's own use cases, so every row and event is what the product itself
 * would write: the agencies are found on the (made-up) sample register and claimed by their
 * first admin, then confirmed; the private landlord confirms it's them; each home is added, given
 * its letting details, photos (through the photo pipeline), pin, rent check and viewing times,
 * and put live by its lister's decision.
 *
 * Safe to run on every deploy. It adds what is missing and changes nothing a tester made: a
 * seeded home that's there is only finished if an earlier run stopped part way, a photo or pin a
 * tester added stays, and a closed letting stays closed. A live home gets viewing times, so there
 * are always some ahead, and the photos its list gained since it was made (the list only grows
 * at its end; one a tester took away comes back at the next deploy). Agencies get their number
 * and logo if they have none, and their developments (BA-15) are made the way an agency makes
 * one, type by type. Between deploys, the daily upkeep
 * (./seed-upkeep.ts) keeps the homes it made available. It never runs in production.
 */

/**
 * Who confirms the made-up agencies: Gaff's team, as the seed stands in for it on the test copy.
 * A made-up address, never on STAFF_EMAILS, so this person can't open Gaff's own pages.
 */
const SEED_TEAM = { name: 'Gaff test team', email: 'seed@team.gaff.test' };

export interface SeedReport {
  listers: { created: number; existing: number; skipped: number };
  homes: { added: number; existing: number; finished: number; closed: number; notLive: number };
  /** BA-15: developments made, and the homes made in them (also counted in `homes.added`). */
  developments: { created: number; existing: number; homes: number };
  photosAdded: number;
  pinsPlaced: number;
  viewingTimesAdded: number;
  registerLoaded: boolean;
}

/** Whether this build should seed: the test copy's production deployment only (not previews). */
export function shouldSeed(source: Record<string, string | undefined>): boolean {
  if (source.GAFF_ENV !== 'staging') return false;
  return source.VERCEL !== '1' || source.VERCEL_ENV === 'production';
}

/** A person as Gaff's sign-in makes them: signed in once, with their email confirmed. */
async function personFor(person: { name: string; email: string }): Promise<SignedInPerson> {
  const [existing] = await db().select().from(users).where(eq(users.email, person.email));
  if (existing) {
    return {
      id: existing.id,
      name: existing.name,
      email: existing.email,
      emailVerified: existing.emailVerified,
    };
  }
  const made = { id: crypto.randomUUID(), ...person, emailVerified: true };
  await db().insert(users).values(made);
  return made;
}

/**
 * The seed acting as Gaff's team, to confirm its own made-up agencies (UX-AG-4). This is the
 * one place a Staff is made other than `staffFrom()`, and it never runs in production.
 */
async function seedTeam(): Promise<Staff> {
  const person = await personFor(SEED_TEAM);
  return { userId: person.id } as Staff;
}

async function registerHas(licenceNumbers: string[]): Promise<boolean> {
  const rows = await db()
    .select({ licenceNumber: psraRegister.licenceNumber })
    .from(psraRegister)
    .where(
      and(inArray(psraRegister.licenceNumber, licenceNumbers), isNull(psraRegister.removedAt)),
    );
  return rows.length === new Set(licenceNumbers).size;
}

/**
 * The made-up agencies are on the made-up sample register. A new database has no copy of it
 * until the daily job's first refresh, so the seed runs that refresh itself, as the job would.
 * A register from the PSRA's own download never holds them, and is never refreshed here.
 */
async function ensureRegister(): Promise<boolean> {
  const licences = seedListers.flatMap((lister) => lister.licenceNumber ?? []);
  if (await registerHas(licences)) return false;
  const source = registerSource();
  if (source.name !== 'sample') return false;
  await refreshRegister(source);
  return true;
}

type Seeded = { member: Member; created: boolean } | null;

/**
 * UX-AG-1 to UX-AG-4: the agency's first admin finds it on the register, says "Yes, that's us",
 * and Gaff's team confirms it. An agency someone else already holds on Gaff is left alone.
 */
async function seedAgency(lister: SeedLister, team: Staff): Promise<Seeded> {
  const found = await findRegisterEntryByLicence(lister.licenceNumber!);
  if (!found.ok) return null;
  const person = await personFor(lister.person);
  const [own] = await db()
    .select({ id: organisations.id, confirmedAt: organisations.confirmedAt })
    .from(memberships)
    .innerJoin(organisations, eq(organisations.id, memberships.organisationId))
    .where(
      and(eq(memberships.userId, person.id), eq(organisations.psraRegisterEntryId, found.entry.id)),
    );
  let organisationId = own?.id ?? null;
  const created = !organisationId;
  if (!organisationId) {
    const claimed = await claimAgency(person, found.entry.id);
    if (claimed.result !== 'created') return null;
    organisationId = claimed.organisationId;
  }
  if (!own?.confirmedAt) {
    try {
      await confirmAgency(team, organisationId);
    } catch {
      // Another agency on Gaff holds the licence now: this one stays as a tester left it.
      return null;
    }
  }
  const member = await findMember(person.id, organisationId);
  return member ? { member, created } : null;
}

/**
 * UX-AC-7, UX-TS-2 (Q47): a private landlord's own homes, and their identity, confirmed once as
 * a passed check leaves it: the name and the date on their own profile, the date on their homes.
 */
async function seedPrivateLandlord(lister: SeedLister, now: Date): Promise<Seeded> {
  const person = await personFor(lister.person);
  const { organisationId, created } = await ensureOwnHomes(person);
  await withPerson(person.id, async (tx) => {
    if (await keptIdentityIn(tx, person.id)) return;
    await keepIdentityIn(tx, person.id, { verifiedName: person.name, verifiedAt: now }, 'go_live');
  });
  const member = await findMember(person.id, organisationId);
  return member ? { member, created } : null;
}

/** Adds these photos to a home, a development or a type, in order. */
async function addPhotos(
  member: Member,
  homeId: string,
  lister: SeedLister,
  photos: readonly SeedPhoto[],
) {
  let added = 0;
  for (const photo of photos) {
    const result = await addPhoto(member, homeId, await seedPhoto(photo, lister.framing));
    if (!result.ok) throw new Error(`A seed photo was refused: ${result.problem}`);
    added += 1;
  }
  return added;
}

/** M44: the lister's floor plan, added as a picture and marked as a plan, as a lister does. */
async function addFloorPlan(member: Member, homeId: string, lister: SeedLister) {
  const result = await addPhoto(member, homeId, await seedFloorPlan(lister.framing));
  if (!result.ok) throw new Error(`A seed floor plan was refused: ${result.problem}`);
  await setPhotoKind(member, homeId, result.photo.id, 'floor_plan');
  return 1;
}

/**
 * A seeded home's pictures, brought up to the seed's list: the photos it hasn't yet (the list
 * only ever grows at its end, so a home an earlier seed made gets the later ones), and its
 * floor plan. A picture a tester added stays, and counts: a home with pictures enough gets none.
 */
async function topUpPhotos(
  member: Member,
  lettingId: string,
  lister: SeedLister,
  home: SeedHome,
  existing: { photos: number; floorPlans: number },
) {
  let added = await addPhotos(member, lettingId, lister, home.photos.slice(existing.photos));
  if (home.floorPlan && existing.floorPlans === 0) {
    added += await addFloorPlan(member, lettingId, lister);
  }
  return added;
}

/**
 * Q43, Q87: an agency's office number and its logo, as its admin would give them. One a tester
 * gave stays.
 */
async function seedListerDetails(member: Member, lister: SeedLister): Promise<void> {
  const [organisation] = await withOrg(member.organisationId, (tx) =>
    tx
      .select({ phone: organisations.phone, logoKey: organisations.logoKey })
      .from(organisations)
      .where(eq(organisations.id, member.organisationId)),
  );
  if (!organisation) return;
  if (lister.phone && !organisation.phone) await setListerPhone(member, lister.phone);
  if (lister.logo && !organisation.logoKey) {
    const set = await setListerLogo(member, await seedLogo(lister.logo));
    if (!set.ok) throw new Error(`A seed logo was refused: ${set.problem}`);
  }
}

function lettingFor(home: SeedHome, now: Date) {
  return newLettingSchema(now).parse({
    addressLine2: '',
    availableFrom: daysFrom(now, 21),
    photosUrl: '',
    daftUrl: '',
    myhomeUrl: '',
    landlordName: '',
    landlordEmail: '',
    description: home.description,
    ...home.letting,
  });
}

/**
 * Takes a seeded home as far as live, doing only what isn't done yet: the letting details, the
 * photos, the pin, the rent check, viewing times and the decision to go live. A home that is
 * already live gets only viewing times; a closed one, nothing.
 */
async function seedHome(
  member: Member,
  lister: SeedLister,
  home: SeedHome,
  now: Date,
  report: SeedReport,
): Promise<void> {
  let lettingId = await seededLettingOf(member, home);
  const isNew = !lettingId;
  if (!lettingId) {
    lettingId = (await createLetting(member, lettingFor(home, now))).lettingId;
    report.homes.added += 1;
  } else {
    report.homes.existing += 1;
  }
  const detail = await withOrg(member.organisationId, (tx) => lettingDetailIn(tx, lettingId));
  if (!detail) throw new Error('A seeded letting went missing');
  const { letting } = detail;
  if (letting.status === 'let' || letting.status === 'withdrawn') {
    report.homes.closed += 1;
    return;
  }
  report.photosAdded += await topUpPhotos(member, lettingId, lister, home, {
    photos: detail.photos.length,
    floorPlans: detail.floorPlans.length,
  });
  if (letting.stage === 'setup') {
    if (!isNew) report.homes.finished += 1;
    if (!detail.setup.criteriaSet) {
      await setLettingDetails(member, lettingId, {
        criteria: home.criteria,
        noSmokingIndoors: home.noSmokingIndoors,
      });
    }
    if (letting.pointSource === null) {
      const pinned = await setHomePoint(member, lettingId, home.point, now);
      if (!pinned.ok) throw new Error('A seed pin was refused');
      report.pinsPlaced += 1;
    }
    if (!detail.setup.rentCheckDone) {
      await recordRentCheck(member, lettingId, { lastLet: 'never' });
    }
  }
  report.viewingTimesAdded += await topUpViewings(member, lettingId, now);
  if (letting.stage === 'setup' && (await startTakingEnquiries(member, lettingId)) !== 'live') {
    report.homes.notLive += 1;
  }
  await keepFresh(member, lettingId, now);
}

/** The lister's development of this name, if the seed has made it. */
export async function seededDevelopmentOf(
  member: Member,
  development: SeedDevelopment,
): Promise<string | null> {
  const [row] = await withOrg(member.organisationId, (tx) =>
    tx
      .select({ id: developments.id })
      .from(developments)
      .where(
        and(
          eq(developments.organisationId, member.organisationId),
          eq(developments.name, development.name),
        ),
      )
      .orderBy(asc(developments.createdAt))
      .limit(1),
  );
  return row?.id ?? null;
}

/**
 * BA-15: one type of home in a development, taken as far as live through the type's own steps:
 * its rooms, its rent and how many, its photos and floor plan, each home with its number, the
 * letting details and rent check given once, and the decision to put them live. Each step does
 * only what isn't done: a home that's there isn't made again, and one already live is left.
 */
async function seedType(
  member: Member,
  lister: SeedLister,
  developmentId: string,
  type: SeedType,
  now: Date,
  report: SeedReport,
): Promise<void> {
  const input = unitTypeSchema().parse(type.type);
  const [found] = await withOrg(member.organisationId, (tx) =>
    tx
      .select({ id: unitTypes.id })
      .from(unitTypes)
      .where(and(eq(unitTypes.developmentId, developmentId), eq(unitTypes.name, input.name))),
  );
  let typeId = found?.id;
  if (!typeId) {
    typeId = (await addUnitType(member, developmentId, input)).id;
    await changeUnitType(
      member,
      typeId,
      'rent',
      unitTypeRentSchema().parse({ rent: type.rent, count: String(type.homes.length) }),
    );
    report.photosAdded += await addPhotos(member, typeId, lister, type.photos);
    if (type.floorPlan) report.photosAdded += await addFloorPlan(member, typeId, lister);
  }
  const made = await withOrg(member.organisationId, (tx) =>
    tx
      .select({ id: lettings.id, unitLabel: lettings.unitLabel, stage: lettings.stage })
      .from(lettings)
      .where(eq(lettings.unitTypeId, typeId)),
  );
  const labels = new Set(made.map((home) => home.unitLabel));
  const rows = type.homes
    .filter((home) => !labels.has(home.unitLabel))
    .map((home) => ({
      unitLabel: home.unitLabel,
      floor: home.floor,
      availableFrom: daysFrom(now, home.freeInDays),
    }));
  let lettingIds = made.map((home) => home.id);
  if (rows.length > 0) {
    const added = await makeHomesOfType(member, typeId, rows);
    lettingIds = [...lettingIds, ...added.lettingIds];
    report.homes.added += rows.length;
    report.developments.homes += rows.length;
  }
  report.homes.existing += made.length;
  // Only homes still being set up are set up, so a second run changes nothing and logs nothing.
  const settingUp = rows.length > 0 || made.some((home) => home.stage === 'setup');
  if (settingUp) {
    await setTypeDetails(member, typeId, {
      criteria: type.criteria,
      noSmokingIndoors: type.noSmokingIndoors,
    });
    await recordTypeRentCheck(member, typeId, { lastLet: 'never' });
  }
  for (const lettingId of lettingIds) {
    report.viewingTimesAdded += await topUpViewings(member, lettingId, now);
  }
  if (settingUp) {
    const outcome = await putTypeLive(member, typeId);
    report.homes.notLive += outcome.held + outcome.notReady;
  }
  for (const lettingId of lettingIds) await keepFresh(member, lettingId, now);
}

/**
 * BA-15 (M32 to M35): a made-up development, added as an agency adds one: its name, its address,
 * its pin, what its homes share, its photos, then each type.
 */
async function seedDevelopment(
  member: Member,
  lister: SeedLister,
  development: SeedDevelopment,
  now: Date,
  report: SeedReport,
): Promise<void> {
  let id = await seededDevelopmentOf(member, development);
  if (!id) {
    id = (await createDevelopment(member, { name: development.name })).id;
    await changeDevelopment(member, id, 'address', development.address);
    const pinned = await setHomePoint(member, id, development.point, now);
    if (!pinned.ok) throw new Error('A seed pin was refused');
    report.pinsPlaced += 1;
    await changeDevelopment(member, id, 'facts', {
      parking: development.parking,
      description: development.description,
    });
    report.developments.created += 1;
  } else {
    report.developments.existing += 1;
  }
  const photos = await sharedPhotos(member, { developmentId: id });
  if (photos.length === 0) {
    report.photosAdded += await addPhotos(member, id, lister, development.photos);
  }
  await reachDevelopmentStep(member, id, 'types');
  for (const type of development.types) await seedType(member, lister, id, type, now, report);
}

/** Seeds the test copy. Never runs in production. */
export async function seedTestCopy(now: Date = new Date()): Promise<SeedReport> {
  if (env().GAFF_ENV === 'production') throw new Error('The seed never runs in production');
  const report: SeedReport = {
    listers: { created: 0, existing: 0, skipped: 0 },
    homes: { added: 0, existing: 0, finished: 0, closed: 0, notLive: 0 },
    developments: { created: 0, existing: 0, homes: 0 },
    photosAdded: 0,
    pinsPlaced: 0,
    viewingTimesAdded: 0,
    registerLoaded: await ensureRegister(),
  };
  const team = await seedTeam();
  for (const lister of seedListers) {
    const seeded =
      lister.kind === 'agency'
        ? await seedAgency(lister, team)
        : await seedPrivateLandlord(lister, now);
    if (!seeded) {
      report.listers.skipped += 1;
      continue;
    }
    report.listers[seeded.created ? 'created' : 'existing'] += 1;
    await seedListerDetails(seeded.member, lister);
    for (const home of lister.homes) await seedHome(seeded.member, lister, home, now, report);
    for (const development of lister.developments ?? []) {
      await seedDevelopment(seeded.member, lister, development, now, report);
    }
  }
  return report;
}
