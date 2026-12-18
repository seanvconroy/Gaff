import { eq } from 'drizzle-orm';
import { db, withOrg, withPerson } from '@/db/client';
import { users } from '@/db/schema';
import { newLettingSchema } from '@/domain/lettings/new-letting';
import { env } from '@/lib/env';
import { ensureOwnHomes, type SignedInPerson } from '@/server/accounts/contexts';
import { findMember, type Member } from '@/server/auth/member';
import { keepIdentityIn, keptIdentityIn } from '@/server/identity/kept';
import { createLetting } from '@/server/lettings/create-letting';
import { startTakingEnquiries } from '@/server/lettings/go-live';
import { setHomePoint } from '@/server/lettings/location';
import { addPhoto, setPhotoKind } from '@/server/lettings/photos';
import { lettingDetailIn } from '@/server/lettings/queries';
import { recordRentCheck } from '@/server/lettings/rent-check';
import { setLettingDetails } from '@/server/lettings/set-criteria';
import { retireAgencyListings } from './retire-agency-listings';
import { seedListers, type SeedHome, type SeedLister } from './seed-homes';
import { seedFloorPlan, seedPhoto, type SeedPhoto } from './seed-photos';
import { daysFrom, keepFresh, seededLettingOf, topUpViewings } from './seed-upkeep';

/**
 * BA-4: the test copy's private landlords and individual homes. Each landlord confirms their
 * identity and lists their own homes through the same steps as a signed-in person.
 *
 * Safe to run on every deploy. Finish interrupted setup, keep testers' changes and leave
 * closed lettings closed. Daily upkeep keeps live homes available between deploys.
 */

export interface SeedReport {
  listers: { created: number; existing: number; skipped: number };
  homes: { added: number; existing: number; finished: number; closed: number; notLive: number };
  agencyListingsRetired: number;
  photosAdded: number;
  pinsPlaced: number;
  viewingTimesAdded: number;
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

type Seeded = { member: Member; created: boolean } | null;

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

/** Adds these photos to a home, in order. */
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

/** Seeds the test copy. Never runs in production. */
export async function seedTestCopy(now: Date = new Date()): Promise<SeedReport> {
  if (env().GAFF_ENV === 'production') throw new Error('The seed never runs in production');
  const report: SeedReport = {
    listers: { created: 0, existing: 0, skipped: 0 },
    homes: { added: 0, existing: 0, finished: 0, closed: 0, notLive: 0 },
    agencyListingsRetired: 0,
    photosAdded: 0,
    pinsPlaced: 0,
    viewingTimesAdded: 0,
  };
  for (const lister of seedListers) {
    const seeded = await seedPrivateLandlord(lister, now);
    if (!seeded) {
      report.listers.skipped += 1;
      continue;
    }
    report.listers[seeded.created ? 'created' : 'existing'] += 1;
    for (const home of lister.homes) await seedHome(seeded.member, lister, home, now, report);
  }
  report.agencyListingsRetired = await retireAgencyListings();
  return report;
}
