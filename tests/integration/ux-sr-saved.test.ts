import { eq, sql } from 'drizzle-orm';
import { describe, expect, it } from 'vitest';
import { db, withOrg, withPerson, withSystem } from '@/db/client';
import {
  devOutbox,
  events,
  lettings,
  profileEvents,
  renterProfiles,
  savedHomes,
  savedSearches,
} from '@/db/schema';
import { deleteProfile, profileForDownload, sweepProfiles } from '@/server/accounts/delete-profile';
import { findConfirmation, grantConfirmation } from '@/server/auth/confirm';
import { addPhoto } from '@/server/lettings/photos';
import { addViewingSession } from '@/server/lettings/viewing-sessions';
import { viewingSessionSchema } from '@/domain/viewings/viewing-session';
import { irishToday } from '@/lib/format';
import { sendSearchAlerts } from '@/server/saved/alerts';
import { sendSavedSearchEmail } from '@/server/saved/emails';
import { removeSavedHome, saveHome, savedHomeRefs, savedHomesOf } from '@/server/saved/homes';
import {
  changeSavedSearch,
  keepsSearch,
  linkFindsSearch,
  openKeptSearch,
  removeSavedSearch,
  saveSearchFor,
  savedSearchesOf,
  setSearchFrequency,
  stopAlerts,
} from '@/server/saved/searches';
import { ALERT_GROUP_SECONDS, MAX_HOMES_PER_ALERT, nextDailySend } from '@/domain/saved/saved';
import { setOnGaff } from '@/server/lettings/go-live';
import { changeAskingRent } from '@/server/lettings/rent-check';
import { daysFromToday } from '../fixtures/lettings';
import { aPng } from '../fixtures/photos';
import {
  aLiveLetting,
  createTestMember,
  createTestPerson,
  databaseError,
  type Member,
  queuedJobs,
} from './helpers';

const DAY = 86_400_000;

/** A live home on Gaff, with a photo, in a town no other test uses. */
async function aHomeOnGaff(member: Member, facts: Record<string, string> = {}) {
  const { lettingId } = await aLiveLetting(member, {
    addressLine1: '3 Quay Street',
    area: 'Westport',
    county: 'Mayo',
    eircode: '',
    ...facts,
  });
  await addPhoto(member, lettingId, aPng([36, 99, 168]));
  const [row] = await withOrg(member.organisationId, (tx) =>
    tx.select({ ref: lettings.publicRef }).from(lettings).where(eq(lettings.id, lettingId)),
  );
  return { lettingId, ref: row!.ref };
}

const WESTPORT = { where: ['westport'], beds: 2, maxRent: 2000 };

/** The email jobs queued since `before`, as the worker would run them. */
async function sendQueuedEmails(): Promise<void> {
  for (const payload of await queuedJobs('send_saved_search_email')) {
    await sendSavedSearchEmail(payload);
  }
  await db().execute(sql`
    delete from graphile_worker._private_jobs j using graphile_worker._private_tasks t
    where t.id = j.task_id and t.identifier = 'send_saved_search_email'`);
}

/** The times the queued jobs of a task will run. */
async function queuedJobRuns(task: string): Promise<Date[]> {
  const { rows } = await db().execute<{ run_at: string | Date }>(sql`
    select j.run_at from graphile_worker._private_jobs j
    join graphile_worker._private_tasks t on t.id = j.task_id
    where t.identifier = ${task}`);
  return rows.map((row) => new Date(row.run_at));
}

async function clearJobs(task: string): Promise<void> {
  await db().execute(sql`
    delete from graphile_worker._private_jobs j using graphile_worker._private_tasks t
    where t.id = j.task_id and t.identifier = ${task}`);
}

/** A home's record, to compare before and after something that must add nothing to it. */
const recordOf = (member: Member, lettingId: string) =>
  withOrg(member.organisationId, (tx) =>
    tx
      .select()
      .from(events)
      .where(eq(events.lettingId, lettingId))
      // In the order they were written: without one, the database may give them either way.
      .orderBy(events.id),
  );

const mailTo = (address: string) =>
  db()
    .select()
    .from(devOutbox)
    .where(eq(devOutbox.toAddress, address))
    // In the order they were sent: without one, the database may give them either way.
    .orderBy(devOutbox.createdAt);

const tokenIn = (text: string) => /\/alerts\/([A-Za-z0-9_-]{43})\/stop/.exec(text)?.[1] ?? '';

