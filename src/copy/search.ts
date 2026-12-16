import { describeStay, NO_PETS_DETAIL } from '@/domain/criteria/criteria';
import { furnishing } from '@/domain/lettings/new-letting';
import type { DropOffer } from '@/domain/search/count';
import {
  type BerBand,
  type FilterKey,
  type ListedDays,
  type MoveWhen,
  musts,
  type SearchFilters,
  type SearchOrder,
  type SearchType,
  type Stay,
} from '@/domain/search/filters';
import type { FactPoint, Miss } from '@/domain/search/match';
import { contextWords } from '@/domain/places/context';
import { normalise } from '@/domain/places/normalise';
import { formatDate, formatEuro, formatRent } from '@/lib/format';

/**
 * The words of the public site's first screen and of search (UX-SR-1 to UX-SR-9). Plain, warm
 * Irish English. Nothing here hurries anyone or describes who a home would suit (rule 3).
 */
export const searchCopy = {
  title: 'Search',
  question: 'What are you looking for?',
  /**
   * UX-SR-14, Q74: the empty box shows what can be typed, by example. They take turns, and rest
   * on the first. Each is a search Gaff reads in full (a test holds that), about a home and never
   * about a person (rule 3). `short` is the same kind of search in fewer words, for the box at
   * phone width: it must be read whole on a phone 360px wide (Q68).
   */
  examples: [
    { long: '2-bed in Ranelagh with a balcony under €2,000', short: '2-bed in Ranelagh' },
    { long: '1-bed apartment in Dublin 6 under €1,500', short: '1-bed under €1,500' },
    { long: 'Studio in Galway city, pets allowed', short: 'Galway, pets allowed' },
    { long: 'House in Cork with a garden and parking', short: 'Cork with a garden' },
  ],
  /** What a screen reader hears for the empty box, where the examples are drawn for everyone else. */
  placeholder: 'Area, road or what you’re looking for',
  search: 'Search',
  bar: {
    searchFor: 'Search for',
    didYouMean: 'Did you mean',
    found: (count: number) => (count === 1 ? '1 suggestion' : `${count} suggestions`),
    notFound: (typed: string) =>
      `We couldn’t find ‘${typed}’. Try a town, a road, a Dublin district or a county.`,
    clear: 'Clear the search box',
  },
  filters: 'Filters',
  /** UX-SR-17: said after the number on "Filters", for a screen reader: "3 in use". */
  inUse: 'in use',
  understood: 'What Gaff understood',
  /** States table: the words weren't understood. */
  unclear: 'Gaff didn’t understand that. Try an area or a road, like Ranelagh or Highfield Road.',
  close: 'Close to what you asked',
  /** UX-SR-15: no home is where they searched: the nearest that fit the rest. */
  nearest: 'The nearest homes',
  /** UX-SR-9. */
  empty: {
    title: 'No homes match yet.',
    text: 'Gaff is new, and homes are added every week.',
    action: 'Tell me when one comes up',
  },
  /** UX-SR-2: no home is live on Gaff at all. */
  noHomes: {
    title: 'No homes on Gaff yet.',
    text: 'Homes are added every week.',
  },
  loading: 'Finding homes',
  sheet: {
    /** Before the count is known. */
    show: 'Show homes',
    /** UX-SR-19: the count on the button, as each choice is made. */
    showCount: (homes: number) =>
      homes === 1 ? 'Show 1 home' : `Show ${homes.toLocaleString('en-IE')} homes`,
    /** UX-SR-20: no home fits: the button shows what is close instead. */
    showClosest: 'Show the closest homes',
    /** UX-SR-20: said above the offers to drop a filter. */
    none: 'No home has all of this yet.',
    clear: 'Clear all',
    remove: 'Remove',
  },
  labels: {
    where: 'Where',
    within: 'Within',
    box: 'Map area',
    shapes: 'Drawn area',
    beds: 'Bedrooms',
    exactBeds: 'Exactly this many',
    baths: 'Bathrooms',
    minRent: 'At least',
    maxRent: 'At most',
    moveIn: 'Move in from',
    moveWhen: 'Move in',
    stay: 'How long',
    people: 'People',
    pets: 'Do you have a pet?',
    type: 'Type of home',
    furnished: 'Furnishing',
    parking: 'Parking',
    outdoor: 'Outdoor space',
    garden: 'Private garden',
    washer: 'Washing machine',
    dishwasher: 'Dishwasher',
    dryer: 'Dryer',
    ensuite: 'En-suite',
    access: 'Ground floor or a lift',
    fibre: 'Fibre broadband',
    tour: 'Video tour',
    ber: 'Energy rating',
    listed: 'Listed',
  } satisfies Record<FilterKey, string>,
  /** UX-SR-18: the sheet's sections, in order. */
  groups: {
    rent: 'Rent a month',
    rooms: 'Rooms',
    move: 'Your move',
    musts: 'Must have',
  },
  /** UX-SR-17: the three chips that are always on the bar, before they are set. */
  pinned: { rent: 'Rent', beds: 'Bedrooms', moveIn: 'Move in' },
  /** UX-SR-18: "Must have" shows its first five, then the rest. */
  more: (count: number) => `Show ${count} more`,
  fewer: 'Show fewer',
  berHint: 'The BER. A is the cheapest to heat.',
  rentOrder: 'The least rent can’t be more than the most.',
  /** UX-SR-22: the order of the results. */
  orderBy: 'Order',
  orders: {
    newest: 'Newest first',
    rent: 'Lowest rent first',
    rent_desc: 'Highest rent first',
    soonest: 'Soonest to move into',
    nearest: 'Nearest first',
  } satisfies Record<SearchOrder, string>,
  /** UX-SR-27: on the photo of a home listed today. */
  newToday: 'New today',
  whereNotFound: 'Gaff doesn’t know that place yet. Try a town, a Dublin district or a county.',
  /** M56, M121: the place search under "Where". */
  where: {
    groups: {
      places: 'Places',
      streets: 'Streets',
      landmarks: 'Landmarks',
      recent: 'Recent searches',
      popular: 'Suggested',
    },
    /** Nothing matched what was typed: "We couldn’t find ‘Kinsael’". */
    notFound: (typed: string) => `We couldn’t find ‘${typed}’.`,
    didYouMean: 'Did you mean',
    found: (count: number) => (count === 1 ? '1 place found' : `${count} places found`),
  },
  /** States table: the words were nearly a place's name. */
  didYouMean: (place: string) => `Did you mean ${place}?`,
  peopleAny: 'Any',
  stays: {
    under_year: 'Under a year',
    year: 'A year',
    longer: 'Longer',
  } satisfies Record<Stay, string>,
  types: {
    apartment: 'Apartment',
    house: 'House',
    duplex: 'Duplex',
    studio: 'Studio',
  } satisfies Record<SearchType, string>,
  bedOptions: [
    { value: '1', label: '1+' },
    { value: '2', label: '2+' },
    { value: '3', label: '3+' },
    { value: '4', label: '4+' },
  ],
  bathOptions: [
    { value: '1', label: '1+' },
    { value: '2', label: '2+' },
    { value: '3', label: '3+' },
  ],
  /** UX-SR-16: for a renter with no date in mind. "date" opens the date itself. */
  moveOptions: [
    { value: 'now', label: 'Now' },
    { value: 'month', label: 'Within a month' },
    { value: 'date', label: 'Choose a date' },
  ],
  furnishOptions: [
    { value: 'yes', label: 'Furnished' },
    { value: 'no', label: 'Unfurnished' },
  ],
  berOptions: {
    A: 'A',
    B: 'B or better',
    C: 'C or better',
  } satisfies Record<BerBand, string>,
  listedOptions: {
    1: 'Today',
    3: 'Last 3 days',
    7: 'Last 7 days',
  } satisfies Record<ListedDays, string>,
  yesNo: [
    { value: 'yes', label: 'Yes' },
    { value: 'no', label: 'No' },
  ],
} as const;

