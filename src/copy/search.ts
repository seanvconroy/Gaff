import { describeStay, NO_PETS_DETAIL } from '@/domain/criteria/criteria';
import { furnishing } from '@/domain/lettings/new-letting';
import {
  type BerBand,
  type FilterKey,
  type Furnishing,
  type Lease,
  type ListedDays,
  type MoveWhen,
  musts,
  type SearchFilters,
  type SearchOrder,
  type SearchType,
} from '@/domain/search/filters';
import type { FactPoint, Miss } from '@/domain/search/match';
import { contextWords } from '@/domain/places/context';
import { normalise } from '@/domain/places/normalise';
import {
  formatDate,
  formatDayAndMonth,
  formatEuro,
  formatRent,
  formatShortDate,
  irishToday,
} from '@/lib/format';

/** Q85: a place nobody found, said one way wherever a place is typed: "No places match ‘Kinsael’." */
const noPlaces = (typed: string) => `No places match ‘${typed}’.`;

/**
 * The words of the public site's first screen and of search (UX-SR-1 to UX-SR-9). Plain, warm
 * Irish English. Nothing here hurries anyone or describes who a home would suit (rule 3).
 */
export const searchCopy = {
  title: 'Search',
  question: 'What are you looking for?',
  /**
   * UX-SR-14, Q81: the empty box shows what can be typed, by example. They take turns, and rest
   * on the first. Each is a search Gaff reads in full (a test holds that), about a home and never
   * about a person (rule 3). `short` is the same kind of search in fewer words, for the box at
   * phone width: it must be read whole on a phone 360px wide (Q68).
   *
   * Q85: each is short enough to take in at a glance, and between them they show what a search
   * can say: what a home is, where, the price, when, and something it has.
   */
  examples: [
    { long: '2 bed in Dublin 6 under €2,000', short: '2 bed in Dublin 6' },
    { long: 'Studio in Galway available now', short: 'Studio in Galway' },
    { long: 'House in Cork with parking', short: 'House in Cork' },
  ],
  /** What a screen reader hears for the empty box, where the examples are drawn for everyone else. */
  placeholder: 'Area, road or what you’re looking for',
  search: 'Search',
  bar: {
    searchFor: 'Search for',
    didYouMean: 'Did you mean',
    found: (count: number) => (count === 1 ? '1 suggestion' : `${count} suggestions`),
    notFound: (typed: string) => noPlaces(typed),
    clear: 'Clear the search box',
    chosen: 'Where',
    remove: (place: string) => `Remove ${place}`,
    /** The chip that stands for the places the box has no room for: "2 more places". */
    morePlaces: (count: number) => (count === 1 ? '1 more place' : `${count} more places`),
  },
  filters: 'Filters',
  /** UX-SR-17: said after the number on "Filters", for a screen reader: "3 in use". */
  inUse: 'in use',
  understood: 'What Gaff understood',
  /** States table: the words weren't understood. Then a near spelling, or what to try. */
  unclear: 'We couldn’t find that.',
  unclearTry: 'Try a town, an area or a road.',
  /** UX-SR-7: homes where the search looks that miss one thing it asked, each saying which. */
  close: 'Close matches',
  /** UX-SR-15: homes that fit everything asked but where: the nearest, each with how far. */
  nearest: 'Homes nearby',
  /**
   * UX-SR-9, UX-SR-59 (Q85): nothing fits. With close matches or homes nearby the title stands
   * alone over them; with neither, the text says what to try and what saving the search does.
   * A search that only says where has no filters to change, and says so in its own words.
   */
  empty: {
    title: 'No exact matches',
    text: 'Try changing or removing some filters, or searching a wider area. Save this search to get an email when a home matches.',
    titleHere: 'No homes here right now',
    textHere:
      'Try searching a wider area. Save this search to get an email when a home is listed here.',
    clear: 'Clear filters',
  },
  /**
   * UX-SR-60: under "Homes nearby" and on the map: widens the search to the map area that holds
   * them.
   */
  showNearby: 'Show homes nearby',
  /** UX-SR-2: no home is live on Gaff at all. */
  noHomes: {
    title: 'No homes listed right now',
    text: 'Check back soon.',
  },
  loading: 'Finding homes',
  sheet: {
    /** Before the count is known. */
    show: 'Show homes',
    /** UX-SR-19: the count on the button, as each choice is made. */
    showCount: (homes: number) =>
      homes === 1 ? 'Show 1 home' : `Show ${homes.toLocaleString('en-IE')} homes`,
    /** No home fits: the button shows what is close instead, and says nothing more (Q75). */
    showClosest: 'Show closest homes',
    /** Q75: one word, on the whole sheet and on a chip's own. */
    clear: 'Clear',
  },
  labels: {
    where: 'Where',
    within: 'Distance',
    box: 'Map area',
    shapes: 'Drawn area',
    minRent: 'Min',
    maxRent: 'Max',
    beds: 'Bedrooms',
    baths: 'Bathrooms',
    moveFrom: 'Earliest',
    moveTo: 'Latest',
    moveWhen: 'Move in',
    minLease: 'Lease length',
    maxLease: 'Lease length',
    pets: 'Pets considered',
    type: 'Type of home',
    furnishing: 'Furnishing',
    parking: 'Parking',
    outdoor: 'Outdoor space',
    garden: 'Private garden',
    washer: 'Washing machine',
    dryer: 'Dryer',
    dishwasher: 'Dishwasher',
    ensuite: 'En-suite',
    access: 'Ground floor or a lift',
    fibre: 'Fibre broadband',
    tour: 'Video tour',
    keywords: 'Keywords',
    ber: 'Energy rating',
    listed: 'Listed',
  } satisfies Record<FilterKey, string>,
  /** UX-SR-34: the sheet's sections, in order. */
  groups: {
    /** Q75: "Price", as everywhere else renters search. It is always the rent a month. */
    rent: 'Price',
    rooms: 'Rooms',
    beds: 'Bedrooms',
    baths: 'Bathrooms',
    move: 'Move in',
    musts: 'Features',
  },
  /** UX-SR-17, Q84: the two chips that are always on the bar, before they are set. */
  pinned: { rent: 'Price', beds: 'Bedrooms' },
  /** Q75: what is asked from and to is "Min" and "Max", as everywhere else renters search. */
  min: 'Min',
  max: 'Max',
  /** What an empty rent box says. */
  noMin: 'No min',
  noMax: 'No max',
  any: 'Any',
  /** A stepper's two buttons, for a screen reader: "Fewer bedrooms", "More bedrooms". */
  fewer: (what: string) => `Fewer: ${what}`,
  more: (what: string) => `More: ${what}`,
  /** Q84: the keywords box: what it takes, said in the box, and each keyword's own button. */
  keywords: {
    placeholder: 'Garage, short term',
    add: 'Add',
    remove: (keyword: string) => `Remove ${keyword}`,
  },
  /** Under the first few features. */
  showMore: 'Show more',
  moreFeatures: 'More features',
  showLess: 'Show less',
  /** Q75: the places a search names, in the search bar itself. */
  places: {
    /** What the box says once a place is in it: short, to fit beside the chips on a phone. */
    add: 'Add',
    remove: (place: string) => `Remove ${place}`,
    distance: 'Distance',
    /** The distance's first choice, round a town or neighbourhood. */
    only: 'This area only',
  },
  /** UX-SR-41: the two handles on the price chart, for a screen reader. */
  price: { lowest: 'Minimum price', highest: 'Maximum price' },
  /** UX-SR-31: the two dates, when they are the wrong way round. */
  dateOrder: 'The earliest day can’t be after the latest.',
  /** UX-SR-22: the order of the results. */
  orderBy: 'Order',
  orders: {
    newest: 'Newest first',
    rent: 'Lowest price first',
    rent_desc: 'Highest price first',
    soonest: 'Soonest to move into',
    nearest: 'Nearest first',
  } satisfies Record<SearchOrder, string>,
  /** UX-SR-27: on the photo of a home listed today. */
  newToday: 'New today',
  /** UX-SR-49: in a saved search, a home listed since its renter last looked. */
  newSince: 'New',
  /** M56, M121: the place search under "Where". */
  where: {
    groups: {
      places: 'Places',
      streets: 'Streets',
      landmarks: 'Landmarks',
      recent: 'Recent searches',
      /** Q85: the renter's own county, then Dublin and the other cities. */
      near: 'Near you',
      popular: 'Popular',
    },
    /** Nothing matched what was typed: "We couldn’t find ‘Kinsael’". */
    notFound: (typed: string) => noPlaces(typed),
    didYouMean: 'Did you mean',
    found: (count: number) => (count === 1 ? '1 place found' : `${count} places found`),
  },
  /** States table: the words were nearly a place's name. */
  didYouMean: (place: string) => `Did you mean ${place}?`,
  furnishings: {
    furnished: 'Furnished',
    part_furnished: 'Part furnished',
    unfurnished: 'Unfurnished',
  } satisfies Record<Furnishing, string>,
  types: {
    apartment: 'Apartment',
    studio: 'Studio',
    house: 'House',
  } satisfies Record<SearchType, string>,
  /** A lease's length, as a stepper and a chip say it. */
  leases: {
    3: '3 months',
    6: '6 months',
    9: '9 months',
    12: '1 year',
    24: '2 years',
    36: '3 years',
  } satisfies Record<Lease, string>,
  berOptions: {
    A: 'A',
    B: 'B or better',
    C: 'C or better',
  } satisfies Record<BerBand, string>,
  listedOptions: {
    1: 'Last 24 hours',
    3: 'Last 3 days',
    7: 'Last 7 days',
    14: 'Last 14 days',
    30: 'Last 30 days',
  } satisfies Record<ListedDays, string>,
} as const;