describe('UX-AC-5, UX-MT-14: saved homes and searches are the person’s own', () => {
  it.each(['saved_homes', 'saved_searches'])(
    'ADR-0016: %s is protected by row-level security, for the person alone',
    async (table) => {
      const { rows } = await db().execute<{
        enabled: boolean;
        forced: boolean;
        policy: string;
        using: string;
      }>(sql`
        select c.relrowsecurity as enabled, c.relforcerowsecurity as forced,
          p.policyname as policy, p.qual as using
        from pg_class c join pg_namespace n on n.oid = c.relnamespace
        left join pg_policies p on p.tablename = c.relname and p.schemaname = n.nspname
        where n.nspname = 'public' and c.relname = ${table}`);
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({ enabled: true, forced: true, policy: 'person_only' });
      expect(rows[0]!.using).toContain('app.person_id');
      expect(rows[0]!.using).not.toContain('app.org_id');
      const { rows: columns } = await db().execute<{ column: string }>(sql`
        select column_name as column from information_schema.columns
        where table_schema = 'public' and table_name = ${table}`);
      expect(columns.map((row) => row.column)).not.toContain('organisation_id');
    },
  );

  it('UX-AC-5, UX-MT-14: no operator’s path can read who saved a home or a search, not even the home’s lister', async () => {
    const lister = await createTestMember();
    const { ref } = await aHomeOnGaff(lister);
    const renter = await createTestPerson();
    expect(await saveHome(renter.id, ref)).toBe(true);
    expect((await saveSearchFor(renter.id, WESTPORT)).ok).toBe(true);
    for (const organisationId of [
      lister.organisationId,
      (await createTestMember()).organisationId,
    ]) {
      const seen = await withOrg(organisationId, async (tx) => ({
        homes: await tx.select().from(savedHomes),
        asked: await tx.select().from(savedHomes).where(eq(savedHomes.homeRef, ref)),
        searches: await tx.select().from(savedSearches),
      }));
      expect(seen).toEqual({ homes: [], asked: [], searches: [] });
    }
    // A query with no scope at all: nothing.
    expect(await db().select().from(savedHomes)).toEqual([]);
    expect(await db().select().from(savedSearches)).toEqual([]);
    // Nor can an operator write one.
    expect(
      await databaseError(
        withOrg(lister.organisationId, (tx) =>
          tx.insert(savedHomes).values({ userId: renter.id, homeRef: ref }),
        ),
      ),
    ).toMatch(/row-level security/);
  });

  it('UX-AC-5: one person’s path reads their own, and nobody else’s', async () => {
    const lister = await createTestMember();
    const { ref } = await aHomeOnGaff(lister);
    const first = await createTestPerson();
    const second = await createTestPerson();
    await saveHome(first.id, ref);
    await saveHome(second.id, ref);
    await saveSearchFor(first.id, WESTPORT);
    await saveSearchFor(second.id, WESTPORT);
    const seen = await withPerson(first.id, async (tx) => ({
      homes: await tx.select({ userId: savedHomes.userId }).from(savedHomes),
      searches: await tx.select({ userId: savedSearches.userId }).from(savedSearches),
    }));
    expect(seen).toEqual({ homes: [{ userId: first.id }], searches: [{ userId: first.id }] });
  });

  it('UX-MT-14: the lister’s record says nothing about a home being saved', async () => {
    const lister = await createTestMember();
    const { lettingId, ref } = await aHomeOnGaff(lister);
    const before = await recordOf(lister, lettingId);
    await saveHome((await createTestPerson()).id, ref);
    const after = await recordOf(lister, lettingId);
    expect(after).toEqual(before);
  });
});

describe('Saved: the heart', () => {
  it('saves a live home by its public reference, once, and makes them a renter', async () => {
    const lister = await createTestMember();
    const { lettingId, ref } = await aHomeOnGaff(lister);
    const renter = await createTestPerson();
    expect(await saveHome(renter.id, ref)).toBe(true);
    expect(await saveHome(renter.id, ref)).toBe(true);
    expect(await savedHomeRefs(renter.id)).toEqual([ref]);
    const rows = await withSystem((tx) =>
      tx.select().from(savedHomes).where(eq(savedHomes.userId, renter.id)),
    );
    // Never the letting's own ID.
    expect(JSON.stringify(rows)).not.toContain(lettingId);
    const record = await withPerson(renter.id, (tx) =>
      tx.select().from(profileEvents).where(eq(profileEvents.userId, renter.id)),
    );
    expect(record.filter((row) => row.type === 'profile.home_saved')).toHaveLength(1);
    expect(record.find((row) => row.type === 'profile.home_saved')!.data).toEqual({});
    const [profile] = await withPerson(renter.id, (tx) =>
      tx.select().from(renterProfiles).where(eq(renterProfiles.userId, renter.id)),
    );
    expect(profile).toBeDefined();
  });

  it('keeps the same home when the letting is edited', async () => {
    const lister = await createTestMember();
    const { lettingId, ref } = await aHomeOnGaff(lister);
    const renter = await createTestPerson();
    await saveHome(renter.id, ref);
    await withSystem((tx) =>
      tx
        .update(lettings)
        .set({ monthlyRentCents: 179_000, addressLine1: '3A Quay Street' })
        .where(eq(lettings.id, lettingId)),
    );
    const [saved] = await savedHomesOf(renter.id);
    expect(saved?.state).toBe('live');
    if (saved?.state === 'live') {
      expect(saved.home.home.addressLine1).toBe('3A Quay Street');
      expect(saved.home.home.monthlyRentCents).toBe(179_000);
    }
  });

  it('refuses anything but a live home’s reference', async () => {
    const lister = await createTestMember();
    const { lettingId } = await aHomeOnGaff(lister);
    const renter = await createTestPerson();
    expect(await saveHome(renter.id, lettingId)).toBe(false);
    expect(await saveHome(renter.id, 'ffffffffffff')).toBe(false);
    expect(await savedHomeRefs(renter.id)).toEqual([]);
  });

  it('a let home stays on Saved, marked, until it is removed', async () => {
    const lister = await createTestMember();
    const { lettingId, ref } = await aHomeOnGaff(lister);
    const renter = await createTestPerson();
    await saveHome(renter.id, ref);
    await withSystem((tx) =>
      tx
        .update(lettings)
        .set({ status: 'let', letAt: new Date() })
        .where(eq(lettings.id, lettingId)),
    );
    const [saved] = await savedHomesOf(renter.id);
    expect(saved).toMatchObject({
      ref,
      state: 'let',
      title: expect.stringContaining('3 Quay Street'),
      changes: [{ kind: 'let' }],
    });
    await removeSavedHome(renter.id, ref);
    expect(await savedHomesOf(renter.id)).toEqual([]);
    // A home taken off Gaff altogether is marked as gone.
    const other = await aHomeOnGaff(lister, { addressLine1: '9 Quay Street' });
    await saveHome(renter.id, other.ref);
    await withSystem((tx) =>
      tx.update(lettings).set({ onGaff: false }).where(eq(lettings.id, other.lettingId)),
    );
    expect(await savedHomesOf(renter.id)).toEqual([{ ref: other.ref, state: 'gone', changes: [] }]);
  });

  it('M85: Saved says what changed since it was saved: a lower rent, new viewing times', async () => {
    const lister = await createTestMember();
    const { lettingId, ref } = await aHomeOnGaff(lister, { addressLine1: '5 Quay Street' });
    const renter = await createTestPerson();
    await saveHome(renter.id, ref);
    const [saved] = await withPerson(renter.id, (tx) =>
      tx.select().from(savedHomes).where(eq(savedHomes.userId, renter.id)),
    );
    expect(saved!.rentCentsWhenSaved).toBeGreaterThan(0);
    expect((await savedHomesOf(renter.id))[0]!.changes).toEqual([]);
    // A rise isn't news a renter asked for.
    await changeAskingRent(lister, lettingId, saved!.rentCentsWhenSaved! + 10_000);
    expect((await savedHomesOf(renter.id))[0]!.changes).toEqual([]);
    await changeAskingRent(lister, lettingId, saved!.rentCentsWhenSaved! - 10_000);
    await addViewingSession(
      lister,
      lettingId,
      viewingSessionSchema(new Date()).parse({
        date: irishToday(new Date(Date.now() + 3 * DAY)),
        start: '18:00',
        end: '19:00',
        kind: 'group',
        capacity: '6',
      }),
    );
    expect((await savedHomesOf(renter.id))[0]!.changes).toEqual([
      {
        kind: 'rent_down',
        fromCents: saved!.rentCentsWhenSaved!,
        toCents: saved!.rentCentsWhenSaved! - 10_000,
      },
      { kind: 'new_viewings' },
    ]);
    // Nothing is emailed about it.
    expect(await mailTo(renter.email)).toHaveLength(0);
  });
});

