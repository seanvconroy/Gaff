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
import { sendSearchAlerts, sweepEmailSearches } from '@/server/saved/alerts';
import { sendSavedSearchEmail } from '@/server/saved/emails';
import { removeSavedHome, saveHome, savedHomeRefs, savedHomesOf } from '@/server/saved/homes';
import {
  changeSavedSearch,
  confirmSearch,
  joinEmailSearches,
  keepsSearch,
  openKeptSearch,
  removeSavedSearch,
  searchForLink,
  saveSearchByEmail,
  saveSearchFor,
  savedSearchesOf,
  setFrequencyByToken,
  setSearchAlerts,
  setSearchFrequency,
  stopAlerts,
} from '@/server/saved/searches';
import { ALERT_GROUP_SECONDS, MAX_HOMES_PER_ALERT, nextDailySend } from '@/domain/saved/saved';
import { setOnGaff } from '@/server/lettings/go-live';
import { changeAskingRent } from '@/server/lettings/rent-check';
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

const WESTPORT = { where: 'westport', beds: 2, maxRent: 2000 };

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

const tokenIn = (text: string, path: 'confirm' | 'stop') => {
  const pattern =
    path === 'confirm' ? /\/alerts\/([A-Za-z0-9_-]{43})\n/ : /\/alerts\/([A-Za-z0-9_-]{43})\/stop/;
  return pattern.exec(text)?.[1] ?? '';
};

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
    await saveSearchByEmail('someone.else@example.ie', { where: 'westport' });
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

  it('UX-AC-5: one person’s path reads their own, and nobody else’s; a search held by an email alone is nobody’s', async () => {
    const lister = await createTestMember();
    const { ref } = await aHomeOnGaff(lister);
    const first = await createTestPerson();
    const second = await createTestPerson();
    await saveHome(first.id, ref);
    await saveHome(second.id, ref);
    await saveSearchFor(first.id, WESTPORT);
    await saveSearchFor(second.id, WESTPORT);
    await saveSearchByEmail('nobody.in.particular@example.ie', WESTPORT);
    const seen = await withPerson(first.id, async (tx) => ({
      homes: await tx.select({ userId: savedHomes.userId }).from(savedHomes),
      searches: await tx
        .select({ userId: savedSearches.userId, email: savedSearches.email })
        .from(savedSearches),
    }));
    expect(seen).toEqual({
      homes: [{ userId: first.id }],
      searches: [{ userId: first.id, email: null }],
    });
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

describe('UX-SR-10: saving a search', () => {
  it('UX-MT-13: signed in, the chips are kept on the profile, never the sentence', async () => {
    const renter = await createTestPerson();
    const result = await saveSearchFor(renter.id, {
      ...WESTPORT,
      words: '2-bed in Westport for me and my partner, I’m a nurse',
      stepFree: true,
    });
    expect(result).toEqual({ ok: true, kind: 'saved' });
    expect(await saveSearchFor(renter.id, { maxRent: 2000, beds: 2, where: 'westport' })).toEqual({
      ok: true,
      kind: 'already',
    });
    const { searches, alerts } = await savedSearchesOf(renter.id);
    expect(alerts).toBe(true);
    expect(searches.map((s) => s.filters)).toEqual([WESTPORT]);
    expect(await keepsSearch(renter.id, WESTPORT)).toBe(true);
    const [row] = await withSystem((tx) =>
      tx.select().from(savedSearches).where(eq(savedSearches.userId, renter.id)),
    );
    expect(JSON.stringify(row)).not.toMatch(/nurse|partner|stepFree/);
    expect(row!.email).toBeNull();
  });

  it('UX-SR-10: a search with no chips is not kept', async () => {
    const renter = await createTestPerson();
    expect(await saveSearchFor(renter.id, {})).toEqual({ ok: false, reason: 'nothing_to_keep' });
  });

  it('UX-SR-10: signed out, an email and nothing more; nothing is sent until it is confirmed', async () => {
    const email = `aoife.${Date.now()}@example.ie`;
    expect(await saveSearchByEmail('not an email', WESTPORT)).toEqual({
      ok: false,
      reason: 'email',
    });
    expect(await saveSearchByEmail(email.toUpperCase(), WESTPORT)).toEqual({
      ok: true,
      kind: 'check_email',
    });
    await sendQueuedEmails();
    const [confirm] = await mailTo(email);
    expect(confirm!.subject).toBe('Confirm your search on Gaff');
    expect(confirm!.text).toContain('Westport, Co. Mayo · 2+ bedrooms · Up to €2,000 a month');
    // The job's payload held an ID only; the token and the address are read when it's sent.
    const [row] = await withSystem((tx) =>
      tx.select().from(savedSearches).where(eq(savedSearches.email, email)),
    );
    expect(row!.confirmedAt).toBeNull();
    expect(row!.userId).toBeNull();
    const token = tokenIn(confirm!.text, 'confirm');
    expect(row!.tokenHash).not.toContain(token);
    expect(row!.tokenSealed).not.toContain(token);

    // Unconfirmed, a new home that fits tells nobody.
    const lister = await createTestMember();
    await aHomeOnGaff(lister);
    await sendSearchAlerts('instant');
    await sendQueuedEmails();
    expect(await mailTo(email)).toHaveLength(1);

    expect(await confirmSearch(token)).toEqual({ state: 'confirmed', filters: WESTPORT });
    expect(await confirmSearch('x'.repeat(43))).toEqual({ state: 'not_found' });
  });

  it('UX-SR-10: an unconfirmed search is dropped after a day, and a confirmed one after two years', async () => {
    const email = `ciara.${Date.now()}@example.ie`;
    await saveSearchByEmail(email, WESTPORT);
    await saveSearchByEmail(email, { where: 'westport' });
    await sendQueuedEmails();
    const [mail] = await mailTo(email);
    await confirmSearch(tokenIn(mail!.text, 'confirm'));
    const rows = () =>
      withSystem((tx) => tx.select().from(savedSearches).where(eq(savedSearches.email, email)));
    expect(await rows()).toHaveLength(2);
    await sweepEmailSearches(new Date(Date.now() + 2 * DAY));
    expect(await rows()).toHaveLength(1);
    await sweepEmailSearches(new Date(Date.now() + 2 * 366 * DAY));
    expect(await rows()).toHaveLength(0);
  });
});

describe('UX-SR-10, UX-MT-16: the alert', () => {
  it('UX-SR-10: a new home that fits goes out once, in one email, with "Stop these"; running the job again sends nothing', async () => {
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
    expect(mail[0]!.text).toContain('21 Bridge Street, Westport, Co. Mayo');
    expect(mail[0]!.text).toContain(`/homes/${ref}`);
    expect(mail[0]!.text).not.toContain('23 Bridge Street');
    expect(mail[0]!.text).toMatch(
      /Stop these: http:\/\/localhost:3000\/alerts\/[A-Za-z0-9_-]{43}\/stop/,
    );
    expect(mail[0]!.html).toContain('Stop these');

    // The next day, each home once: the same home isn't told again.
    await sendSearchAlerts('instant', new Date(Date.now() + DAY));
    await sendQueuedEmails();
    expect(await mailTo(renter.email)).toHaveLength(1);
  });

  it('M86: the daily choice: one email at 8am Irish time, whatever comes up, each home once', async () => {
    const renter = await createTestPerson();
    await saveSearchFor(renter.id, WESTPORT);
    await saveSearchFor(renter.id, { where: 'westport' });
    for (const search of (await savedSearchesOf(renter.id)).searches) {
      await setSearchFrequency(renter.id, search.id, 'daily');
    }
    expect((await savedSearchesOf(renter.id)).searches.map((s) => s.frequency)).toEqual([
      'daily',
      'daily',
    ]);
    const lister = await createTestMember();
    await aHomeOnGaff(lister, { addressLine1: '31 Bridge Street' });
    // As soon as it's listed, the instant run tells a daily search nothing.
    await sendSearchAlerts('instant');
    await sendQueuedEmails();
    expect(await mailTo(renter.email)).toHaveLength(0);
    const morning = nextDailySend(new Date());
    // Before 8 in Ireland, the daily run waits.
    await sendSearchAlerts('daily', new Date(morning.getTime() - 60_000));
    await sendSearchAlerts('daily', morning);
    await aHomeOnGaff(lister, { addressLine1: '33 Bridge Street' });
    await sendSearchAlerts('daily', new Date(morning.getTime() + 60 * 60_000));
    await sendQueuedEmails();
    const today = await mailTo(renter.email);
    expect(today).toHaveLength(1);
    // Two searches found the first home: it is in the one email once.
    expect(today[0]!.text.match(/31 Bridge Street/g)).toHaveLength(1);
    expect(today[0]!.text).toContain('We’ll email you again at 8am on a day another home fits.');
    expect(today[0]!.text).toMatch(
      /Change how often: http:\/\/localhost:3000\/alerts\/[A-Za-z0-9_-]{43}\/often/,
    );
    await sendSearchAlerts('daily', new Date(morning.getTime() + DAY));
    await sendQueuedEmails();
    const both = await mailTo(renter.email);
    expect(both).toHaveLength(2);
    expect(both[1]!.text).toContain('33 Bridge Street');
    expect(both[1]!.text).not.toContain('31 Bridge Street');
  });

  it('M86, M87: as soon as homes are listed: two homes together are one email, and never twice for one home', async () => {
    const renter = await createTestPerson();
    await saveSearchFor(renter.id, WESTPORT);
    const lister = await createTestMember();
    await clearJobs('instant_search_alerts');
    const before = Date.now();
    await aHomeOnGaff(lister, { addressLine1: '71 Bridge Street' });
    await aHomeOnGaff(lister, { addressLine1: '73 Bridge Street' });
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
    expect(mail!.text).toContain('71 Bridge Street');
    expect(mail!.text).toContain('73 Bridge Street');
    expect(mail!.text).toContain('We’ll email you again as soon as another home fits.');
    expect(mail!.text).toMatch(
      /Change how often: http:\/\/localhost:3000\/alerts\/[A-Za-z0-9_-]{43}\/often/,
    );
    await sendSearchAlerts('instant');
    await sendQueuedEmails();
    expect(await mailTo(renter.email)).toHaveLength(1);
  });

  it('M86: a home whose rent came down into a search is told, once, within minutes', async () => {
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
    // UX-SR-33: it says the rent came down, and from what.
    expect(mail!.subject).toBe('Rent down: 2-bed apartment in Westport, now €1,950 a month');
    expect(mail!.text).toContain('€1,950 a month, down from €2,500 a month');
    expect(mail!.html).toContain('Rent down from €2,500 a month');
    // Down again: still each home once.
    await changeAskingRent(lister, home.lettingId, 190_000);
    await sendSearchAlerts('instant');
    await sendQueuedEmails();
    expect(await mailTo(renter.email)).toHaveLength(1);
  });

  it('M86: the switch at the foot of an alert changes every search of theirs, with no sign-in', async () => {
    const email = `niamh.${Date.now()}@example.ie`;
    await saveSearchByEmail(email, WESTPORT);
    await sendQueuedEmails();
    const token = tokenIn((await mailTo(email))[0]!.text, 'confirm');
    expect(await setFrequencyByToken(token, 'daily')).toEqual({ state: 'not_found' });
    await confirmSearch(token);
    // UX-SR-32: an email's link changes how often, never whether: "off" isn't one of its choices.
    expect(await setFrequencyByToken(token, 'off')).toEqual({ state: 'not_found' });
    expect(await setFrequencyByToken(token, 'weekly')).toEqual({ state: 'changed', to: 'weekly' });
    expect(await setFrequencyByToken(token, 'daily')).toEqual({ state: 'changed', to: 'daily' });
    const [row] = await withSystem((tx) =>
      tx.select().from(savedSearches).where(eq(savedSearches.email, email)),
    );
    expect(row!.frequency).toBe('daily');
  });

  it('UX-SR-10: "Stop these" from an email deletes a search held by an email alone, at once', async () => {
    const email = `orla.${Date.now()}@example.ie`;
    await saveSearchByEmail(email, WESTPORT);
    await sendQueuedEmails();
    await confirmSearch(tokenIn((await mailTo(email))[0]!.text, 'confirm'));
    const lister = await createTestMember();
    await aHomeOnGaff(lister, { addressLine1: '41 Bridge Street' });
    await sendSearchAlerts('instant');
    await sendQueuedEmails();
    const alert = (await mailTo(email)).find((m) => m.subject.startsWith('New: '))!;
    expect(await stopAlerts(tokenIn(alert.text, 'stop'))).toEqual({
      state: 'stopped',
      held: 'email',
    });
    expect(
      await withSystem((tx) =>
        tx.select().from(savedSearches).where(eq(savedSearches.email, email)),
      ),
    ).toEqual([]);
    expect(await stopAlerts(tokenIn(alert.text, 'stop'))).toEqual({ state: 'not_found' });
  });

  it('UX-SR-10: "Stop these" on a profile switches alerts off; Profile switches them back on', async () => {
    const renter = await createTestPerson();
    await saveSearchFor(renter.id, WESTPORT);
    const lister = await createTestMember();
    await aHomeOnGaff(lister, { addressLine1: '51 Bridge Street' });
    await sendSearchAlerts('instant');
    await sendQueuedEmails();
    const [alert] = await mailTo(renter.email);
    expect(await stopAlerts(tokenIn(alert!.text, 'stop'))).toEqual({
      state: 'stopped',
      held: 'profile',
    });
    expect((await savedSearchesOf(renter.id)).alerts).toBe(false);
    await aHomeOnGaff(lister, { addressLine1: '53 Bridge Street' });
    await sendSearchAlerts('instant', new Date(Date.now() + DAY));
    await sendQueuedEmails();
    expect(await mailTo(renter.email)).toHaveLength(1);
    await setSearchAlerts(renter.id, true);
    expect((await savedSearchesOf(renter.id)).alerts).toBe(true);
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

describe('UX-SR-29: a link in an email changes nothing by being opened', () => {
  it('UX-SR-29: what a link’s page reads confirms nothing and stops nothing; only its button does', async () => {
    const email = `una.${Date.now()}@example.ie`;
    await saveSearchByEmail(email, WESTPORT, { frequency: 'daily' });
    await sendQueuedEmails();
    const [confirm] = await mailTo(email);
    // UX-SR-32: the one email says how often they chose.
    expect(confirm!.text).toContain('we’ll email you once a day, at 8am, when a new home fits');
    const token = tokenIn(confirm!.text, 'confirm');
    // A mail filter opening the link reads the page, any number of times.
    for (let opened = 0; opened < 3; opened += 1) {
      expect(await searchForLink(token)).toMatchObject({
        state: 'found',
        confirmed: false,
        held: 'email',
        frequency: 'daily',
      });
    }
    const [waiting] = await withSystem((tx) =>
      tx.select().from(savedSearches).where(eq(savedSearches.email, email)),
    );
    expect(waiting!.confirmedAt).toBeNull();
    // The button.
    expect((await confirmSearch(token)).state).toBe('confirmed');
    expect(await searchForLink(token)).toMatchObject({ state: 'found', confirmed: true });
    expect(await searchForLink('x'.repeat(43))).toEqual({ state: 'not_found' });
    expect(await searchForLink('not a token')).toEqual({ state: 'not_found' });
  });

  it('UX-SR-29: every alert carries the mail app’s own one-click unsubscribe, and the confirm email doesn’t', async () => {
    const email = `vera.${Date.now()}@example.ie`;
    await saveSearchByEmail(email, WESTPORT);
    await sendQueuedEmails();
    const token = tokenIn((await mailTo(email))[0]!.text, 'confirm');
    await confirmSearch(token);
    const lister = await createTestMember();
    await aHomeOnGaff(lister, { addressLine1: '101 Bridge Street' });
    await sendSearchAlerts('instant');
    await sendQueuedEmails();
    const [confirm, alert] = await mailTo(email);
    expect(confirm!.headers).toBeNull();
    expect(alert!.headers).toEqual({
      'List-Unsubscribe': `<http://localhost:3000/api/alerts/${token}/stop>`,
      'List-Unsubscribe-Post': 'List-Unsubscribe=One-Click',
    });
  });
});

describe('UX-SR-30: a home is told however it came to be public', () => {
  it('UX-SR-30: the homes that fit as a search is saved are known to it, and never sent as news', async () => {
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

  it('UX-SR-30: a home switched on to gaff.ie after a search was saved queues a run, and is told', async () => {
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
    expect(mail[0]!.text).toContain('113 Bridge Street');
    // Off and on again: each home once.
    await setOnGaff(lister, home.lettingId, false);
    await setOnGaff(lister, home.lettingId, true);
    await sendSearchAlerts('instant');
    await sendQueuedEmails();
    expect(await mailTo(renter.email)).toHaveLength(1);
  });

  it('UX-SR-30: a search held by an email alone knows the homes that fit as it is confirmed', async () => {
    const email = `wren.${Date.now()}@example.ie`;
    await saveSearchByEmail(email, WESTPORT);
    await sendQueuedEmails();
    const lister = await createTestMember();
    // Listed after it was asked for and before it was confirmed: what they saw as they confirmed.
    const seen = await aHomeOnGaff(lister, { addressLine1: '115 Bridge Street' });
    await confirmSearch(tokenIn((await mailTo(email))[0]!.text, 'confirm'));
    const [row] = await withSystem((tx) =>
      tx.select().from(savedSearches).where(eq(savedSearches.email, email)),
    );
    expect(row!.knownHomeRefs).toContain(seen.ref);
    await aHomeOnGaff(lister, { addressLine1: '117 Bridge Street' });
    await sendSearchAlerts('instant');
    await sendQueuedEmails();
    const alerts = (await mailTo(email)).slice(1);
    expect(alerts).toHaveLength(1);
    expect(alerts[0]!.text).toContain('117 Bridge Street');
    expect(alerts[0]!.text).not.toContain('115 Bridge Street');
  });
});

describe('UX-SR-31: one person, one set of searches', () => {
  it('UX-SR-31: searches saved with only an email join the account when that address signs in, and email once', async () => {
    const email = `xena.${Date.now()}@example.ie`;
    await saveSearchByEmail(email, WESTPORT);
    await saveSearchByEmail(email, { where: 'westport' });
    await sendQueuedEmails();
    for (const mail of await mailTo(email)) await confirmSearch(tokenIn(mail.text, 'confirm'));
    // The same person makes an account with that address, and saves one of them again.
    const person = await createTestPerson({ email });
    await saveSearchFor(person.id, WESTPORT);
    expect(await joinEmailSearches(person.id)).toBe(2);
    // Signing in again joins nothing more.
    expect(await joinEmailSearches(person.id)).toBe(0);
    const own = await savedSearchesOf(person.id);
    expect(own.searches).toHaveLength(2);
    expect(
      await withSystem((tx) =>
        tx.select().from(savedSearches).where(eq(savedSearches.email, email)),
      ),
    ).toEqual([]);
    const lister = await createTestMember();
    await aHomeOnGaff(lister, { addressLine1: '121 Bridge Street' });
    await sendSearchAlerts('instant');
    await sendQueuedEmails();
    const alerts = (await mailTo(email)).filter((mail) => mail.subject.startsWith('New: '));
    expect(alerts).toHaveLength(1);
  });

  it('UX-SR-31: an address nobody has shown to be theirs joins nothing', async () => {
    const email = `yann.${Date.now()}@example.ie`;
    await saveSearchByEmail(email, WESTPORT);
    await sendQueuedEmails();
    await confirmSearch(tokenIn((await mailTo(email))[0]!.text, 'confirm'));
    const person = await createTestPerson({ email, emailVerified: false });
    expect(await joinEmailSearches(person.id)).toBe(0);
    expect((await savedSearchesOf(person.id)).searches).toEqual([]);
  });

  it('UX-SR-31: confirming a search for an address that has an account puts it on that account', async () => {
    const person = await createTestPerson();
    // Signed out, on another device, with the same address.
    await saveSearchByEmail(person.email, WESTPORT);
    await sendQueuedEmails();
    const [confirm] = await mailTo(person.email);
    expect((await confirmSearch(tokenIn(confirm!.text, 'confirm'))).state).toBe('confirmed');
    expect((await savedSearchesOf(person.id)).searches).toHaveLength(1);
    expect(await keepsSearch(person.id, WESTPORT)).toBe(true);
  });
});

describe('UX-SR-32: how often a search emails', () => {
  /** The next Monday at 8am in Ireland, from now. */
  function nextMondayMorning(): Date {
    let at = nextDailySend(new Date());
    while (new Date(`${irishToday(at)}T12:00:00Z`).getUTCDay() !== 1) {
      at = nextDailySend(new Date(at.getTime() + 60_000));
    }
    return at;
  }

  it('UX-SR-32: chosen as it is saved; once a week goes on a Monday at 8am, and on no other day', async () => {
    const renter = await createTestPerson();
    await saveSearchFor(renter.id, WESTPORT, { frequency: 'weekly' });
    expect((await savedSearchesOf(renter.id)).searches[0]!.frequency).toBe('weekly');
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
    const mail = await mailTo(renter.email);
    expect(mail).toHaveLength(1);
    expect(mail[0]!.text).toContain(
      'We’ll email you again at 8am on a Monday, when another home fits.',
    );
  });

  it('UX-SR-32: "No emails" keeps a search on Saved and sends nothing, whenever the job runs', async () => {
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
    // UX-SR-35: Saved still says a home is new.
    expect((await savedSearchesOf(renter.id)).searches[0]).toMatchObject({
      frequency: 'off',
      newHomes: 1,
    });
    // Switched to emails on Saved, it is told then.
    const [search] = (await savedSearchesOf(renter.id)).searches;
    await setSearchFrequency(renter.id, search!.id, 'instant');
    await sendSearchAlerts('instant');
    await sendQueuedEmails();
    expect(await mailTo(renter.email)).toHaveLength(1);
  });

  it('UX-SR-32: with only an email there is no silent search: it emails, one way or another', async () => {
    const email = `zoe.${Date.now()}@example.ie`;
    await saveSearchByEmail(email, WESTPORT, { frequency: 'off' });
    const [row] = await withSystem((tx) =>
      tx.select().from(savedSearches).where(eq(savedSearches.email, email)),
    );
    expect(row!.frequency).toBe('instant');
  });
});

describe('UX-SR-33, UX-SR-34: the alert as it is sent', () => {
  it('UX-SR-33: each home is a card: its photo, linked to its page, its rent, what and where it is, and when it’s free', async () => {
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
        `<a href="http://localhost:3000/homes/${ref}"><img src="http://localhost:3000/media/homes/[^"]+/preview\\.jpg" width="560" alt="2-bed apartment, 141 Bridge Street, Westport, Co\\. Mayo"`,
      ),
    );
    for (const said of ['€1,850 a month', '2-bed apartment', '141 Bridge Street, Westport']) {
      expect(html).toContain(said);
      expect(mail!.text).toContain(said);
    }
    expect(html.match(/data-email="button"/g)).toHaveLength(1);
  });

  it('UX-SR-34: a long list is one email: ten homes shown, the rest counted, and none sent later', async () => {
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

describe('UX-SR-35: Saved says what is new in each search', () => {
  it('UX-SR-35: homes listed since they last opened a search are counted; opening it clears the count', async () => {
    const renter = await createTestPerson();
    const lister = await createTestMember();
    await aHomeOnGaff(lister, { addressLine1: '151 Bridge Street' });
    await saveSearchFor(renter.id, WESTPORT);
    expect((await savedSearchesOf(renter.id)).searches[0]!.newHomes).toBe(0);
    await aHomeOnGaff(lister, { addressLine1: '153 Bridge Street' });
    // Too dear: close, so not counted.
    const dear = await aHomeOnGaff(lister, { addressLine1: '155 Bridge Street' });
    await withSystem((tx) =>
      tx.update(lettings).set({ monthlyRentCents: 240_000 }).where(eq(lettings.id, dear.lettingId)),
    );
    expect((await savedSearchesOf(renter.id)).searches[0]!.newHomes).toBe(1);

    // They open the search: it is theirs, and what was listed since they saved it is new.
    const savedAt = (await savedSearchesOf(renter.id)).searches[0]!.savedAt;
    const opened = await openKeptSearch(renter.id, WESTPORT);
    expect(opened!.seenBefore.getTime()).toBeLessThanOrEqual(savedAt.getTime() + 1000);
    expect((await savedSearchesOf(renter.id)).searches[0]!.newHomes).toBe(0);
    // Opened again within the same look (a change of order): the same homes are still new.
    const fiveOn = new Date(Date.now() + 5 * 60_000);
    const again = await openKeptSearch(renter.id, WESTPORT, fiveOn);
    expect(again).toEqual(opened);
    // A later look is new against the last time it was opened.
    const later = await openKeptSearch(renter.id, WESTPORT, new Date(Date.now() + DAY));
    expect(later!.seenBefore).toEqual(fiveOn);
    // A search that isn't theirs is nobody's.
    expect(await openKeptSearch(renter.id, { where: 'westport', beds: 4 })).toBeNull();
  });
});

describe('UX-SR-36: a saved search can be changed', () => {
  it('UX-SR-36: it takes the new filters and stays the same search: its emails, what it told, and no old news', async () => {
    const renter = await createTestPerson();
    const lister = await createTestMember();
    await saveSearchFor(renter.id, WESTPORT, { frequency: 'daily' });
    const [before] = (await savedSearchesOf(renter.id)).searches;
    // A three-bed home that doesn't fit yet.
    const big = await aHomeOnGaff(lister, { addressLine1: '161 Bridge Street', bedrooms: '3' });
    await withSystem((tx) =>
      tx.update(lettings).set({ monthlyRentCents: 220_000 }).where(eq(lettings.id, big.lettingId)),
    );
    const wider = { where: 'westport', beds: 2, maxRent: 2500 };
    expect(await changeSavedSearch(renter.id, before!.id, wider)).toEqual({ ok: true });
    const [after] = (await savedSearchesOf(renter.id)).searches;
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

  it('UX-SR-36: it never becomes a copy of another of theirs, takes nothing empty, and is theirs alone', async () => {
    const renter = await createTestPerson();
    await saveSearchFor(renter.id, WESTPORT);
    await saveSearchFor(renter.id, { where: 'westport' });
    const [first] = (await savedSearchesOf(renter.id)).searches;
    expect(await changeSavedSearch(renter.id, first!.id, { where: 'westport' })).toEqual({
      ok: false,
      reason: 'already',
    });
    expect(await changeSavedSearch(renter.id, first!.id, {})).toEqual({
      ok: false,
      reason: 'nothing_to_keep',
    });
    const other = await createTestPerson();
    expect(await changeSavedSearch(other.id, first!.id, { where: 'westport', beds: 1 })).toEqual({
      ok: false,
      reason: 'not_found',
    });
    expect((await savedSearchesOf(renter.id)).searches).toHaveLength(2);
  });
});

describe('Profile: removing searches, and rule 9', () => {
  it('UX-SR-10: a search is removed from Profile at once', async () => {
    const renter = await createTestPerson();
    await saveSearchFor(renter.id, WESTPORT);
    const [search] = (await savedSearchesOf(renter.id)).searches;
    // Someone else can't remove it.
    await removeSavedSearch((await createTestPerson()).id, search!.id);
    expect((await savedSearchesOf(renter.id)).searches).toHaveLength(1);
    await removeSavedSearch(renter.id, search!.id);
    expect((await savedSearchesOf(renter.id)).searches).toEqual([]);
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
