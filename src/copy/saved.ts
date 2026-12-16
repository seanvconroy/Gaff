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
  /** UX-SR-9, UX-SR-10, UX-SR-32: saving a search. */
  alert: {
    /** UX-SR-9: the empty state's one action. It opens the same sheet. */
    action: 'Tell me when one comes up',
    /** UX-SR-10: beside Filters, on every search: keep it, and hear about new homes. */
    chip: 'Save search',
    chipKept: 'Saved',
    /** What the saved chip opens. */
    chipKeptLabel: 'Search saved. Open your saved searches',
    sheetTitle: 'Save search',
    emailLabel: 'Your email',
    howOften: 'Email me new homes',
    save: 'Save search',
    saving: 'Saving',
    cancel: 'Cancel',
    emailProblem: 'Enter your email address, like name@example.ie.',
    tooMany: 'This address has too many searches waiting. Confirm one from your email first.',
    tooManySaved: 'You have 20 searches saved. Remove one on Saved to save this one.',
    failed: 'That didn’t save. Try again in a moment.',
    checkTitle: 'Check your email',
    check: (email: string) =>
      `We’ve sent a link to ${email}. Open it and confirm, and we’ll email you when a new home fits.`,
    done: 'Done',
    saved: 'Saved. We’ll email you when a new home fits.',
    savedQuietly: 'Saved. It’s on Saved, with no emails.',
    already: 'You already have this search saved.',
    kept: 'You’ll hear when one comes up',
    /** UX-SR-36: a saved search was opened and changed. */
    replaces: (words: string) => `You opened your saved search “${words}” and changed it.`,
    update: 'Update saved search',
    asNew: 'Save as a new search',
    updated: 'Search updated',
  },
  /** UX-SR-32: how often a search emails, as every place that asks says it. */
  howOften: {
    instant: 'As soon as one is listed',
    daily: 'Once a day, at 8am',
    weekly: 'Once a week, on Mondays at 8am',
    off: 'No emails',
  },
  /** UX-SR-29: the page the confirm link opens. Its button confirms. */
  confirm: {
    title: 'Confirm your search',
    text: {
      instant: 'We’ll email you as soon as a new home fits, and tell you about each home once.',
      daily:
        'We’ll email you once a day, at 8am, when a new home fits, and tell you about each home once.',
      weekly:
        'We’ll email you once a week, on Mondays at 8am, when a new home fits, and tell you about each home once.',
    },
    action: 'Confirm my search',
  },
  confirmed: {
    title: 'You’ll hear when one comes up',
    text: 'We’ll tell you about each home once.',
    stop: 'Every email has “Change how often” and “Stop these”.',
    action: 'See homes now',
  },
  expired: {
    title: 'This link has expired',
    text: 'A search that isn’t confirmed within a day is dropped. Search again, and press “Save search”.',
    action: 'Search homes',
  },
  /** UX-SR-29: the page "Stop these" opens. Its button stops them. */
  stop: {
    title: 'Stop these emails?',
    email: 'We’ll delete your saved searches, and won’t email you about new homes again.',
    profile: 'We won’t email you about new homes. Your searches stay on Saved.',
    action: 'Stop these emails',
    often: 'Change how often instead',
  },
  stopped: {
    title: 'These emails have stopped',
    email:
      'We’ve deleted your saved searches, so we won’t email you about new homes again. You can save a search again at any time.',
    profile:
      'We won’t email you about new homes. Your searches stay on your profile, where you can switch these emails back on.',
    action: 'Search homes',
  },
  /** UX-SR-29, UX-SR-32: the page "Change how often" opens. */
  often: {
    title: 'How often should we email you?',
    action: 'Save',
    stop: 'Stop these emails',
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
    alertsOn: 'We’ll email you when a new home fits one of your searches, each home once.',
    alertsOff: 'Emails about new homes are off. You can switch them on in Profile.',
    removedSearch: 'Search removed',
    savedOn: (date: string) => `Saved ${date}`,
    /** M85: what changed on a saved home since it was saved. */
    rentDown: (to: string, from: string) => `Rent down to ${to}, from ${from}`,
    newViewings: 'New viewing times added',
    /** UX-SR-35: homes that fit, listed since they last opened the search. */
    newHomes: (count: number) => `${count} new`,
    /** M86, UX-SR-32: how often each search emails: the label of its choice. */
    howOften: 'Emails',
    changedTo: {
      instant: 'You’ll hear as soon as one is listed',
      daily: 'You’ll hear once a day, at 8am',
      weekly: 'You’ll hear once a week, on Mondays at 8am',
      off: 'No emails for this search',
    },
  },
  /** M86, UX-SR-32: how often was changed from an alert. */
  frequencyChanged: {
    instant: {
      title: 'You’ll hear as soon as one is listed',
      text: 'We’ll email you within minutes of a new home that fits, each home once. You can change this on Saved.',
    },
    daily: {
      title: 'You’ll hear once a day',
      text: 'We’ll email you at 8am on any day a new home fits, each home once. You can change this on Saved.',
    },
    weekly: {
      title: 'You’ll hear once a week',
      text: 'We’ll email you at 8am on a Monday when a new home fits, each home once. You can change this on Saved.',
    },
    action: 'Search homes',
  },
  profile: {
    title: 'What you’re looking for',
    lead: 'Your saved searches. Search opens on any of them.',
    none: 'Nothing yet. Search, then press “Save search”.',
    alertsLabel: 'Email me when a new home fits',
    alertsHint: 'You choose how often for each search on Saved. Each home once.',
    alertsOn: 'Emails about new homes are on',
    alertsOff: 'Emails about new homes are off',
  },
} as const;

