import { filterKeys, type SearchFilters } from '@/domain/search/filters';
import type { AccountEmail } from './account-emails';
import { chipsOf } from './search';

/**
 * The words of saved homes, saved searches and their alerts (UX-SR-9, UX-SR-10, UX-RH "Saved",
 * Profile's "What you're looking for"). Plain, warm Irish English. Nothing here hurries anyone,
 * recommends a home or describes who a home would suit (rule 3, Q36): an alert says a home fits
 * what the renter asked, and nothing more.
 */

/**
 * A saved search in words: its chips, as search shows them. "Greystones, Co. Wicklow · 2
 * bedrooms". `placeName` is its place as the index names it (src/server/places).
 */
export function searchWords(filters: SearchFilters, now = new Date(), placeName = ''): string {
  return chipsOf(filters, filterKeys, now, placeName)
    .map((chip) => chip.label)
    .filter(Boolean)
    .join(' · ');
}

export const savedCopy = {
  heart: {
    /** On a home's own page, where the address is the heading beside it. */
    page: 'Save this home',
    saved: 'Saved',
    removed: 'Removed from Saved',
    failed: 'That didn’t save. Try again in a moment.',
  },
  /** UX-SR-9, UX-SR-10, UX-SR-46: saving a search. */
  alert: {
    /**
     * UX-SR-9 (Q85): the empty state's primary action. It opens the same sheet as the chip, so
     * it has the same name: one thing, called one thing.
     */
    action: 'Save search',
    /** UX-SR-10: beside Filters, on every search: keep it, and hear about new homes. */
    chip: 'Save search',
    /** UX-SR-33: on a phone the chip says "Save"; "search" is still read out. */
    chipShort: 'Save',
    chipRest: 'search',
    chipKept: 'Saved',
    /** What the saved chip opens. */
    chipKeptLabel: 'Search saved. Open your saved searches',
    sheetTitle: 'Save search',
    howOften: 'Email alerts',
    save: 'Save search',
    saving: 'Saving',
    cancel: 'Cancel',
    tooManySaved: 'You have 20 searches saved. Remove one on Saved to save this one.',
    failed: 'That didn’t save. Try again in a moment.',
    saved: 'Search saved',
    already: 'You already have this search saved.',
    /** In place of that button once the search is saved, before "Manage alerts". */
    kept: 'Search saved.',
    /** UX-SR-50: a saved search was opened and changed. */
    replaces: (words: string) => `You opened your saved search “${words}” and changed it.`,
    update: 'Update saved search',
    asNew: 'Save as a new search',
    updated: 'Search updated',
  },
  /** UX-SR-46, Q83: how often a search emails, as every place that asks says it. */
  howOften: {
    instant: 'Instantly',
    daily: 'Daily',
    weekly: 'Weekly',
    off: 'Never',
  },
  /** UX-SR-43: the page "Unsubscribe" opens. Its button stops the emails. */
  stop: {
    title: 'Unsubscribe from these emails?',
    text: 'Your searches stay on Saved.',
    action: 'Unsubscribe',
    manage: 'Manage alerts',
  },
  stopped: {
    title: 'You’re unsubscribed',
    text: 'We won’t email you about new homes. You can switch alerts back on in Saved.',
    action: 'Search homes',
  },
  page: {
    title: 'Saved',
    homes: 'Homes',
    noHomes: 'Homes you save appear here. Tap the heart on any home.',
    searches: 'Searches',
    noSearches: 'Searches you save appear here. Search, then press “Save search”.',
    seeHomes: 'See homes',
    remove: 'Remove',
    let: 'This home has been let',
    gone: 'No longer on Gaff',
    search: 'Search homes',
    removedSearch: 'Search removed',
    /** M85: what changed on a saved home since it was saved. */
    rentDown: (to: string, from: string) => `Rent down to ${to}, from ${from}`,
    newViewings: 'New viewing times added',
    /** UX-SR-49: homes that fit, listed since they last opened the search. */
    newHomes: (count: number) => `${count} new`,
    /** UX-SR-46: the name of each search's choice of how often. */
    howOften: 'Email alerts',
    changed: 'Alerts updated',
  },
  profile: {
    title: 'What you’re looking for',
    lead: 'Your saved searches. Search opens on any of them.',
    none: 'Nothing yet. Search, then press “Save search”.',
  },
} as const;

