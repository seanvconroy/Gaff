import { randomBytes } from 'node:crypto';
import { and, asc, count, eq, isNotNull, isNull, ne, sql } from 'drizzle-orm';
import { type Tx, withPerson, withSystem } from '@/db/client';
import { renterProfiles, savedSearches, users } from '@/db/schema';
import {
  type AlertFrequency,
  alertEmailSchema,
  alertFrequencySchema,
  type EmailingFrequency,
  emailingFrequencySchema,
  filtersToKeep,
  MAX_SAVED_SEARCHES,
  MAX_UNCONFIRMED_PER_EMAIL,
  openingSearch,
  SEARCH_TOKEN,
  searchKey,
  worthKeeping,
} from '@/domain/saved/saved';
import type { SearchFilters } from '@/domain/search/filters';
import { sealJson } from '@/lib/crypto';
import { hashToken } from '@/server/access/links';
import { oneAtATime } from '@/server/accounts/contexts';
import { recordProfileEvent } from '@/server/accounts/profile-events';
import { ensureRenterIn } from '@/server/accounts/renter-profile';
import { recordFunnelStep } from '@/server/funnels/steps';
import { enqueue } from '@/server/jobs/enqueue';
import type { Gazetteer } from '@/domain/search/places';
import { fitRefsIn } from '@/server/search/query';
import { resolveSearch } from '@/server/search/where';

/**
 * Saved searches (UX-SR-10, UX-SR-29 to UX-SR-36, UX-MT-13 to UX-MT-16). "Save search" keeps a
 * search's chips, never its sentence, and emails the renter when a new home fits.
 *
 * - Signed in, it is kept on their profile, read and written only through `withPerson()`.
 * - Signed out, an email address is all that's asked. The search waits until the address is
 *   confirmed from one email; then it is held by that address alone, with no account. Nobody
 *   else's path can reach it: it has no person and no organisation, so only the system path,
 *   from the links in its own emails, finds it, by the hash of their token.
 *
 * No operator path reads either, and operators can't choose or pay to reach who is told
 * (UX-MT-14, UX-MT-16). Each change writes its record in the same transaction (rule 8).
 */

/** A new token for a search's links: the hash finds it, the sealed copy goes in later emails. */
function newToken(): { tokenHash: string; tokenSealed: string } {
  const token = randomBytes(32).toString('base64url');
  return { tokenHash: hashToken(token), tokenSealed: sealJson(token) };
}

export type SaveSearchResult =
  | { ok: true; kind: 'saved' | 'already' }
  | { ok: true; kind: 'check_email' }
  | { ok: false; reason: 'nothing_to_keep' | 'too_many' | 'email' };

/**
 * UX-SR-30: the homes that fit a search now, by public reference. A search keeps them as it is
 * saved: they are what its renter is looking at, so none of them is news later. Read as the
 * system, like search itself: public homes, and nothing about anyone.
 */
async function homesKnownNow(filters: SearchFilters, g: Gazetteer, now: Date): Promise<string[]> {
  return withSystem((tx) => fitRefsIn(tx, filters, g, { now }));
}

/**
 * "Save search", signed in (UX-SR-32): kept on their profile, emailing as often as they chose.
 * Without a choice, as soon as a home is listed.
 */