/** M113: "Within 500 m", "Within 2 km". */
export function withinWords(km: number): string {
  return km < 1 ? `Within ${Math.round(km * 1000)} m` : `Within ${km} km`;
}

/** UX-SR-29: "+ 500 m", "+ 2 km": how far past a place a search also looks. */
export function plusWords(km: number): string {
  return km < 1 ? `+ ${Math.round(km * 1000)} m` : `+ ${km} km`;
}

/**
 * UX-SR-29: where a search looks, on its one chip: its places, and the distance round them
 * where one was asked. "Rathgar and Donnybrook + 2 km"; "Near Highfield Road, Rathgar, within
 * 2 km".
 */
export function searchedWhere(
  placeName: string,
  within: number | undefined,
  near: boolean,
): string {
  if (within === undefined) return placeName;
  return near
    ? `${placeName}, ${withinWords(within).toLowerCase()}`
    : `${placeName} ${plusWords(within)}`;
}

/** M113, M57: the words of "Within" and of a map area, in the Filters sheet. */
export const distanceCopy = {
  /** A map area's sheet: there is nothing to set, only to remove. */
  box: 'Homes in the part of the map you’re looking at. Move the map to change it, or remove it to search everywhere.',
  /** UX-SR-13: a drawn area's sheet, the same. */
  shapes:
    'Homes inside what you drew on the map. Drag a corner on the map to reshape it, or remove it to search everywhere.',
} as const;