/** M113: "Within 500 m", "Within 2 km". */
export function withinWords(km: number): string {
  return km < 1 ? `Within ${Math.round(km * 1000)} m` : `Within ${km} km`;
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

/** "2+ bedrooms" is two or more; "2 bedrooms" is exactly two. "4+" is four or more either way. */
const bedWords = (beds: number, exact = false) =>
  exact && beds < 4 ? plural(beds, 'bedroom', 'bedrooms') : `${beds}+ bedrooms`;

/** "Apartment, house or duplex". */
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
};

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
      return bedWords(filters.beds ?? 1, filters.exactBeds);
    case 'exactBeds':
      return searchCopy.labels.exactBeds;
    case 'baths':
      return `${filters.baths ?? 1}+ bathrooms`;
    case 'minRent':
      return rentWords({ minRent: filters.minRent });
    case 'maxRent':
      return rentWords({ maxRent: filters.maxRent });
    case 'moveIn':
      return `From ${formatDate(filters.moveIn ?? '', now)}`;
    case 'moveWhen':
      return moveWhenWords[filters.moveWhen ?? 'now'];
    case 'stay':
      return filters.stay === 'longer' ? 'Longer than a year' : searchCopy.stays[filters.stay!];
    case 'people':
      return plural(filters.people ?? 1, 'person', 'people');
    case 'pets':
      return filters.pets ? 'With a pet' : 'No pets';
    case 'type':
      return either((filters.type ?? []).map((type) => searchCopy.types[type]));
    case 'furnished':
      return filters.furnished === false ? 'Unfurnished' : 'Furnished';
    case 'ber':
      return `BER ${searchCopy.berOptions[filters.ber ?? 'A']}`;
    case 'listed':
      return listedWords[(filters.listed ?? 1) as ListedDays];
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