export async function saveSearchFor(
  userId: string,
  input: unknown,
  how: { frequency?: unknown } = {},
  now = new Date(),
): Promise<SaveSearchResult> {
  const chosen = alertFrequencySchema.safeParse(how.frequency ?? 'instant');
  const frequency = chosen.success ? chosen.data : 'instant';
  // A place Gaff's place index doesn't know is left out, as search leaves it out.
  const { filters, g } = await resolveSearch(filtersToKeep(input));
  if (!worthKeeping(filters)) return { ok: false, reason: 'nothing_to_keep' };
  const key = searchKey(filters);
  const known = await homesKnownNow(filters, g, now);
  return withPerson(userId, async (tx) => {
    await oneAtATime(tx, userId);
    await ensureRenterIn(tx, userId, now);
    // Asking for emails is asking to hear: alerts that were switched off come back on.
    const [profile] = await tx
      .select({ searchAlerts: renterProfiles.searchAlerts })
      .from(renterProfiles)
      .where(eq(renterProfiles.userId, userId));
    if (frequency !== 'off' && profile && !profile.searchAlerts) {
      await tx
        .update(renterProfiles)
        .set({ searchAlerts: true, lastUsedAt: now, deletionNoticeSentAt: null })
        .where(eq(renterProfiles.userId, userId));
      await recordProfileEvent(tx, userId, 'profile.search_alerts_set', {
        on: true,
        from: 'profile',
      });
    }
    const [existing] = await tx
      .select({ id: savedSearches.id })
      .from(savedSearches)
      .where(and(eq(savedSearches.userId, userId), eq(savedSearches.searchKey, key)));
    if (existing) return { ok: true, kind: 'already' } as const;
    const [{ held } = { held: 0 }] = await tx
      .select({ held: count() })
      .from(savedSearches)
      .where(eq(savedSearches.userId, userId));
    if (held >= MAX_SAVED_SEARCHES) return { ok: false, reason: 'too_many' } as const;
    const [saved] = await tx
      .insert(savedSearches)
      .values({
        userId,
        filters,
        searchKey: key,
        frequency,
        knownHomeRefs: known,
        confirmedAt: now,
        ...newToken(),
      })
      .returning({ id: savedSearches.id });
    await recordProfileEvent(tx, userId, 'profile.search_saved', { savedSearchId: saved!.id });
    await recordFunnelStep(tx, { step: 'saved_search.saved', subjectId: saved!.id });
    return { ok: true, kind: 'saved' } as const;
  });
}

/**
 * UX-SR-10, UX-SR-32: "Save search", signed out. The email address and how often, and nothing
 * more. The search is kept unconfirmed and one email asks them to confirm it; until they do,
 * nothing is sent to that address but that one email.
 */