/** UX-SR-13: "Drawn area near Rathgar", "2 drawn areas near Rathgar". */
export function drawnAreaName(count: number, near: string | null): string {
  const areas = count === 1 ? 'Drawn area' : `${count} drawn areas`;
  return near ? `${areas} near ${near}` : areas;
}

/** UX-SR-15: "600 m away", "1.4 km away", "12 km away". */
export function awayWords(metres: number): string {
  if (metres < 950) return `${Math.max(50, Math.round(metres / 50) * 50)} m away`;
  const km = metres / 1000;
  return `${km < 10 ? Number(km.toFixed(1)) : Math.round(km)} km away`;
}

/** M121: "4 homes". */
export function homesCount(n: number): string {
  if (n === 0) return 'No homes';
  return n === 1 ? '1 home' : `${n.toLocaleString('en-IE')} homes`;
}

/**
 * M56, Q68: under a suggestion's name, where it is and nothing more: "Co. Cork", "Dublin 6",
 * "Kinsealy, Dublin 17". Enough to tell one Newtown from another. A Dublin district's name
 * already says where it is, so it has no second line; a county says that it is one, because
 * Cork is also a city.
 */
export function placeDescription(place: {
  kind: string;
  county: string;
  context?: string | null;
}): string {
  if (place.kind === 'county') return 'County';
  if (place.kind === 'district') return '';
  return place.context ? contextWords(place.context) : `Co. ${place.county}`;
}

const plural = (count: number, one: string, many: string) => `${count} ${count === 1 ? one : many}`;

/** "3 homes fit what you asked". */
export function fitHeading(count: number): string {
  return `${plural(count, 'home fits', 'homes fit')} what you asked`;
}