/**
 * UX-SR-10: the one email a signed-out person gets before anything else: confirm the address is
 * theirs. Until they do, the search sends nothing. NEW WORDING for the solicitor.
 */
export function confirmSearchEmail(input: {
  search: string;
  confirmUrl: string;
  /** How often they chose to hear. */
  frequency?: 'instant' | 'daily' | 'weekly';
}): AccountEmail {
  const when = {
    instant: 'as soon as a new home fits',
    daily: 'once a day, at 8am, when a new home fits',
    weekly: 'once a week, at 8am on a Monday, when a new home fits',
  }[input.frequency ?? 'instant'];
  return {
    subject: 'Confirm your search on Gaff',
    button: 'Confirm my search',
    text: [
      'Hello,',
      '',
      `You asked Gaff to tell you when a home comes up: ${input.search}.`,
      '',
      input.confirmUrl,
      '',
      `Once you confirm, we’ll email you ${when}. If you didn’t ask for this, there’s nothing to do: the search is dropped tomorrow.`,
      '',
      'Gaff',
    ].join('\n'),
  };
}

/** One home in an alert: public facts only, as its card says them. */
export interface AlertHome {
  /** "4 Harbour Road, Greystones, Co. Wicklow" */
  address: string;
  /** "2-bed apartment" */
  kind: string;
  /** "Greystones" */
  area: string;
  /** "€1,900 a month" */
  rent: string;
  /** "Free now", or "Free from Tuesday 1 December". */
  free: string;
  /** What the rent was, where its coming down is the news: "€1,950 a month". */
  rentWas: string | null;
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
  /** What happens next, and when the next email comes. */
  next: string;
  /** The quiet links at the foot: how often, and stop. */
  links: ReadonlyArray<{ label: string; url: string }>;
}

/** A home's rent in an alert: "€1,900 a month", or "€1,900 a month, down from €1,950 a month". */
export function alertRent(home: Pick<AlertHome, 'rent' | 'rentWas'>): string {
  return home.rentWas ? `${home.rent}, down from ${home.rentWas}` : home.rent;
}

const againWords = {
  instant: 'We’ll email you again as soon as another home fits.',
  daily: 'We’ll email you again at 8am on a day another home fits.',
  weekly: 'We’ll email you again at 8am on a Monday, when another home fits.',
} as const;

/**
 * UX-SR-10, M86, UX-SR-33, UX-SR-34: the alert. The homes that fit what the renter asked, each
 * with its rent, what it is, where, when it's free and its page; a rent that has come down says
 * so. It shows ten homes at most and says how many there are in all. Then the search itself,
 * "Change how often", and "Stop these". NEW WORDING for the solicitor.
 */
export function searchAlertEmail(input: {
  homes: readonly AlertHome[];
  /** How many more homes fit than are shown. */
  more?: number;
  /** Each search that found a home, in words. */
  searches: readonly string[];
  /** The first search's results on Gaff. */
  searchUrl: string;
  stopUrl: string;
  /** How these searches hear now. */
  frequency: 'instant' | 'daily' | 'weekly';
  /** Where how often is changed. */
  oftenUrl: string;
}): SearchAlertEmail {
  const total = input.homes.length + (input.more ?? 0);
  const one = total === 1;
  const first = input.homes[0]!;
  const lowered = input.homes.filter((home) => home.rentWas !== null).length;
  const what =
    input.searches.length === 1
      ? `what you asked for: ${input.searches[0]}`
      : 'what you asked for in your searches';
  const lead = one
    ? first.rentWas
      ? `The rent has come down on a home that fits ${what}.`
      : `A new home on Gaff fits ${what}.`
    : lowered === 0
      ? `${total} new homes on Gaff fit ${what}.`
      : `${total} homes on Gaff are new or lower in rent, and fit ${what}.`;
  const subject = one
    ? first.rentWas
      ? `Rent down: ${first.kind} in ${first.area}, now ${first.rent}`
      : `New: ${first.kind} in ${first.area}, ${first.rent}`
    : lowered === 0
      ? `${total} new homes fit your search`
      : `${total} homes fit your search`;
  const button = one
    ? 'See homes that fit'
    : input.more
      ? `See all ${total} homes`
      : 'See homes that fit';
  const next = `${
    one
      ? 'You can ask to view it on its page, and you’ll hear back either way.'
      : 'You can ask to view any of them on its page, and you’ll hear back either way.'
  } ${againWords[input.frequency]}`;
  const links = [
    { label: 'Change how often', url: input.oftenUrl },
    { label: 'Stop these', url: input.stopUrl },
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
        `${alertRent(home)} · ${home.kind} · ${home.address} · ${home.free}`,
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