describe('UX-SR-10, Q83: saving a search', () => {
  it('UX-MT-13: the chips are kept on the profile, never the sentence; the same search twice is one', async () => {
    const renter = await createTestPerson();
    expect(await saveSearchFor(renter.id, { ...WESTPORT, q: 'two bed, I’m a nurse' })).toEqual({
      ok: true,
      kind: 'saved',
    });
    expect(await saveSearchFor(renter.id, WESTPORT)).toEqual({ ok: true, kind: 'already' });
    const searches = await savedSearchesOf(renter.id);
    expect(searches.map((s) => s.filters)).toEqual([WESTPORT]);
    expect(searches[0]!.frequency).toBe('instant');
    expect(await keepsSearch(renter.id, WESTPORT)).toBe(true);
    const [row] = await withPerson(renter.id, (tx) =>
      tx.select().from(savedSearches).where(eq(savedSearches.userId, renter.id)),
    );
    expect(JSON.stringify(row)).not.toContain('nurse');
    const record = await withPerson(renter.id, (tx) =>
      tx.select().from(profileEvents).where(eq(profileEvents.userId, renter.id)),
    );
    expect(record.map((event) => event.type)).toContain('profile.search_saved');
    // Saving a search makes them a renter.
    const [profile] = await withPerson(renter.id, (tx) =>
      tx.select().from(renterProfiles).where(eq(renterProfiles.userId, renter.id)),
    );
    expect(profile).toBeDefined();
  });

  it('UX-SR-10: a search with no chips is not kept', async () => {
    const renter = await createTestPerson();
    expect(await saveSearchFor(renter.id, {})).toEqual({ ok: false, reason: 'nothing_to_keep' });
  });

  it('Q83: a saved search always has a person: there is no saving with an email address alone', async () => {
    expect(
      await databaseError(
        db().execute(sql`
          insert into saved_searches (filters, search_key, token_hash, token_sealed)
          values ('{}'::jsonb, 'where=westport', 'x', 'x')`),
      ),
    ).not.toBeNull();
  });
});