/**
 * The heading over the homes when the search asks nothing of a home but where it is: how many
 * there are (Q69). "9 homes", "1 home", and past a thousand, "Over 1,000 homes".
 */
export function homesHeading(count: number): string {
  return count > 1000 ? 'Over 1,000 homes' : homesCount(count);
}

/** Q75: a number of rooms is the least asked for: "2+ bedrooms". */
export const bedWords = (filters: Pick<SearchFilters, 'beds'>) => `${filters.beds ?? 1}+ bedrooms`;
export const bathWords = (filters: Pick<SearchFilters, 'baths'>) =>
  `${filters.baths ?? 1}+ bathrooms`;

/** "Apartment, studio or house". */
function either(words: readonly string[]): string {
  const lower = words.map((word, i) => (i === 0 ? word : word.toLowerCase()));
  return lower.length <= 1
    ? (lower[0] ?? '')
    : `${lower.slice(0, -1).join(', ')} or ${lower[lower.length - 1]}`;
}

const moveWhenWords: Record<MoveWhen, string> = {
  now: 'Move in now',
  month: 'Move in within a month',
};

const listedWords: Record<ListedDays, string> = {
  1: 'Listed today',
  3: 'Listed in the last 3 days',
  7: 'Listed in the last 7 days',
  14: 'Listed in the last 14 days',
  30: 'Listed in the last 30 days',
};

/** Q75: the lease asked for, on its chip: "Lease 6 months to 1 year", "Lease up to 1 year". */
export function leaseWords(filters: Pick<SearchFilters, 'minLease' | 'maxLease'>): string {
  const { minLease, maxLease: stay } = filters;
  const said = (months: Lease) => searchCopy.leases[months];
  if (minLease !== undefined && stay !== undefined) {
    return minLease === stay ? `Lease ${said(stay)}` : `Lease ${said(minLease)} to ${said(stay)}`;
  }
  if (minLease !== undefined) return `Lease from ${said(minLease)}`;
  return `Lease up to ${said(stay ?? 12)}`;
}

/** Q84: the keywords asked for, on their one chip: the keyword itself, or how many. */
export function keywordWords(filters: Pick<SearchFilters, 'keywords'>): string {
  const asked = filters.keywords ?? [];
  return asked.length === 1 ? `‘${asked[0]}’` : `${asked.length} keywords`;
}

/** "‘garage’", "‘garage’ or ‘short term’". */
const quotedEither = (words: readonly string[]) =>
  words.length <= 1
    ? `‘${words[0] ?? ''}’`
    : `${words
        .slice(0, -1)
        .map((word) => `‘${word}’`)
        .join(', ')} or ‘${words[words.length - 1]}’`;

/** Q75: the features asked for, on their one chip: the feature's own name, or how many. */
export function featureWords(filters: SearchFilters): string {
  const asked = musts.filter((must) => filters[must]);
  return asked.length === 1 ? searchCopy.labels[asked[0]!] : `${asked.length} features`;
}

/**
 * UX-SR-31: when a search asks to move in, short enough for a chip: "Move in now", "Move in
 * from 15 January", "Move in by 30 January", or both days, "Move in 15 to 30 January". The
 * year is said when it isn't this one.
 */
export function moveWords(
  filters: Pick<SearchFilters, 'moveFrom' | 'moveTo' | 'moveWhen'>,
  now = new Date(),
): string {
  const { moveFrom, moveTo, moveWhen } = filters;
  if (moveFrom !== undefined && moveTo !== undefined) {
    // The first day's month and year go unsaid where the second day's are the same.
    const sameMonth = moveFrom.slice(0, 7) === moveTo.slice(0, 7);
    const first = sameMonth
      ? String(Number(moveFrom.slice(8)))
      : formatShortDate(
          moveFrom,
          moveFrom.slice(0, 4) === moveTo.slice(0, 4) ? new Date(`${moveFrom}T12:00:00Z`) : now,
        );
    return `Move in ${first} to ${formatShortDate(moveTo, now)}`;
  }
  if (moveFrom !== undefined) return `Move in from ${formatShortDate(moveFrom, now)}`;
  if (moveTo !== undefined) return `Move in by ${formatShortDate(moveTo, now)}`;
  return moveWhenWords[moveWhen ?? 'now'];
}