/**
 * UX-SR-3, UX-SR-17: what a search asks, as chips, in the order of `filterKeys`. The least and
 * the most rent are one chip, and so are the bedrooms with "exactly". A saved search is said in
 * the same words (src/copy/saved.ts).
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
    if (key === 'exactBeds') continue;
    if (key === 'minRent' || key === 'maxRent') {
      // One chip for the rent, where the first of the two stands.
      if (key === 'maxRent' && filters.minRent !== undefined) continue;
      chips.push({ key, label: rentWords(filters) });
      continue;
    }
    chips.push({ key, label: chipLabel(key, filters, now, placeName) });
  }
  return chips;
}

/** UX-SR-20: "Without ‘Dryer’: 3 homes". */
export function dropWords(offer: Pick<DropOffer, 'key' | 'homes'>): string {
  const names: Partial<Record<FilterKey, string>> = {
    minRent: 'the least rent',
    maxRent: 'the most rent',
    beds: 'bedrooms',
    baths: 'bathrooms',
    moveIn: 'the move-in date',
    moveWhen: 'the move-in date',
    stay: 'how long',
    people: 'the number of people',
    pets: 'a pet',
    type: 'the type of home',
    furnished: 'furnishing',
    ber: 'the energy rating',
  };
  const name = names[offer.key] ?? `‘${searchCopy.labels[offer.key]}’`;
  return `Without ${name}: ${homesCount(offer.homes).toLowerCase()}`;
}

/** What a home must have, in the order the sheet asks. */
export const mustOptions = musts.map((must) => ({ value: must, label: searchCopy.labels[must] }));

const typeWords: Record<string, string> = {
  apartment: 'apartment',
  house: 'house',
  duplex: 'duplex',
  studio: 'studio',
};

/** Where a home is, as a card says it: "Ranelagh, Dublin 6", "Bray, Co. Wicklow". */
function whereWords(home: { area: string; county: string }): string {
  if (` ${normalise(home.area)} `.includes(` ${normalise(home.county)} `)) return home.area;
  return `${home.area}, ${home.county === 'Dublin' ? 'Dublin' : `Co. ${home.county}`}`;
}

/** UX-SR-6: a card's one line: "2-bed apartment · Ranelagh, Dublin 6". */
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
  return `${kind} · ${whereWords(home)}`;
}

/** UX-SR-6: the date a home is free, in words. */
export function freeFrom(availableFrom: string, today: string, now = new Date()): string {
  return availableFrom <= today ? 'Free now' : `Free from ${formatDate(availableFrom, now)}`;
}

const stayAsked: Record<Stay, string> = {
  under_year: 'under a year',
  year: 'a year',
  longer: 'longer than a year',
};

function stayOffered(months: number): string {
  const stay = describeStay(months);
  return `${stay.charAt(0).toUpperCase()}${stay.slice(1)} or longer`;
}

const aType: Record<string, string> = {
  apartment: 'An apartment',
  house: 'A house',
  duplex: 'A duplex',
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
      if (miss.exact) return `${has}. You asked for exactly ${miss.asked}.`;
      return `${has}. You asked for ${miss.asked >= 4 ? '4 or more' : `${miss.asked} or more`}.`;
    }
    case 'baths':
      return `${miss.bathrooms === null ? 'Doesn’t say how many bathrooms' : plural(miss.bathrooms, 'bathroom', 'bathrooms')}. You asked for ${miss.asked} or more.`;
    case 'moveIn':
      return `Free from ${formatDate(miss.availableFrom, now)}. You asked for ${formatDate(miss.asked, now)}.`;
    case 'moveInBy':
      return `Move in by ${formatDate(miss.moveInBy, now)}. You asked for ${formatDate(miss.asked, now)}.`;
    case 'moveWhen':
      return `Free from ${formatDate(miss.availableFrom, now)}. You asked for ${miss.asked === 'now' ? 'now' : 'within a month'}.`;
    case 'stay':
      return `${stayOffered(miss.minStayMonths)}. You asked for ${stayAsked[miss.asked]}.`;
    case 'people':
      return `Up to ${plural(miss.maxOccupants, 'person', 'people')}. You asked for ${miss.asked}.`;
    case 'pets':
      return `${NO_PETS_DETAIL}. You said you have a pet.`;
    case 'furnished':
      return `${miss.furnished ? (furnishing[miss.furnished as keyof typeof furnishing] ?? 'Not furnished') : 'Furnishing not given'}. You asked for ${miss.asked ?? 'furnished'}.`;
    case 'parking':
      return `${miss.parking === 'none' ? 'No parking' : 'Parking not given'}. You asked for parking.`;
    case 'type':
      return `${aType[miss.propertyType] ?? 'Another kind of home'}. You asked for ${either(miss.asked.map((type) => (aType[type] ?? '').toLowerCase()))}.`;
    case 'ber':
      return `${miss.berRating === 'exempt' ? 'Exempt from a BER' : miss.berRating ? `BER ${miss.berRating}` : 'BER not given'}. You asked for ${berAsked[miss.asked]}.`;
    default:
      return factMissWords(miss.point, miss.said);
  }
}

/** The heart's name for a screen reader: "Save 2-bed apartment · Ranelagh, Dublin 6". */
export const saveLabel = (line: string) => `Save ${line}`;