describe('UX-SR-10, UX-MT-16: the alert', () => {
  it('UX-SR-10: a new home that fits goes out once, in one email; running the job again sends nothing', async () => {
    const renter = await createTestPerson();
    await saveSearchFor(renter.id, WESTPORT);
    const lister = await createTestMember();
    const { ref } = await aHomeOnGaff(lister, { addressLine1: '21 Bridge Street' });
    // Close isn't fit: too dear, so not sent.
    const dear = await aHomeOnGaff(lister, { addressLine1: '23 Bridge Street' });
    await withSystem((tx) =>
      tx.update(lettings).set({ monthlyRentCents: 240_000 }).where(eq(lettings.id, dear.lettingId)),
    );

    await sendSearchAlerts('instant');
    await sendSearchAlerts('instant');
    await sendQueuedEmails();
    const mail = await mailTo(renter.email);
    expect(mail).toHaveLength(1);
    expect(mail[0]!.subject).toBe('New: 2-bed apartment in Westport, €1,850 a month');
    // Q85: an alert names a home by where it is, never by its address: its page tells it apart.
    expect(mail[0]!.text).toContain('Westport, Co. Mayo · Available');
    expect(mail[0]!.text).not.toContain('Bridge Street');
    expect(mail[0]!.text).toContain(`/homes/${ref}`);
    expect(mail[0]!.text).not.toContain(`/homes/${dear.ref}`);
    // Q83: "Manage alerts" is Saved; "Unsubscribe" needs no sign-in.
    expect(mail[0]!.text).toContain('Manage alerts: http://localhost:3000/saved');
    expect(mail[0]!.text).toMatch(
      /Unsubscribe: http:\/\/localhost:3000\/alerts\/[A-Za-z0-9_-]{43}\/stop/,
    );

    // The next day, each home once: the same home isn't told again.
    await sendSearchAlerts('instant', new Date(Date.now() + DAY));
    await sendQueuedEmails();
    expect(await mailTo(renter.email)).toHaveLength(1);
  });

  it('M86, Q83: daily is one email at 8am Irish time with every home listed since, each home once', async () => {
    const renter = await createTestPerson();
    await saveSearchFor(renter.id, WESTPORT, { frequency: 'daily' });
    await saveSearchFor(renter.id, { where: ['westport'] }, { frequency: 'daily' });
    const lister = await createTestMember();
    const first = await aHomeOnGaff(lister, { addressLine1: '31 Bridge Street' });
    const second = await aHomeOnGaff(lister, { addressLine1: '32 Bridge Street' });
    // As soon as they're listed, the instant run tells a daily search nothing.
    await sendSearchAlerts('instant');
    await sendQueuedEmails();
    expect(await mailTo(renter.email)).toHaveLength(0);
    const morning = nextDailySend(new Date());
    // Before 8 in Ireland, the daily run waits.
    await sendSearchAlerts('daily', new Date(morning.getTime() - 60_000));
    await sendSearchAlerts('daily', morning);
    const third = await aHomeOnGaff(lister, { addressLine1: '33 Bridge Street' });
    await sendSearchAlerts('daily', new Date(morning.getTime() + 60 * 60_000));
    await sendQueuedEmails();
    const today = await mailTo(renter.email);
    expect(today).toHaveLength(1);
    expect(today[0]!.subject).toBe('2 new homes fit your search');
    // Two searches found the first home: it is in the one email once.
    expect(today[0]!.text.split(`/homes/${first.ref}`)).toHaveLength(2);
    expect(today[0]!.text).toContain(`/homes/${second.ref}`);
    await sendSearchAlerts('daily', new Date(morning.getTime() + DAY));
    await sendQueuedEmails();
    const both = await mailTo(renter.email);
    expect(both).toHaveLength(2);
    expect(both[1]!.text).toContain(`/homes/${third.ref}`);
    expect(both[1]!.text).not.toContain(`/homes/${first.ref}`);
  });

  it('M86, M87: instantly: two homes listed together are one email, and never twice for one home', async () => {
    const renter = await createTestPerson();
    await saveSearchFor(renter.id, WESTPORT);
    const lister = await createTestMember();
    await clearJobs('instant_search_alerts');
    const before = Date.now();
    const one = await aHomeOnGaff(lister, { addressLine1: '71 Bridge Street' });
    const two = await aHomeOnGaff(lister, { addressLine1: '73 Bridge Street' });
    // Going live queued one run, a couple of minutes on, so both homes are in it.
    const runs = await queuedJobRuns('instant_search_alerts');
    expect(runs).toHaveLength(1);
    expect(runs[0]!.getTime() - before).toBeGreaterThanOrEqual(ALERT_GROUP_SECONDS * 1000 - 1000);
    expect(runs[0]!.getTime() - before).toBeLessThan(5 * 60_000);
    await sendSearchAlerts('instant');
    await sendQueuedEmails();
    const [mail, ...more] = await mailTo(renter.email);
    expect(more).toHaveLength(0);
    expect(mail!.subject).toBe('2 new homes fit your search');
    expect(mail!.text).toContain(`/homes/${one.ref}`);
    expect(mail!.text).toContain(`/homes/${two.ref}`);
    await sendSearchAlerts('instant');
    await sendQueuedEmails();
    expect(await mailTo(renter.email)).toHaveLength(1);
  });

  it('Q83: a rent that comes down to within a search is a new match, once, and says nothing of what it was', async () => {
    const lister = await createTestMember();
    const home = await aHomeOnGaff(lister, { addressLine1: '81 Bridge Street' });
    await changeAskingRent(lister, home.lettingId, 250_000);
    const renter = await createTestPerson();
    await saveSearchFor(renter.id, WESTPORT);
    await sendSearchAlerts('instant');
    await sendQueuedEmails();
    expect(await mailTo(renter.email)).toHaveLength(0);
    await clearJobs('instant_search_alerts');
    await changeAskingRent(lister, home.lettingId, 195_000);
    expect(await queuedJobRuns('instant_search_alerts')).toHaveLength(1);
    await sendSearchAlerts('instant');
    await sendQueuedEmails();
    const [mail] = await mailTo(renter.email);
    expect(mail!.subject).toBe('New: 2-bed apartment in Westport, €1,950 a month');
    expect(`${mail!.text}${mail!.html}`).not.toMatch(/2,500|rent down|down from/i);
    // Down again: still each home once.
    await changeAskingRent(lister, home.lettingId, 190_000);
    await sendSearchAlerts('instant');
    await sendQueuedEmails();
    expect(await mailTo(renter.email)).toHaveLength(1);
  });

  it('Q83: a home that already fitted a search sends nothing when its rent comes down', async () => {
    const lister = await createTestMember();
    const home = await aHomeOnGaff(lister, { addressLine1: '83 Bridge Street' });
    const renter = await createTestPerson();
    await saveSearchFor(renter.id, WESTPORT);
    await changeAskingRent(lister, home.lettingId, 170_000);
    await sendSearchAlerts('instant');
    await sendSearchAlerts('daily', nextDailySend(new Date()));
    await sendQueuedEmails();
    expect(await mailTo(renter.email)).toHaveLength(0);
  });

  it('Q74, Q75: a search kept before 16 December 2026 still reads, and still alerts, as the nearest search there is now', async () => {
    const renter = await createTestPerson();
    await saveSearchFor(renter.id, WESTPORT);
    // Its values as a search saved before the filters changed held them: one place as a word,
    // "exactly 2 bedrooms" and a most, one move-in date, a stay of "a year", furnished as yes
    // or no, a duplex, and two answers about who is moving in.
    const by = daysFromToday(45);
    const older = {
      where: 'westport',
      maxRent: 2000,
      beds: 2,
      exactBeds: true,
      maxBeds: 2,
      maxBaths: 2,
      moveIn: by,
      stay: 'year',
      furnished: true,
      type: ['duplex'],
      people: 2,
      pets: false,
    };
    const keep = (filters: object) =>
      withSystem((tx) =>
        tx
          .update(savedSearches)
          .set({ filters: filters as never })
          .where(eq(savedSearches.userId, renter.id)),
      );
    await keep(older);
    // Saved shows it in today's values: two bedrooms or more, in by the date, a lease of a
    // year at most, furnished, an apartment. "Exactly" and the most rooms are gone; how many
    // people and "no pets" ask nothing of a home, and are gone too.
    const today = {
      where: ['westport'],
      maxRent: 2000,
      beds: 2,
      moveTo: by,
      type: ['apartment'],
      furnishing: ['furnished'],
      maxLease: 12,
    };
    const searches = await savedSearchesOf(renter.id);
    expect(searches.map((search) => search.filters)).toEqual([today]);

    // The alert matches by the same reading. The fixture's home is an apartment with two
    // bedrooms, furnished and free in thirty days: it fits. Each of the others misses on one
    // point of the search as it reads now, so none of them is told.
    const lister = await createTestMember();
    const { ref } = await aHomeOnGaff(lister, { addressLine1: '31 Mill Street' });
    await aHomeOnGaff(lister, { addressLine1: '33 Mill Street', bedrooms: '1' });
    await aHomeOnGaff(lister, { addressLine1: '35 Mill Street', availableFrom: daysFromToday(60) });
    await aHomeOnGaff(lister, { addressLine1: '37 Mill Street', furnished: 'unfurnished' });
    await aHomeOnGaff(lister, { addressLine1: '38 Mill Street', propertyType: 'house' });
    const longLease = await aHomeOnGaff(lister, { addressLine1: '39 Mill Street' });
    await withSystem((tx) =>
      tx
        .update(lettings)
        .set({ criteria: { noPets: true, maxOccupants: 3, minStayMonths: 24 } })
        .where(eq(lettings.id, longLease.lettingId)),
    );

    await sendSearchAlerts('instant');
    await sendQueuedEmails();
    const mail = await mailTo(renter.email);
    expect(mail).toHaveLength(1);
    expect(mail[0]!.subject).toBe('New: 2-bed apartment in Westport, €1,850 a month');
    expect(mail[0]!.text).toContain(`/homes/${ref}`);
    expect(mail[0]!.text.match(/\/homes\//g)).toHaveLength(1);
    // The email's link back is the search in today's address, and it is said in today's words.
    expect(mail[0]!.text).toContain(
      `/?where=westport&max=2000&beds=2&type=apartment&furnishing=furnished&latest=${by}&maxlease=12`,
    );
    expect(mail[0]!.text).toContain('Westport, Co. Mayo · Up to €2,000 a month · 2+ bedrooms · ');

    // A stay kept as months (as searches saved on 15 December held it) reads the same way;
    // one of "longer" asked nothing of a home, and is gone.
    await keep({ where: ['westport'], stay: 12, maxBeds: 3 });
    expect((await savedSearchesOf(renter.id)).map((search) => search.filters)).toEqual([
      { where: ['westport'], maxLease: 12 },
    ]);
    await keep({ where: ['westport'], stay: 'longer', type: ['duplex', 'house'] });
    expect((await savedSearchesOf(renter.id)).map((search) => search.filters)).toEqual([
      { where: ['westport'], type: ['apartment', 'house'] },
    ]);
  });

  it('UX-MT-16: nothing about who was told reaches any organisation', async () => {
    const lister = await createTestMember();
    const renter = await createTestPerson();
    await saveSearchFor(renter.id, WESTPORT);
    const { lettingId } = await aHomeOnGaff(lister, { addressLine1: '61 Bridge Street' });
    const before = await recordOf(lister, lettingId);
    await sendSearchAlerts('instant');
    await sendQueuedEmails();
    const after = await recordOf(lister, lettingId);
    expect(after).toEqual(before);
  });
});

describe('UX-SR-43, Q83: "Unsubscribe", with no sign-in', () => {
  /** A renter with two searches, and the token in the alert one of them sent. */
  async function anAlert() {
    const renter = await createTestPerson();
    await saveSearchFor(renter.id, WESTPORT);
    await saveSearchFor(renter.id, { where: ['westport'] }, { frequency: 'weekly' });
    const lister = await createTestMember();
    await aHomeOnGaff(lister, { addressLine1: '101 Bridge Street' });
    await sendSearchAlerts('instant');
    await sendQueuedEmails();
    const [alert] = await mailTo(renter.email);
    return { renter, lister, alert: alert!, token: tokenIn(alert!.text) };
  }

  it('UX-SR-43: opening the link reads and stops nothing; the button sets every search of theirs to never', async () => {
    const { renter, lister, token } = await anAlert();
    // A mail filter opening the link, any number of times.
    for (let opened = 0; opened < 3; opened += 1) expect(await linkFindsSearch(token)).toBe(true);
    expect((await savedSearchesOf(renter.id)).map((s) => s.frequency)).toEqual([
      'instant',
      'weekly',
    ]);
    // The button.
    expect(await stopAlerts(token)).toEqual({ stopped: 2 });
    expect(await stopAlerts(token)).toEqual({ stopped: 0 });
    // The searches stay on Saved, and send nothing.
    expect((await savedSearchesOf(renter.id)).map((s) => s.frequency)).toEqual(['off', 'off']);
    await aHomeOnGaff(lister, { addressLine1: '103 Bridge Street' });
    await sendSearchAlerts('instant', new Date(Date.now() + DAY));
    await sendQueuedEmails();
    expect(await mailTo(renter.email)).toHaveLength(1);
    // Switched back on, on Saved.
    const [search] = await savedSearchesOf(renter.id);
    await setSearchFrequency(renter.id, search!.id, 'instant');
    await sendSearchAlerts('instant');
    await sendQueuedEmails();
    expect(await mailTo(renter.email)).toHaveLength(2);
    const record = await withPerson(renter.id, (tx) =>
      tx.select().from(profileEvents).where(eq(profileEvents.userId, renter.id)),
    );
    expect(record.map((event) => event.type)).toContain('profile.search_alerts_stopped');
  });

  it('UX-SR-43: a token that finds nothing stops nothing', async () => {
    expect(await linkFindsSearch('x'.repeat(43))).toBe(false);
    expect(await linkFindsSearch('not a token')).toBe(false);
    expect(await stopAlerts('x'.repeat(43))).toEqual({ stopped: 0 });
  });

  it('UX-SR-43: every alert carries the mail app’s own one-click unsubscribe', async () => {
    const { alert, token } = await anAlert();
    expect(alert.headers).toEqual({
      'List-Unsubscribe': `<http://localhost:3000/api/alerts/${token}/stop>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    });
  });
});

describe('UX-SR-44: a home is told however it came to be public', () => {
  it('UX-SR-44: the homes that fit as a search is saved are known to it, and never sent as news', async () => {
    const lister = await createTestMember();
    const shown = await aHomeOnGaff(lister, { addressLine1: '111 Bridge Street' });
    const renter = await createTestPerson();
    await saveSearchFor(renter.id, WESTPORT);
    const [row] = await withPerson(renter.id, (tx) =>
      tx.select().from(savedSearches).where(eq(savedSearches.userId, renter.id)),
    );
    expect(row!.knownHomeRefs).toContain(shown.ref);
    await sendSearchAlerts('instant');
    await sendQueuedEmails();
    expect(await mailTo(renter.email)).toHaveLength(0);
  });

  it('UX-SR-44: a home switched on to gaff.ie after a search was saved queues a run, and is told', async () => {
    const lister = await createTestMember();
    const home = await aHomeOnGaff(lister, { addressLine1: '113 Bridge Street' });
    await setOnGaff(lister, home.lettingId, false);
    // Saved while the home is live, and not public.
    const renter = await createTestPerson();
    await saveSearchFor(renter.id, WESTPORT);
    await clearJobs('instant_search_alerts');
    await setOnGaff(lister, home.lettingId, true);
    expect(await queuedJobRuns('instant_search_alerts')).toHaveLength(1);
    await sendSearchAlerts('instant');
    await sendQueuedEmails();
    const mail = await mailTo(renter.email);
    expect(mail).toHaveLength(1);
    expect(mail[0]!.text).toContain(`/homes/${home.ref}`);
    // Off and on again: each home once.
    await setOnGaff(lister, home.lettingId, false);
    await setOnGaff(lister, home.lettingId, true);
    await sendSearchAlerts('instant');
    await sendQueuedEmails();
    expect(await mailTo(renter.email)).toHaveLength(1);
  });
});

describe('UX-SR-46: how often a search emails', () => {
  /** The next Monday at 8am in Ireland, from now. */
  function nextMondayMorning(): Date {
    let at = nextDailySend(new Date());
    while (new Date(`${irishToday(at)}T12:00:00Z`).getUTCDay() !== 1) {
      at = nextDailySend(new Date(at.getTime() + 60_000));
    }
    return at;
  }

  it('UX-SR-46: chosen as it is saved; weekly goes on a Monday at 8am, and on no other day', async () => {
    const renter = await createTestPerson();
    await saveSearchFor(renter.id, WESTPORT, { frequency: 'weekly' });
    expect((await savedSearchesOf(renter.id))[0]!.frequency).toBe('weekly');
    const lister = await createTestMember();
    await aHomeOnGaff(lister, { addressLine1: '131 Bridge Street' });
    const monday = nextMondayMorning();
    await sendSearchAlerts('instant');
    await sendSearchAlerts('daily', monday);
    // The day before, at 8am: not a Monday.
    await sendSearchAlerts('weekly', new Date(monday.getTime() - DAY));
    // Monday, before 8.
    await sendSearchAlerts('weekly', new Date(monday.getTime() - 60_000));
    await sendQueuedEmails();
    expect(await mailTo(renter.email)).toHaveLength(0);
    await sendSearchAlerts('weekly', monday);
    await sendSearchAlerts('weekly', new Date(monday.getTime() + 60 * 60_000));
    await sendQueuedEmails();
    expect(await mailTo(renter.email)).toHaveLength(1);
  });

  it('UX-SR-46: "Never" keeps a search on Saved and sends nothing, whenever the job runs', async () => {
    const renter = await createTestPerson();
    await saveSearchFor(renter.id, WESTPORT, { frequency: 'off' });
    const lister = await createTestMember();
    await aHomeOnGaff(lister, { addressLine1: '133 Bridge Street' });
    const monday = nextMondayMorning();
    await sendSearchAlerts('instant');
    await sendSearchAlerts('daily', monday);
    await sendSearchAlerts('weekly', monday);
    await sendQueuedEmails();
    expect(await mailTo(renter.email)).toHaveLength(0);
    // UX-SR-49: Saved still says a home is new.
    expect((await savedSearchesOf(renter.id))[0]).toMatchObject({ frequency: 'off', newHomes: 1 });
    // Changed on Saved, it is told then. Someone else can't change it.
    const [search] = await savedSearchesOf(renter.id);
    await setSearchFrequency((await createTestPerson()).id, search!.id, 'instant');
    expect((await savedSearchesOf(renter.id))[0]!.frequency).toBe('off');
    await setSearchFrequency(renter.id, search!.id, 'instant');
    await sendSearchAlerts('instant');
    await sendQueuedEmails();
    expect(await mailTo(renter.email)).toHaveLength(1);
  });
});

describe('UX-SR-47, UX-SR-48: the alert as it is sent', () => {
  it('UX-SR-47, Q85: each home is a card: its photo, linked to its page, its rent, what and where it is, and when it’s available', async () => {
    const renter = await createTestPerson();
    await saveSearchFor(renter.id, WESTPORT);
    const lister = await createTestMember();
    const { ref } = await aHomeOnGaff(lister, { addressLine1: '141 Bridge Street' });
    await sendSearchAlerts('instant');
    await sendQueuedEmails();
    const [mail] = await mailTo(renter.email);
    const html = mail!.html!;
    expect(html.match(/data-email="home"/g)).toHaveLength(1);
    expect(html).toMatch(
      new RegExp(
        `<a href="http://localhost:3000/homes/${ref}"><img src="http://localhost:3000/media/homes/[^"]+/preview\\.jpg" width="560" alt="2 bed · 1 bath · Apartment, Westport, Co\\. Mayo"`,
      ),
    );
    // Q85: what its card in search says, and never its address or who lists it.
    for (const said of ['2 bed · 1 bath · Apartment', 'Westport, Co. Mayo', 'Available from ']) {
      expect(html).toContain(said);
      expect(mail!.text).toContain(said);
    }
    expect(html).toContain('€1,850<span');
    expect(mail!.text).toContain('€1,850 a month');
    expect(html).not.toContain('Bridge Street');
    expect(html.match(/data-email="button"/g)).toHaveLength(1);
  });

  it('UX-SR-48: a long list is one email: ten homes shown, the rest counted, and none sent later', async () => {
    const renter = await createTestPerson();
    await saveSearchFor(renter.id, WESTPORT);
    const lister = await createTestMember();
    const count = MAX_HOMES_PER_ALERT + 2;
    for (let i = 0; i < count; i += 1) {
      await aHomeOnGaff(lister, { addressLine1: `${200 + i} Bridge Street` });
    }
    // Every home found is told in the one run.
    await sendSearchAlerts('instant');
    const [row] = await withPerson(renter.id, (tx) =>
      tx.select().from(savedSearches).where(eq(savedSearches.userId, renter.id)),
    );
    expect(row!.toldHomeRefs).toHaveLength(count);
    await sendSearchAlerts('instant');
    await sendSearchAlerts('instant', new Date(Date.now() + DAY));
    await sendQueuedEmails();
    const mail = await mailTo(renter.email);
    expect(mail).toHaveLength(1);
    expect(mail[0]!.subject).toBe(`${count} new homes fit your search`);
    expect(mail[0]!.html!.match(/data-email="home"/g)).toHaveLength(MAX_HOMES_PER_ALERT);
    expect(mail[0]!.text).toContain(`And 2 more. See all ${count} homes:`);
    expect(mail[0]!.html).toContain(`See all ${count} homes`);
  });
});

describe('UX-SR-49: Saved says what is new in each search', () => {
  it('UX-SR-49: homes listed since they last opened a search are counted; opening it clears the count', async () => {
    const renter = await createTestPerson();
    const lister = await createTestMember();
    await aHomeOnGaff(lister, { addressLine1: '151 Bridge Street' });
    await saveSearchFor(renter.id, WESTPORT);
    expect((await savedSearchesOf(renter.id))[0]!.newHomes).toBe(0);
    await aHomeOnGaff(lister, { addressLine1: '153 Bridge Street' });
    // Too dear: close, so not counted.
    const dear = await aHomeOnGaff(lister, { addressLine1: '155 Bridge Street' });
    await withSystem((tx) =>
      tx.update(lettings).set({ monthlyRentCents: 240_000 }).where(eq(lettings.id, dear.lettingId)),
    );
    expect((await savedSearchesOf(renter.id))[0]!.newHomes).toBe(1);

    // They open the search: it is theirs, and what was listed since they saved it is new.
    const savedAt = (await savedSearchesOf(renter.id))[0]!.savedAt;
    const opened = await openKeptSearch(renter.id, WESTPORT);
    expect(opened!.seenBefore.getTime()).toBeLessThanOrEqual(savedAt.getTime() + 1000);
    expect((await savedSearchesOf(renter.id))[0]!.newHomes).toBe(0);
    // Opened again within the same look (a change of order): the same homes are still new.
    const fiveOn = new Date(Date.now() + 5 * 60_000);
    const again = await openKeptSearch(renter.id, WESTPORT, fiveOn);
    expect(again).toEqual(opened);
    // A later look is new against the last time it was opened.
    const later = await openKeptSearch(renter.id, WESTPORT, new Date(Date.now() + DAY));
    expect(later!.seenBefore).toEqual(fiveOn);
    // A search that isn't theirs is nobody's.
    expect(await openKeptSearch(renter.id, { where: ['westport'], beds: 4 })).toBeNull();
  });
});

describe('UX-SR-50: a saved search can be changed', () => {
  it('UX-SR-50: it takes the new filters and stays the same search: its emails, what it told, and no old news', async () => {
    const renter = await createTestPerson();
    const lister = await createTestMember();
    await saveSearchFor(renter.id, WESTPORT, { frequency: 'daily' });
    const [before] = await savedSearchesOf(renter.id);
    // A three-bed home that doesn't fit yet.
    const big = await aHomeOnGaff(lister, { addressLine1: '161 Bridge Street', bedrooms: '3' });
    await withSystem((tx) =>
      tx.update(lettings).set({ monthlyRentCents: 220_000 }).where(eq(lettings.id, big.lettingId)),
    );
    const wider = { where: ['westport'], beds: 2, maxRent: 2500 };
    expect(await changeSavedSearch(renter.id, before!.id, wider)).toEqual({ ok: true });
    const [after] = await savedSearchesOf(renter.id);
    expect(after).toMatchObject({ id: before!.id, frequency: 'daily', newHomes: 0 });
    expect(after!.filters).toMatchObject({ maxRent: 2500 });
    expect(await keepsSearch(renter.id, WESTPORT)).toBe(false);
    expect(await keepsSearch(renter.id, wider)).toBe(true);
    // The home fits now, and they saw it as they changed the search: it isn't news.
    const morning = nextDailySend(new Date());
    await sendSearchAlerts('daily', morning);
    await sendQueuedEmails();
    expect(await mailTo(renter.email)).toHaveLength(0);
    const record = await withPerson(renter.id, (tx) =>
      tx.select().from(profileEvents).where(eq(profileEvents.userId, renter.id)),
    );
    expect(record.map((event) => event.type)).toContain('profile.search_changed');
  });

  it('UX-SR-50: it never becomes a copy of another of theirs, takes nothing empty, and is theirs alone', async () => {
    const renter = await createTestPerson();
    await saveSearchFor(renter.id, WESTPORT);
    await saveSearchFor(renter.id, { where: ['westport'] });
    const [first] = await savedSearchesOf(renter.id);
    expect(await changeSavedSearch(renter.id, first!.id, { where: ['westport'] })).toEqual({
      ok: false,
      reason: 'already',
    });
    expect(await changeSavedSearch(renter.id, first!.id, {})).toEqual({
      ok: false,
      reason: 'nothing_to_keep',
    });
    const other = await createTestPerson();
    expect(await changeSavedSearch(other.id, first!.id, { where: ['westport'], beds: 1 })).toEqual({
      ok: false,
      reason: 'not_found',
    });
    expect(await savedSearchesOf(renter.id)).toHaveLength(2);
  });
});

describe('Profile: removing searches, and rule 9', () => {
  it('UX-SR-10: a search is removed from Profile at once', async () => {
    const renter = await createTestPerson();
    await saveSearchFor(renter.id, WESTPORT);
    const [search] = await savedSearchesOf(renter.id);
    // Someone else can't remove it.
    await removeSavedSearch((await createTestPerson()).id, search!.id);
    expect(await savedSearchesOf(renter.id)).toHaveLength(1);
    await removeSavedSearch(renter.id, search!.id);
    expect(await savedSearchesOf(renter.id)).toEqual([]);
  });

  it('UX-PF-6: deleting the profile deletes saved homes and searches at once', async () => {
    const lister = await createTestMember();
    const { ref } = await aHomeOnGaff(lister);
    const renter = await createTestPerson();
    await saveHome(renter.id, ref);
    await saveSearchFor(renter.id, WESTPORT);
    const download = await profileForDownload(renter);
    expect(download.saved.homes.map((h) => h.ref)).toEqual([ref]);
    expect(download.saved.searches.map((s) => s.filters)).toEqual([WESTPORT]);
    const grant = await grantConfirmation(renter.id, 'delete_profile', 'email_code');
    await deleteProfile(renter, (await findConfirmation(renter.id, 'delete_profile', grant))!);
    const left = await withSystem(async (tx) => [
      ...(await tx.select().from(savedHomes).where(eq(savedHomes.userId, renter.id))),
      ...(await tx.select().from(savedSearches).where(eq(savedSearches.userId, renter.id))),
    ]);
    expect(left).toEqual([]);
  });

  it('UX-PF-7: a profile unused for two years goes with its saved homes and searches', async () => {
    const lister = await createTestMember();
    const { ref } = await aHomeOnGaff(lister);
    const renter = await createTestPerson();
    await saveHome(renter.id, ref);
    await saveSearchFor(renter.id, WESTPORT);
    const longAgo = new Date(Date.now() - (2 * 365 + 40) * DAY);
    await withSystem((tx) =>
      tx
        .update(renterProfiles)
        .set({ lastUsedAt: longAgo, deletionNoticeSentAt: new Date(Date.now() - 31 * DAY) })
        .where(eq(renterProfiles.userId, renter.id)),
    );
    await sweepProfiles();
    const left = await withSystem(async (tx) => [
      ...(await tx.select().from(savedHomes).where(eq(savedHomes.userId, renter.id))),
      ...(await tx.select().from(savedSearches).where(eq(savedSearches.userId, renter.id))),
    ]);
    expect(left).toEqual([]);
  });
});