/** UX-SR-16: "€1,800 to €2,400 a month", "Up to €2,400 a month", "From €1,800 a month". */
export function rentWords(filters: Pick<SearchFilters, 'minRent' | 'maxRent'>): string {
  const { minRent, maxRent } = filters;
  if (minRent !== undefined && maxRent !== undefined) {
    return `${formatEuro(minRent * 100)} to ${formatRent(maxRent * 100)}`;
  }
  if (minRent !== undefined) return `From ${formatRent(minRent * 100)}`;
  return `Up to ${formatRent((maxRent ?? 0) * 100)}`;
}

/**
 * UX-SR-3: each chip says what Gaff understood, as the PRD writes it. `placeName` is the
 * search's place as the index names it ("Ranelagh, Dublin 6"), from the server
 * (src/server/places): the search itself holds only the place's slug.
 */
export function chipLabel(
  key: FilterKey,
  filters: SearchFilters,
  now = new Date(),
  placeName = '',
): string {
  switch (key) {
    case 'where':
      return placeName;
    case 'within':
      return withinWords(filters.within ?? 1);
    case 'box':
      return searchCopy.labels.box;
    case 'shapes':
      return placeName || drawnAreaName(filters.shapes?.length ?? 1, null);
    case 'beds':
      return bedWords(filters);
    case 'baths':
      return bathWords(filters);
    case 'minRent':
    case 'maxRent':
      return rentWords(filters);
    case 'moveFrom':
    case 'moveTo':
    case 'moveWhen':
      return moveWords(filters, now);
    case 'minLease':
    case 'maxLease':
      return leaseWords(filters);
    case 'type':
      return either((filters.type ?? []).map((type) => searchCopy.types[type]));
    case 'furnishing':
      return either((filters.furnishing ?? []).map((each) => searchCopy.furnishings[each]));
    case 'ber':
      return `BER ${searchCopy.berOptions[filters.ber ?? 'A']}`;
    case 'listed':
      return listedWords[(filters.listed ?? 1) as ListedDays];
    case 'keywords':
      return keywordWords(filters);
    default:
      // What a home must have: its own name.
      return searchCopy.labels[key];
  }
}

/** A chip on the bar: one filter, or the two that are asked together (the rent; the bedrooms). */
export interface SearchChip {
  /** The filter it opens, and its key in a list. */
  key: FilterKey;
  label: string;
}

/** What is asked from and to, or between two days: one chip for each, where its first key stands. */
const TOGETHER: ReadonlyArray<readonly FilterKey[]> = [
  ['minRent', 'maxRent'],
  ['moveFrom', 'moveTo', 'moveWhen'],
  ['minLease', 'maxLease'],
];

/**
 * UX-SR-3, UX-SR-17: what a search asks, as chips, in the order of `filterKeys`. What is asked
 * from and to is one chip: the rent, the bedrooms, the bathrooms, and when to move in. A saved
 * search is said in the same words (src/copy/saved.ts).
 */
export function chipsOf(
  filters: SearchFilters,
  keys: readonly FilterKey[],
  now = new Date(),
  placeName = '',
): SearchChip[] {
  const chips: SearchChip[] = [];
  for (const key of keys) {
    if (filters[key] === undefined) continue;
    const group = TOGETHER.find((keys) => keys.includes(key));
    // One chip for the group, where the first of its keys in use stands.
    if (group && group.find((each) => filters[each] !== undefined) !== key) continue;
    chips.push({ key, label: chipLabel(key, filters, now, placeName) });
  }
  return chips;
}

/** What a home must have, in the order the sheet asks. */
export const mustOptions = musts.map((must) => ({ value: must, label: searchCopy.labels[must] }));

const typeWords: Record<string, string> = {
  apartment: 'apartment',
  house: 'house',
  studio: 'studio',
};

/** UX-SR-6: where a home is, as its card says it: "Ranelagh, Dublin 6", "Bray, Co. Wicklow". */
export function cardWhere(home: { area: string; county: string }): string {
  if (` ${normalise(home.area)} `.includes(` ${normalise(home.county)} `)) return home.area;
  return `${home.area}, ${home.county === 'Dublin' ? 'Dublin' : `Co. ${home.county}`}`;
}

/**
 * A home in one line, where it is named and not shown: what a heart saves, what a pin stands
 * for, an alert's subject. "2-bed apartment · Ranelagh, Dublin 6".
 */