export async function saveSearchByEmail(
  emailInput: unknown,
  input: unknown,
  how: { frequency?: unknown } = {},
  now = new Date(),
): Promise<SaveSearchResult> {
  const email = alertEmailSchema.safeParse(emailInput);
  if (!email.success) return { ok: false, reason: 'email' };
  // With no account there is no Saved to keep a silent search on: it emails, one way or another.
  const chosen = emailingFrequencySchema.safeParse(how.frequency ?? 'instant');
  const frequency = chosen.success ? chosen.data : 'instant';
  // A place Gaff's place index doesn't know is left out, as search leaves it out.
  const { filters } = await resolveSearch(filtersToKeep(input));
  if (!worthKeeping(filters)) return { ok: false, reason: 'nothing_to_keep' };
  const key = searchKey(filters);
  return withSystem(async (tx) => {
    // One address at a time, so two presses can't both get past the limits below.
    await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${`saved-search:${email.data}`}))`);
    const [existing] = await tx
      .select({ id: savedSearches.id })
      .from(savedSearches)
      .where(and(eq(savedSearches.email, email.data), eq(savedSearches.searchKey, key)));
    // Saved before, confirmed or not: the same email again, and the same screen, so the screen
    // never tells anyone which addresses have searches saved.
    if (existing) {
      await enqueue(tx, 'send_saved_search_email', {
        kind: 'confirm',
        savedSearchId: existing.id,
      });
      return { ok: true, kind: 'check_email' } as const;
    }
    const held = await tx
      .select({ confirmedAt: savedSearches.confirmedAt })
      .from(savedSearches)
      .where(eq(savedSearches.email, email.data));
    const waiting = held.filter((row) => row.confirmedAt === null).length;
    if (waiting >= MAX_UNCONFIRMED_PER_EMAIL || held.length >= MAX_SAVED_SEARCHES) {
      return { ok: false, reason: 'too_many' } as const;
    }
    const [saved] = await tx
      .insert(savedSearches)
      .values({
        email: email.data,
        filters,
        searchKey: key,
        frequency,
        ...newToken(),
        createdAt: now,
      })
      .returning({ id: savedSearches.id });
    await enqueue(tx, 'send_saved_search_email', { kind: 'confirm', savedSearchId: saved!.id });
    return { ok: true, kind: 'check_email' } as const;
  });
}

/** Finds a search by its link's token, in a system transaction. */
async function byToken(tx: Tx, token: string) {
  if (!SEARCH_TOKEN.test(token)) return null;
  const [found] = await tx
    .select({
      id: savedSearches.id,
      userId: savedSearches.userId,
      email: savedSearches.email,
      filters: savedSearches.filters,
      frequency: savedSearches.frequency,
      confirmedAt: savedSearches.confirmedAt,
    })
    .from(savedSearches)
    .where(eq(savedSearches.tokenHash, hashToken(token)));
  return found ?? null;
}

/** What a link in a saved search's email finds, for the page it opens. */
export type LinkedSearch =
  | {
      state: 'found';
      filters: SearchFilters;
      /** Its address has been confirmed, or it is on a profile. */
      confirmed: boolean;
      held: 'email' | 'profile';
      frequency: AlertFrequency;
    }
  | { state: 'not_found' };

/**
 * UX-SR-29: what a link's page shows. It reads, and changes nothing: a mail filter that opens
 * every link in an email confirms nothing, stops nothing and switches nothing. Only the button
 * on the page does.
 */
export async function searchForLink(token: string): Promise<LinkedSearch> {
  return withSystem(async (tx) => {
    const found = await byToken(tx, token);
    if (!found) return { state: 'not_found' } as const;
    return {
      state: 'found',
      // As it reads today: an older search may hold a field in an older shape (one type of home).
      filters: filtersToKeep(found.filters),
      confirmed: found.confirmedAt !== null,
      held: found.email !== null ? 'email' : 'profile',
      frequency: found.frequency,
    } as const;
  });
}

/**
 * UX-SR-31: one person, one set of searches. The searches an address holds on its own, once
 * confirmed, join the profile of the person whose verified address it is. One the profile
 * already keeps is merged into it (what either was told, neither tells again); the rest move as
 * they are, up to the most a person may keep. Whoever reaches this has shown the address is
 * theirs: by signing in with it, or by opening the link sent to it. Returns how many joined.
 */
async function joinSearchesIn(
  tx: Tx,
  person: { id: string; email: string },
  now: Date,
): Promise<number> {
  const address = person.email.trim().toLowerCase();
  const waiting = await tx
    .select({
      id: savedSearches.id,
      searchKey: savedSearches.searchKey,
      told: savedSearches.toldHomeRefs,
    })
    .from(savedSearches)
    .where(and(eq(savedSearches.email, address), isNotNull(savedSearches.confirmedAt)))
    .orderBy(asc(savedSearches.createdAt));
  if (waiting.length === 0) return 0;
  await oneAtATime(tx, person.id);
  await ensureRenterIn(tx, person.id, now);
  const own = await tx
    .select({
      id: savedSearches.id,
      searchKey: savedSearches.searchKey,
      told: savedSearches.toldHomeRefs,
    })
    .from(savedSearches)
    .where(eq(savedSearches.userId, person.id));
  const byKey = new Map(own.map((search) => [search.searchKey, search]));
  let held = own.length;
  let joined = 0;
  for (const search of waiting) {
    const same = byKey.get(search.searchKey);
    if (same) {
      await tx
        .update(savedSearches)
        .set({ toldHomeRefs: [...new Set([...same.told, ...search.told])] })
        .where(eq(savedSearches.id, same.id));
      await tx.delete(savedSearches).where(eq(savedSearches.id, search.id));
      joined += 1;
    } else if (held < MAX_SAVED_SEARCHES) {
      await tx
        .update(savedSearches)
        .set({ userId: person.id, email: null })
        .where(eq(savedSearches.id, search.id));
      await recordProfileEvent(tx, person.id, 'profile.search_saved', {
        savedSearchId: search.id,
      });
      held += 1;
      joined += 1;
    }
  }
  return joined;
}

/**
 * UX-SR-31: called as someone signs in. Searches they saved with only their email address, on
 * this device or another, are on Saved from now, and email them once.
 */
export async function joinEmailSearches(userId: string, now = new Date()): Promise<number> {
  return withSystem(async (tx) => {
    const [person] = await tx
      .select({ id: users.id, email: users.email, emailVerified: users.emailVerified })
      .from(users)
      .where(eq(users.id, userId));
    // An address nobody has shown to be theirs joins nothing.
    if (!person?.emailVerified) return 0;
    return joinSearchesIn(tx, person, now);
  });
}

export type ConfirmResult = { state: 'confirmed'; filters: SearchFilters } | { state: 'not_found' };

/**
 * UX-SR-10, UX-SR-29: the button on the page the one email opens. The address is theirs, so the
 * search is kept from now: it knows the homes that fit today (UX-SR-30), and tells of the ones
 * that come after. Where the address is already someone's verified address, it joins their
 * profile (UX-SR-31); the page says the same either way.
 */
export async function confirmSearch(token: string, now = new Date()): Promise<ConfirmResult> {
  const waiting = await searchForLink(token);
  if (waiting.state !== 'found' || waiting.held !== 'email') return { state: 'not_found' };
  const { filters, g } = await resolveSearch(waiting.filters);
  const known = waiting.confirmed ? null : await homesKnownNow(filters, g, now);
  return withSystem(async (tx) => {
    const found = await byToken(tx, token);
    if (!found || found.email === null) return { state: 'not_found' } as const;
    if (!found.confirmedAt) {
      await tx
        .update(savedSearches)
        .set({ confirmedAt: now, knownHomeRefs: known ?? [] })
        .where(eq(savedSearches.id, found.id));
      await recordFunnelStep(tx, { step: 'saved_search.saved', subjectId: found.id });
    }
    const [person] = await tx
      .select({ id: users.id, email: users.email })
      .from(users)
      .where(and(sql`lower(${users.email}) = ${found.email}`, eq(users.emailVerified, true)));
    if (person) await joinSearchesIn(tx, person, now);
    return { state: 'confirmed', filters: filtersToKeep(found.filters) } as const;
  });
}

export type StopResult = { state: 'stopped'; held: 'email' | 'profile' } | { state: 'not_found' };

/**
 * UX-SR-10: "Stop these", from any alert, in one tap and with no sign-in. Held by an email alone,
 * every search of that address is deleted at once (rule 9). On a profile, alerts are switched
 * off: the searches stay on Profile, to remove or switch back on there.
 */
export async function stopAlerts(token: string): Promise<StopResult> {
  return withSystem(async (tx) => {
    const found = await byToken(tx, token);
    if (!found) return { state: 'not_found' } as const;
    if (found.email !== null) {
      await tx.delete(savedSearches).where(eq(savedSearches.email, found.email));
      return { state: 'stopped', held: 'email' } as const;
    }
    const userId = found.userId!;
    const [profile] = await tx
      .select({ searchAlerts: renterProfiles.searchAlerts })
      .from(renterProfiles)
      .where(eq(renterProfiles.userId, userId));
    if (profile?.searchAlerts) {
      await tx
        .update(renterProfiles)
        .set({ searchAlerts: false })
        .where(eq(renterProfiles.userId, userId));
      await recordProfileEvent(tx, userId, 'profile.search_alerts_set', {
        on: false,
        from: 'email',
      });
    }
    return { state: 'stopped', held: 'profile' } as const;
  });
}

/** One of a person's saved searches, as Profile and Saved list it. */
export interface OwnSavedSearch {
  id: string;
  filters: SearchFilters;
  savedAt: Date;
  /** M86, UX-SR-32: as soon as one is listed, once a day, once a week, or never. */
  frequency: AlertFrequency;
  /** UX-SR-35: how many homes that fit were listed since they last opened it. */
  newHomes: number;
}

/**
 * A person's saved searches, oldest first, and whether they email them. UX-SR-35: with each,
 * how many homes that fit have been listed since they last opened it (or saved it, or changed
 * it). The count reads public homes alone, as search does.
 */
export async function savedSearchesOf(
  userId: string,
  now = new Date(),
): Promise<{ searches: OwnSavedSearch[]; alerts: boolean }> {
  const own = await withPerson(userId, async (tx) => {
    const rows = await tx
      .select({
        id: savedSearches.id,
        filters: savedSearches.filters,
        savedAt: savedSearches.createdAt,
        frequency: savedSearches.frequency,
        confirmedAt: savedSearches.confirmedAt,
        changedAt: savedSearches.changedAt,
        lastSeenAt: savedSearches.lastSeenAt,
      })
      .from(savedSearches)
      .where(and(eq(savedSearches.userId, userId), isNotNull(savedSearches.confirmedAt)))
      .orderBy(asc(savedSearches.createdAt));
    const [profile] = await tx
      .select({ searchAlerts: renterProfiles.searchAlerts })
      .from(renterProfiles)
      .where(eq(renterProfiles.userId, userId));
    return { rows, alerts: profile?.searchAlerts ?? true };
  });
  const searches: OwnSavedSearch[] = [];
  for (const row of own.rows) {
    // Read back through the same rule they were kept by.
    const { filters, g } = await resolveSearch(filtersToKeep(row.filters));
    const since = row.lastSeenAt ?? row.changedAt ?? row.confirmedAt ?? row.savedAt;
    const fresh = await withSystem((tx) => fitRefsIn(tx, filters, g, { now, listedAfter: since }));
    searches.push({
      id: row.id,
      filters: filtersToKeep(row.filters),
      savedAt: row.savedAt,
      frequency: row.frequency,
      newHomes: fresh.length,
    });
  }
  return { searches, alerts: own.alerts };
}

/** UX-SR-32: Saved's choice on one search: as soon as listed, daily, weekly, or no emails. */
export async function setSearchFrequency(
  userId: string,
  savedSearchId: unknown,
  frequency: unknown,
): Promise<void> {
  const to = alertFrequencySchema.safeParse(frequency);
  if (!to.success) return;
  if (typeof savedSearchId !== 'string' || !/^[0-9a-f-]{36}$/.test(savedSearchId)) return;
  await withPerson(userId, async (tx) => {
    const changed = await tx
      .update(savedSearches)
      .set({ frequency: to.data })
      .where(
        and(
          eq(savedSearches.userId, userId),
          eq(savedSearches.id, savedSearchId),
          ne(savedSearches.frequency, to.data),
        ),
      )
      .returning({ id: savedSearches.id });
    if (changed.length > 0) {
      await recordProfileEvent(tx, userId, 'profile.search_frequency_set', {
        savedSearchId,
        frequency: to.data,
      });
    }
  });
}

export type ChangeSearchResult =
  { ok: true } | { ok: false; reason: 'not_found' | 'nothing_to_keep' | 'already' };

/**
 * UX-SR-36: "Update this search". A saved search takes new filters and stays the same search:
 * its place in the list, how often it emails, and what it has told already. It knows the homes
 * that fit it now, so only what comes after is news. Another of theirs that already asks the
 * same is left alone, and this one is not changed into a second copy of it.
 */
export async function changeSavedSearch(
  userId: string,
  savedSearchId: unknown,
  input: unknown,
  now = new Date(),
): Promise<ChangeSearchResult> {
  if (typeof savedSearchId !== 'string' || !/^[0-9a-f-]{36}$/.test(savedSearchId)) {
    return { ok: false, reason: 'not_found' };
  }
  const { filters, g } = await resolveSearch(filtersToKeep(input));
  if (!worthKeeping(filters)) return { ok: false, reason: 'nothing_to_keep' };
  const key = searchKey(filters);
  const known = await homesKnownNow(filters, g, now);
  return withPerson(userId, async (tx) => {
    await oneAtATime(tx, userId);
    const own = await tx
      .select({ id: savedSearches.id, searchKey: savedSearches.searchKey })
      .from(savedSearches)
      .where(eq(savedSearches.userId, userId));
    if (!own.some((search) => search.id === savedSearchId)) {
      return { ok: false, reason: 'not_found' } as const;
    }
    if (own.some((search) => search.searchKey === key)) {
      return { ok: false, reason: 'already' } as const;
    }
    await tx
      .update(savedSearches)
      .set({
        filters,
        searchKey: key,
        knownHomeRefs: known,
        changedAt: now,
        lastSeenAt: now,
        seenBeforeAt: now,
      })
      .where(and(eq(savedSearches.userId, userId), eq(savedSearches.id, savedSearchId)));
    await recordProfileEvent(tx, userId, 'profile.search_changed', { savedSearchId });
    return { ok: true } as const;
  });
}

export type FrequencyResult = { state: 'changed'; to: EmailingFrequency } | { state: 'not_found' };

/**
 * M86, UX-SR-29: "How often", from the foot of an alert, with no sign-in: every search of the
 * person or address the email went to hears this way from now on. Saved changes one at a time.
 * One that was set to send nothing stays silent: this changes how often, not whether.
 */
export async function setFrequencyByToken(
  token: string,
  frequency: unknown,
): Promise<FrequencyResult> {
  const to = emailingFrequencySchema.safeParse(frequency);
  if (!to.success) return { state: 'not_found' };
  return withSystem(async (tx) => {
    const found = await byToken(tx, token);
    if (!found || !found.confirmedAt) return { state: 'not_found' } as const;
    const holder =
      found.email !== null
        ? eq(savedSearches.email, found.email)
        : eq(savedSearches.userId, found.userId!);
    const changed = await tx
      .update(savedSearches)
      .set({ frequency: to.data })
      .where(and(holder, ne(savedSearches.frequency, to.data), ne(savedSearches.frequency, 'off')))
      .returning({ id: savedSearches.id });
    if (found.userId && changed.length > 0) {
      await recordProfileEvent(tx, found.userId, 'profile.search_frequency_set', {
        savedSearchId: found.id,
        frequency: to.data,
      });
    }
    return { state: 'changed', to: to.data } as const;
  });
}

/** Profile or Saved: "Remove" on a search. It goes at once. */
export async function removeSavedSearch(userId: string, savedSearchId: unknown): Promise<void> {
  if (typeof savedSearchId !== 'string' || !/^[0-9a-f-]{36}$/.test(savedSearchId)) return;
  await withPerson(userId, async (tx) => {
    const gone = await tx
      .delete(savedSearches)
      .where(and(eq(savedSearches.userId, userId), eq(savedSearches.id, savedSearchId)))
      .returning({ id: savedSearches.id });
    if (gone.length > 0) {
      await recordProfileEvent(tx, userId, 'profile.search_removed', { savedSearchId });
    }
  });
}

/** Profile: "Email me when a new home fits", on or off. */
export async function setSearchAlerts(
  userId: string,
  on: boolean,
  now = new Date(),
): Promise<void> {
  await withPerson(userId, async (tx) => {
    await oneAtATime(tx, userId);
    await ensureRenterIn(tx, userId, now);
    const [profile] = await tx
      .select({ searchAlerts: renterProfiles.searchAlerts })
      .from(renterProfiles)
      .where(eq(renterProfiles.userId, userId));
    if (profile?.searchAlerts === on) return;
    await tx
      .update(renterProfiles)
      .set({ searchAlerts: on, lastUsedAt: now, deletionNoticeSentAt: null })
      .where(eq(renterProfiles.userId, userId));
    await recordProfileEvent(tx, userId, 'profile.search_alerts_set', { on, from: 'profile' });
  });
}

/** A search its renter keeps, as the search screen needs to know it. */
export interface KeptSearch {
  id: string;
  /** UX-SR-35: when they looked at it before this look: a home listed since is new to them. */
  seenBefore: Date;
}

/**
 * Whether this person keeps this search: the button then says it's saved. UX-SR-35: opening a
 * search they keep is looking at it, so it is marked as seen (`openingSearch`), and Saved counts
 * what is listed after this as new. Null: they don't keep it.
 */
export async function openKeptSearch(
  userId: string,
  filters: SearchFilters,
  now = new Date(),
): Promise<KeptSearch | null> {
  if (!worthKeeping(filtersToKeep(filters))) return null;
  const key = searchKey(filters);
  return withPerson(userId, async (tx) => {
    const [row] = await tx
      .select({
        id: savedSearches.id,
        lastSeenAt: savedSearches.lastSeenAt,
        seenBeforeAt: savedSearches.seenBeforeAt,
        changedAt: savedSearches.changedAt,
        confirmedAt: savedSearches.confirmedAt,
        createdAt: savedSearches.createdAt,
      })
      .from(savedSearches)
      .where(
        and(
          eq(savedSearches.userId, userId),
          eq(savedSearches.searchKey, key),
          isNull(savedSearches.email),
        ),
      );
    if (!row) return null;
    const seen = openingSearch(
      {
        lastSeenAt: row.lastSeenAt,
        seenBeforeAt: row.seenBeforeAt,
        since: row.changedAt ?? row.confirmedAt ?? row.createdAt,
      },
      now,
    );
    await tx
      .update(savedSearches)
      .set({ lastSeenAt: seen.lastSeenAt, seenBeforeAt: seen.seenBeforeAt })
      .where(eq(savedSearches.id, row.id));
    return { id: row.id, seenBefore: seen.seenBeforeAt };
  });
}

/** Whether this person already keeps this search, without marking it seen. */
export async function keepsSearch(userId: string, filters: SearchFilters): Promise<boolean> {
  if (!worthKeeping(filtersToKeep(filters))) return false;
  const key = searchKey(filters);
  const [row] = await withPerson(userId, (tx) =>
    tx
      .select({ id: savedSearches.id })
      .from(savedSearches)
      .where(
        and(
          eq(savedSearches.userId, userId),
          eq(savedSearches.searchKey, key),
          isNull(savedSearches.email),
        ),
      ),
  );
  return Boolean(row);
}
