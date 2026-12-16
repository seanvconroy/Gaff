import { randomBytes } from 'node:crypto';
import { and, asc, count, eq, ne } from 'drizzle-orm';
import { type Tx, withPerson, withSystem } from '@/db/client';
import { savedSearches } from '@/db/schema';
import {
  type AlertFrequency,
  alertFrequencySchema,
  filtersToKeep,
  MAX_SAVED_SEARCHES,
  openingSearch,
  SEARCH_TOKEN,
  searchKey,
  worthKeeping,
} from '@/domain/saved/saved';
import type { SearchFilters } from '@/domain/search/filters';
import type { Gazetteer } from '@/domain/search/places';
import { sealJson } from '@/lib/crypto';
import { hashToken } from '@/server/access/links';
import { oneAtATime } from '@/server/accounts/contexts';
import { recordProfileEvent } from '@/server/accounts/profile-events';
import { ensureRenterIn } from '@/server/accounts/renter-profile';
import { recordFunnelStep } from '@/server/funnels/steps';
import { fitRefsIn } from '@/server/search/query';
import { resolveSearch } from '@/server/search/where';

/**
 * Saved searches (UX-SR-10, UX-SR-43 to UX-SR-50, UX-MT-13 to UX-MT-16; Q83). "Save search"
 * keeps a search's chips, never its sentence, on the signed-in person's profile, and emails them
 * when a new home fits, as often as they chose. Saving takes a sign-in: that is what shows the
 * address is theirs, so nothing is ever sent to an address nobody has shown to be their own.
 *
 * It is read and written only through `withPerson()`. No operator path reads it, and operators
 * can't choose or pay to reach who is told (UX-MT-14, UX-MT-16). The one path with no sign-in is
 * "Unsubscribe", from the token in a search's own emails. Each change writes its record in the
 * same transaction (rule 8).
 */

/** A new token for a search's "Unsubscribe": the hash finds it, the sealed copy goes in emails. */
function newToken(): { tokenHash: string; tokenSealed: string } {
  const token = randomBytes(32).toString('base64url');
  return { tokenHash: hashToken(token), tokenSealed: sealJson(token) };
}

export type SaveSearchResult =
  { ok: true; kind: 'saved' | 'already' } | { ok: false; reason: 'nothing_to_keep' | 'too_many' };

/**
 * UX-SR-44: the homes that fit a search now, by public reference. A search keeps them as it is
 * saved: they are what its renter is looking at, so none of them is news later. Read as the
 * system, like search itself: public homes, and nothing about anyone.
 */
async function homesKnownNow(filters: SearchFilters, g: Gazetteer, now: Date): Promise<string[]> {
  return withSystem((tx) => fitRefsIn(tx, filters, g, { now }));
}

/**
 * "Save search" (UX-SR-46): kept on their profile, emailing as often as they chose. Without a
 * choice, as soon as a home is listed.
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

/** Finds a search by its link's token, in a system transaction. */
async function byToken(tx: Tx, token: string) {
  if (!SEARCH_TOKEN.test(token)) return null;
  const [found] = await tx
    .select({ id: savedSearches.id, userId: savedSearches.userId })
    .from(savedSearches)
    .where(eq(savedSearches.tokenHash, hashToken(token)));
  return found ?? null;
}

/**
 * UX-SR-43: whether an "Unsubscribe" link still finds its search, for the page it opens. It
 * reads, and changes nothing: a mail filter that opens every link in an email stops nothing.
 * Only the button on the page does.
 */
export async function linkFindsSearch(token: string): Promise<boolean> {
  return withSystem(async (tx) => (await byToken(tx, token)) !== null);
}

/**
 * UX-SR-43, Q83: "Unsubscribe", from any alert, with no sign-in: every search of the person the
 * email went to is set to send nothing. The searches stay on Saved, where each can be switched
 * back on. A link whose search has been removed does nothing, and says the same.
 */
export async function stopAlerts(token: string): Promise<{ stopped: number }> {
  return withSystem(async (tx) => {
    const found = await byToken(tx, token);
    if (!found) return { stopped: 0 };
    const stopped = await tx
      .update(savedSearches)
      .set({ frequency: 'off' })
      .where(and(eq(savedSearches.userId, found.userId), ne(savedSearches.frequency, 'off')))
      .returning({ id: savedSearches.id });
    if (stopped.length > 0) {
      await recordProfileEvent(tx, found.userId, 'profile.search_alerts_stopped', {
        searches: stopped.length,
      });
    }
    return { stopped: stopped.length };
  });
}

/** One of a person's saved searches, as Saved and Profile list it. */
export interface OwnSavedSearch {
  id: string;
  filters: SearchFilters;
  savedAt: Date;
  /** M86, UX-SR-46: instantly, daily, weekly, or never. */
  frequency: AlertFrequency;
  /** UX-SR-49: how many homes that fit were listed since they last opened it. */
  newHomes: number;
}

/**
 * A person's saved searches, oldest first. UX-SR-49: with each, how many homes that fit have
 * been listed since they last opened it (or saved it, or changed it). The count reads public
 * homes alone, as search does.
 */
export async function savedSearchesOf(userId: string, now = new Date()): Promise<OwnSavedSearch[]> {
  const rows = await withPerson(userId, (tx) =>
    tx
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
      .where(eq(savedSearches.userId, userId))
      .orderBy(asc(savedSearches.createdAt)),
  );
  const searches: OwnSavedSearch[] = [];
  for (const row of rows) {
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
  return searches;
}

const isId = (value: unknown): value is string =>
  typeof value === 'string' && /^[0-9a-f-]{36}$/.test(value);

/** UX-SR-46: Saved's choice on one search: instantly, daily, weekly, or never. */
export async function setSearchFrequency(
  userId: string,
  savedSearchId: unknown,
  frequency: unknown,
): Promise<void> {
  const to = alertFrequencySchema.safeParse(frequency);
  if (!to.success || !isId(savedSearchId)) return;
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
 * UX-SR-50: "Update saved search". A saved search takes new filters and stays the same search:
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
  if (!isId(savedSearchId)) return { ok: false, reason: 'not_found' };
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

/** Saved or Profile: "Remove" on a search. It goes at once. */
export async function removeSavedSearch(userId: string, savedSearchId: unknown): Promise<void> {
  if (!isId(savedSearchId)) return;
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

/** A search its renter keeps, as the search screen needs to know it. */
export interface KeptSearch {
  id: string;
  /** UX-SR-49: when they looked at it before this look: a home listed since is new to them. */
  seenBefore: Date;
}

/**
 * Whether this person keeps this search: the button then says it's saved. UX-SR-49: opening a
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
      .where(and(eq(savedSearches.userId, userId), eq(savedSearches.searchKey, key)));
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
      .where(and(eq(savedSearches.userId, userId), eq(savedSearches.searchKey, key))),
  );
  return Boolean(row);
}