export function cardLine(home: {
  bedrooms: number;
  propertyType: string;
  area: string;
  county: string;
}): string {
  const kind =
    home.propertyType === 'studio' || home.bedrooms === 0
      ? 'Studio'
      : `${home.bedrooms}-bed ${typeWords[home.propertyType] ?? 'home'}`;
  return `${kind} · ${cardWhere(home)}`;
}

const typeTitles: Record<string, string> = {
  apartment: 'Apartment',
  house: 'House',
  studio: 'Studio',
};

/**
 * UX-SR-6, Q86: what a home is, as its card says it: "2 bed · 1 bath · Apartment",
 * "Studio · 1 bath". Bathrooms are left out where the lister didn't say.
 */
export function cardFacts(home: {
  bedrooms: number;
  bathrooms: number | null;
  propertyType: string;
}): string {
  const baths = home.bathrooms ? [`${home.bathrooms} bath`] : [];
  if (home.propertyType === 'studio' || home.bedrooms === 0)
    return ['Studio', ...baths].join(' · ');
  return [`${home.bedrooms} bed`, ...baths, typeTitles[home.propertyType] ?? 'Home'].join(' · ');
}

/** UX-SR-6: a rent in two parts, for a card to weigh the figure: "€1,850", "a month". */
export function rentParts(cents: number): { figure: string; per: string } {
  return { figure: formatEuro(cents), per: 'a month' };
}

/** UX-SR-6, Q86: when a home can be moved into: "Available now", "Available from 1 December". */
export function availableFrom(from: string, today: string): string {
  return from <= today ? 'Available now' : `Available from ${formatDayAndMonth(from)}`;
}

/**
 * UX-SR-6, Q86: when a home was listed, as its card says it: "Listed today", "Listed yesterday",
 * "Listed 3 days ago", and from a week on its date, "Listed 2 December". By the day in Ireland.
 */
export function cardListed(liveAt: Date, now = new Date()): string {
  const day = (of: Date) => Date.parse(`${irishToday(of)}T00:00:00Z`);
  const days = Math.round((day(now) - day(liveAt)) / 86_400_000);
  if (days <= 0) return 'Listed today';
  if (days === 1) return 'Listed yesterday';
  if (days < 7) return `Listed ${days} days ago`;
  return `Listed ${formatDayAndMonth(liveAt)}`;
}

/**
 * UX-SR-6, Q86: a home's card in words, the same wherever it is shown: the list, the map, Saved,
 * an alert. One line a question, in the order a renter decides: how much, what, where, when it's
 * available, and when it was listed. Nothing names who lists it: an agency's logo does that,
 * where it has one.
 */
export function cardWords(
  home: {
    rentCents: number;
    bedrooms: number;
    bathrooms: number | null;
    propertyType: string;
    area: string;
    county: string;
    availableFrom: string;
    liveAt: Date;
  },
  now = new Date(),
) {
  return {
    rent: rentParts(home.rentCents),
    facts: cardFacts(home),
    where: cardWhere(home),
    available: availableFrom(home.availableFrom, irishToday(now)),
    listed: cardListed(home.liveAt, now),
    /** The home in one line, to name its heart and its photos. */
    line: cardLine(home),
  };
}

function stayOffered(months: number): string {
  const stay = describeStay(months);
  return `${stay.charAt(0).toUpperCase()}${stay.slice(1)} or longer`;
}

const aType: Record<string, string> = {
  apartment: 'An apartment',
  house: 'A house',
  studio: 'A studio',
};

/** UX-SR-23: each fact as a thing a home has ("a dishwasher"), and as a thing it hasn't. */
const factWords: Record<FactPoint, { has: string; hasnt: string; it: string }> = {
  outdoor: { has: 'outdoor space', hasnt: 'No outdoor space', it: 'it' },
  garden: { has: 'a garden of its own', hasnt: 'No garden of its own', it: 'one' },
  washer: { has: 'a washing machine', hasnt: 'No washing machine', it: 'one' },
  dishwasher: { has: 'a dishwasher', hasnt: 'No dishwasher', it: 'one' },
  dryer: { has: 'a dryer', hasnt: 'No dryer', it: 'one' },
  ensuite: { has: 'an en-suite', hasnt: 'No en-suite', it: 'one' },
  access: { has: '', hasnt: 'Upstairs, with no lift', it: '' },
  fibre: { has: 'fibre broadband', hasnt: 'No fibre broadband', it: 'it' },
  tour: { has: 'a video tour', hasnt: 'No video tour', it: 'one' },
};