/** One home in an alert: public facts only, as its card in search says them (Q86). */
export interface AlertHome {
  listingTitle?: string;
  /** "2-bed apartment": the subject names a single home by it. */
  kind: string;
  /** "Greystones" */
  area: string;
  /** "€1,900 a month" */
  rent: string;
  /** "2 bed · 1 bath · Apartment" */
  facts: string;
  /** "Greystones, Co. Wicklow" */
  where: string;
  /** "Available now", or "Available from 1 December". */
  free: string;
  url: string;
  /** Its first photo, as a JPEG a mail app can show. Null: the card has words alone. */
  photo: string | null;
}

/** The alert as it is written, and its parts for the laid-out email (`layOutAlertEmail`). */
export interface SearchAlertEmail extends AccountEmail {
  /** What it says first: how many homes, and the search they fit. */
  lead: string;
  homes: readonly AlertHome[];
  /** Where the one button leads: the search, on Gaff. */
  buttonUrl: string;
  /** What happens next. */
  next: string;
  /** The quiet links at the foot: manage, and unsubscribe. */
  links: ReadonlyArray<{ label: string; url: string }>;
}

/**
 * UX-SR-10, UX-SR-47, UX-SR-48, Q83: the alert. The homes that newly fit what the renter asked,
 * each as its card says it (Q86): its rent, what it is, where, when it's available, and its
 * page. It shows ten homes at most
 * and says how many there are in all. Then one button to the search, "Manage alerts" (Saved,
 * signed in) and "Unsubscribe" (no sign-in). NEW WORDING for the solicitor.
 */
export function searchAlertEmail(input: {
  homes: readonly AlertHome[];
  /** How many more homes fit than are shown. */
  more?: number;
  /** Each search that found a home, in words. */
  searches: readonly string[];
  /** The first search's results on Gaff. */
  searchUrl: string;
  /** Saved, where each search's alerts are set and a search is removed. */
  manageUrl: string;
  unsubscribeUrl: string;
}): SearchAlertEmail {
  const total = input.homes.length + (input.more ?? 0);
  const one = total === 1;
  const first = input.homes[0]!;
  const what =
    input.searches.length === 1 ? `your search: ${input.searches[0]}` : 'your saved searches';
  const lead = one ? `A new home fits ${what}.` : `${total} new homes fit ${what}.`;
  const subject = one
    ? `New: ${first.listingTitle ?? first.kind + ' in ' + first.area}, ${first.rent}`
    : `${total} new homes fit your search`;
  const button = input.more ? `See all ${total} homes` : one ? 'See this search' : 'See all homes';
  const next = 'We’ll email you when another home fits.';
  const links = [
    { label: 'Manage alerts', url: input.manageUrl },
    { label: 'Unsubscribe', url: input.unsubscribeUrl },
  ];
  return {
    subject,
    button,
    lead,
    homes: input.homes,
    buttonUrl: input.searchUrl,
    next,
    links,
    text: [
      'Hello,',
      '',
      lead,
      '',
      ...input.homes.flatMap((home) => [
        `${home.rent} · ${home.facts} · ${home.where} · ${home.free}`,
        home.url,
        '',
      ]),
      ...(input.more ? [`And ${input.more} more. ${button}:`] : []),
      input.searchUrl,
      '',
      next,
      '',
      ...links.flatMap((link) => [`${link.label}: ${link.url}`, '']),
      'Gaff',
    ].join('\n'),
  };
}