/** UX-SR-23: "Doesn’t say whether it has outdoor space. You asked for it." */
function factMissWords(point: FactPoint, said: boolean): string {
  const words = factWords[point];
  if (point === 'access') {
    return said
      ? `${words.hasnt}. You asked for the ground floor or a lift.`
      : 'Doesn’t say whether it’s on the ground floor or has a lift. You asked for one of them.';
  }
  return said
    ? `${words.hasnt}. You asked for ${words.it}.`
    : `Doesn’t say whether it has ${words.has}. You asked for ${words.it}.`;
}

const berAsked: Record<BerBand, string> = { A: 'A', B: 'B or better', C: 'C or better' };

/**
 * UX-SR-7: the one point a close home misses, in words: what the home offers, then what was
 * asked. "Up to 2 people. You asked for 3."
 */
export function missWords(miss: Miss, now = new Date()): string {
  switch (miss.point) {
    case 'minRent':
      return `${formatRent(miss.rentCents)}. You asked for at least ${formatEuro(miss.asked * 100)}.`;
    case 'maxRent':
      return `${formatRent(miss.rentCents)}. You asked for up to ${formatEuro(miss.asked * 100)}.`;
    case 'beds': {
      const has = miss.bedrooms === 0 ? 'A studio' : plural(miss.bedrooms, 'bedroom', 'bedrooms');
      return `${has}. You asked for ${miss.asked} or more.`;
    }
    case 'baths':
      return `${miss.bathrooms === null ? 'Doesn’t say how many bathrooms' : plural(miss.bathrooms, 'bathroom', 'bathrooms')}. You asked for ${miss.asked} or more.`;
    case 'moveIn':
      return `Available from ${formatDate(miss.availableFrom, now)}. You asked for ${formatDate(miss.asked, now)} at the latest.`;
    case 'moveFrom':
      return `${miss.availableFrom <= irishToday(now) ? 'Available now' : `Available from ${formatDate(miss.availableFrom, now)}`}. You asked to move in from ${formatDate(miss.asked, now)}.`;
    case 'moveInBy':
      return `Move in by ${formatDate(miss.moveInBy, now)}. You asked for ${formatDate(miss.asked, now)}.`;
    case 'moveWhen':
      return `Available from ${formatDate(miss.availableFrom, now)}. You asked for ${miss.asked === 'now' ? 'now' : 'within a month'}.`;
    case 'lease': {
      const offered =
        miss.minStayMonths === null
          ? 'Doesn’t say its shortest lease'
          : stayOffered(miss.minStayMonths);
      const asked = searchCopy.leases[miss.asked];
      return `${offered}. You asked for ${miss.least ? 'at least' : 'up to'} ${asked}.`;
    }
    case 'pets':
      return `${NO_PETS_DETAIL}. You asked for pets considered.`;
    case 'furnishing':
      return `${miss.furnished ? (furnishing[miss.furnished as keyof typeof furnishing] ?? 'Furnishing not given') : 'Furnishing not given'}. You asked for ${either(miss.asked.map((each) => searchCopy.furnishings[each])).toLowerCase()}.`;
    case 'parking':
      return `${miss.parking === 'none' ? 'No parking' : 'Parking not given'}. You asked for parking.`;
    case 'type':
      return `${aType[miss.propertyType] ?? 'Another kind of home'}. You asked for ${either(miss.asked.map((type) => (aType[type] ?? '').toLowerCase()))}.`;
    case 'keywords':
      return `Doesn’t mention ${quotedEither(miss.missing)}. You asked for ${miss.missing.length === 1 ? 'it' : 'them'}.`;
    case 'ber':
      return `${miss.berRating === 'exempt' ? 'Exempt from a BER' : miss.berRating ? `BER ${miss.berRating}` : 'BER not given'}. You asked for ${berAsked[miss.asked]}.`;
    default:
      return factMissWords(miss.point, miss.said);
  }
}

/** The heart's name for a screen reader: "Save 2-bed apartment · Ranelagh, Dublin 6". */
export const saveLabel = (line: string) => `Save ${line}`;
