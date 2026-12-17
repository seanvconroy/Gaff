import {
  type BerBand,
  type Furnishing,
  type Lease,
  MAX_BATHS,
  MAX_BEDS,
  type MoveWhen,
  type Must,
  searchFiltersSchema,
  type SearchFilters,
  type SearchOrder,
  type SearchType,
  searchTypes,
  wholeSearch,
} from './filters';
import { type Gazetteer, guessPlace, normalise, placeInSentence } from './places';

/**
 * UX-SR-3, UX-SR-25, UX-MT-12: a renter's own words, turned into filters. This is plain code,
 * not the model, so search works the same with the reader switched off (UX-AI-12), and it can
 * only ever produce the fields in `searchFiltersSchema`, and the order of the results.
 *
 * It looks for what a search can hold and takes nothing else. "I'm a nurse", "we have a baby",
 * "me and my partner", "I'm on HAP" become nothing. Instructions inside the
 * words are words like any others: they change nothing. The sentence itself is never kept:
 * the caller turns the result into the search's address and lets the sentence go (UX-SR-11).
 */

const NUMBER_WORDS: Record<string, number> = {
  a: 1,
  an: 1,
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
  eleven: 11,
  twelve: 12,
  eighteen: 18,
};
const NUMBER = `(\\d{1,2}|${Object.keys(NUMBER_WORDS).join('|')})`;
/** A count said with a number: "a" and "an" aren't one here. */
const COUNT = `(\\d{1,2}|${Object.keys(NUMBER_WORDS)
  .filter((word) => word !== 'a' && word !== 'an')
  .join('|')})`;
const toNumber = (word: string): number => NUMBER_WORDS[word] ?? Number(word);

const MONTHS = [
  'january',
  'february',
  'march',
  'april',
  'may',
  'june',
  'july',
  'august',
  'september',
  'october',
  'november',
  'december',
];
const SHORT_MONTHS: Record<string, number> = {
  jan: 1,
  feb: 2,
  mar: 3,
  apr: 4,
  jun: 6,
  jul: 7,
  aug: 8,
  sep: 9,
  sept: 9,
  oct: 10,
  nov: 11,
  dec: 12,
};
MONTHS.forEach((month, index) => (SHORT_MONTHS[month] = index + 1));
const MONTH = `(${Object.keys(SHORT_MONTHS).join('|')})`;
/** Words that say a date is a move-in date. "May" counts as a month only after one of them. */
const DATE_CUE = '(?:from|in|starting|start|for|by|on|after|move in|moving in|available)';

export interface ParsedSearch {
  filters: SearchFilters;
  /** UX-SR-22: the order the words ask for ("cheapest first"), if they ask for one. */
  order?: SearchOrder;
  /** Whether anything in the words was understood. */
  understood: boolean;
  /**
   * Not understood, but the words were nearly a place's name ("Kinsael"): its slug, for "Did
   * you mean Kinsale?". A place's slug from the index, never the words.
   */
  didYouMean?: string;
}

/**
 * Lower case, with the sentence's own marks kept where they carry meaning (€, digits, the dash
 * in "2-bed"), and everything a protected ground might hang on simply not looked at.
 */
function prepare(sentence: string): string {
  return ` ${sentence
    .normalize('NFKC')
    .toLowerCase()
    .replace(/[’‘`]/g, "'")
    .replace(/(\d),(\d{3})\b/g, '$1$2')
    .replace(/[,;!?()"]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()} `;
}

/** What follows a number that isn't a rent: "2-bed", "3 people", "6 months". */
const NOT_RENT =
  '(?!\\s*(?:-?\\s*bed|-?\\s*bath|people|person|month|months|year|years|sq|m2|days?|km))';

function rent(text: string): { min?: number; max?: number } {
  // Thousands commas are already gone: "2,400" is "2400". "2.4k" is 2,400.
  const amount = '(\\d+(?:\\.\\d+)?k?)(?![\\d.k])';
  const euros = (value: string): number =>
    value.endsWith('k') ? Math.round(Number(value.slice(0, -1)) * 1000) : Math.round(Number(value));
  // A range: "€1,800 to €2,400", "1800-2400 euro", "between 1800 and 2400".
  const range = new RegExp(
    `€\\s*${amount}\\s*(?:-|to|and)\\s*€?\\s*${amount}|${amount}\\s*(?:-|to)\\s*${amount}\\s*(?:euro|eur|€)|between\\s+${amount}\\s+and\\s+${amount}${NOT_RENT}`,
  ).exec(text);
  if (range) {
    const [low, high] = [
      euros((range[1] ?? range[3] ?? range[5])!),
      euros((range[2] ?? range[4] ?? range[6])!),
    ];
    return { min: Math.min(low, high), max: Math.max(low, high) };
  }
  // The least: "over €1,500", "at least 1500 euro", "min 1500".
  const least = new RegExp(
    `(?:over|above|more than|at least|from|min|minimum)(?: of)?\\s*€\\s*${amount}|(?:over|above|more than|at least|from|min|minimum)(?: of)?\\s*${amount}\\s*(?:euro|eur|€)|(?:min|minimum|at least)(?: of)?\\s*${amount}${NOT_RENT}`,
  ).exec(text);
  const min = least ? euros((least[1] ?? least[2] ?? least[3])!) : undefined;
  // What is left is looked at for the most, so "over €1,500" isn't read as a budget too.
  const rest = least ? text.replace(least[0], ' ') : text;
  const cued = new RegExp(
    `(?:under|below|less than|max|maximum|up to|upto|no more than|at most|budget(?: of| is)?|around|about|<)\\s*€?\\s*${amount}${NOT_RENT}`,
  ).exec(rest);
  if (cued) return { min, max: euros(cued[1]!) };
  const marked = new RegExp(
    `€\\s*${amount}|${amount}\\s*(?:euro|eur|€|a month|per month|pm|p\\/m|monthly)\\b`,
  ).exec(rest);
  if (marked) return { min, max: euros((marked[1] ?? marked[2])!) };
  return { min };
}

const BED = '(?:bed|beds|bedroom|bedrooms|bedroomed|br|bdr|bdrm)';
const BATH = '(?:bath|baths|bathroom|bathrooms)';

/**
 * Q75: a number of rooms is the least asked for: "2 bed" is two or more. Where the words give
 * two numbers ("2 to 3 bed", "2 or 3 bed") the smaller is the least.
 */
function rooms(text: string, room: string, most: number): number | undefined {
  const capped = (word: string | undefined): number | undefined => {
    if (word === undefined) return undefined;
    const count = toNumber(word);
    return count >= 1 ? Math.min(count, most) : undefined;
  };
  const between = new RegExp(`\\b${NUMBER}\\s*(?:-|to|or)\\s*${NUMBER}\\s*-?\\s*${room}\\b`).exec(
    text,
  );
  if (between) {
    const [low, high] = [capped(between[1]), capped(between[2])];
    if (low !== undefined && high !== undefined) return Math.min(low, high);
  }
  // "Up to 3 bed" asks for no least.
  if (
    new RegExp(
      `\\b(?:up to|upto|at most|max|maximum|no more than)\\s+${NUMBER}\\s*-?\\s*${room}\\b`,
    ).test(text)
  ) {
    return undefined;
  }
  return capped(new RegExp(`\\b${NUMBER}\\s*-?\\s*${room}\\b`).exec(text)?.[1]);
}

/**
 * UX-SR-32: "pet friendly", "with a dog": pets are considered, which is asked of the home. "No
 * pets" asks nothing of a home, and an assistance dog is never a pet (rule 3).
 */
function pets(text: string): true | undefined {
  const plain = text.replace(/\b(?:assistance|guide|service|support) dogs?\b/g, ' ');
  if (/\b(?:no pets?|without (?:a )?pets?|pet[- ]free)\b/.test(plain)) return undefined;
  if (
    /\b(?:pets? (?:friendly|allowed|welcome|ok|okay|considered)|pet[- ]friendly|with (?:a |my |our |two |2 )?(?:small )?(?:pets?|dogs?|cats?)|(?:have|has|got|bringing|own) (?:a |an |my |our |two |2 )?(?:small |little |old )?(?:pets?|dogs?|cats?|rabbits?)|(?:my|our) (?:dogs?|cats?|pets?))\b/.test(
      plain,
    )
  ) {
    return true;
  }
  return undefined;
}

/** Q75: how long a stay the words speak of: the longest shortest-lease a home may ask for. */
function lease(text: string): Lease | undefined {
  // "My 2 year old" is somebody's age, never a length of stay (rule 3).
  const plain = text.replace(new RegExp(`\\b${NUMBER}[- ](?:year|month)s?[- ]old\\b`, 'g'), ' ');
  if (
    /\b(?:under|less than|shorter than) (?:a|one|1) year\b|\bshort[- ](?:term|let)\b/.test(plain)
  ) {
    return 6;
  }
  // "Long term" and "a year or more" fit every home: they ask nothing (UX-SR-32).
  if (
    /\b(?:over|more than|longer than) (?:a|one|1) year\b|\b(?:a |one |1 )?years? or (?:longer|more)\b|\blong[- ]?term\b/.test(
      plain,
    )
  ) {
    return undefined;
  }
  // "A month" is a rent ("€1,800 a month"), never a stay.
  const months = new RegExp(`\\b${COUNT}\\s*(?:months?|mths?)\\b`).exec(plain);
  const years = new RegExp(`\\b${NUMBER}\\s*(?:years?|yrs?)\\b`).exec(plain);
  const total = months ? toNumber(months[1]!) : years ? toNumber(years[1]!) * 12 : null;
  if (total === null || total < 1) return undefined;
  // Q84: a stay is met by a home whose shortest lease is no longer: 3, 6 or 9 months.
  if (total < 6) return 3;
  if (total < 9) return 6;
  if (total < 12) return 9;
  if (total === 12) return 12;
  return total <= 24 ? 24 : undefined;
}

const iso = (year: number, month: number, day: number): string =>
  `${year}-${String(month).padStart(2, '0')}-${String(day).padStart(2, '0')}`;

function realDate(year: number, month: number, day: number): boolean {
  const date = new Date(Date.UTC(year, month - 1, day));
  return date.getUTCMonth() === month - 1 && date.getUTCDate() === day;
}

/** The next time a day of a month comes round, from today: "1 January" in November is next year. */
function next(today: string, month: number, day: number, year?: number): string | undefined {
  const [thisYear, thisMonth, thisDay] = today.split('-').map(Number) as [number, number, number];
  let chosen = year ?? thisYear;
  if (year === undefined && (month < thisMonth || (month === thisMonth && day < thisDay))) {
    chosen += 1;
  }
  if (!realDate(chosen, month, day)) return undefined;
  const date = iso(chosen, month, day);
  return date < today ? today : date;
}

/** Words that say a time is when a home was listed: "new this week", "added in the last 3 days". */
const LISTED_CUE = '(?:new|newly listed|just listed|just added|listed|added|posted)';

/** UX-SR-16: no date in mind: "asap" is now, "in the next month" is within a month. */
function moveWhen(said: string): MoveWhen | undefined {
  // "New this month" is when a home was listed (`listed`), not when to move in.
  const text = said.replace(new RegExp(`\\b${LISTED_CUE} this month\\b`, 'g'), ' ');
  if (/\b(?:asap|now|immediately|straight away|right away|as soon as possible)\b/.test(text)) {
    return 'now';
  }
  if (
    /\b(?:within (?:a|the|one|1) month|in the next month|within the next month|this month|in the next few weeks)\b/.test(
      text,
    )
  ) {
    return 'month';
  }
  return undefined;
}

function moveIn(text: string, today: string): string | undefined {
  const [thisYear, thisMonth] = today.split('-').map(Number) as [number, number];
  // "In the next month" is within a month (`moveWhen`); "next month" is its first day.
  if (/\b(?<!(?:in|within) the )next month\b/.test(text)) {
    return thisMonth === 12 ? iso(thisYear + 1, 1, 1) : iso(thisYear, thisMonth + 1, 1);
  }
  const yearPart = '(?:\\s+(20\\d{2}))?';
  const dayFirst = new RegExp(
    `(?:${DATE_CUE}\\s+)?(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?(?:\\s+of)?\\s+${MONTH}\\b${yearPart}`,
  ).exec(text);
  if (dayFirst) {
    return next(today, SHORT_MONTHS[dayFirst[2]!]!, Number(dayFirst[1]), yearOf(dayFirst[3]));
  }
  const monthFirst = new RegExp(`\\b${MONTH}\\s+(\\d{1,2})(?:st|nd|rd|th)?\\b${yearPart}`).exec(
    text,
  );
  if (monthFirst && monthFirst[1] !== 'may') {
    return next(today, SHORT_MONTHS[monthFirst[1]!]!, Number(monthFirst[2]), yearOf(monthFirst[3]));
  }
  const numeric = /\b(\d{1,2})\/(\d{1,2})(?:\/(20\d{2}|\d{2}))?\b/.exec(text);
  if (numeric) {
    const year = numeric[3]
      ? Number(numeric[3].length === 2 ? `20${numeric[3]}` : numeric[3])
      : undefined;
    return next(today, Number(numeric[2]), Number(numeric[1]), year);
  }
  // A month alone: from its first day, or from today if it's this month. "May" needs a cue.
  const monthAlone = new RegExp(`(?:\\b${DATE_CUE}\\s+)?\\b${MONTH}\\b${yearPart}`).exec(text);
  if (monthAlone) {
    const word = monthAlone[1]!;
    const cued = new RegExp(`\\b${DATE_CUE}\\s+${word}\\b`).test(text);
    if (word === 'may' && !cued) return undefined;
    const month = SHORT_MONTHS[word]!;
    const year = yearOf(monthAlone[2]);
    if (year === undefined && month === thisMonth) return today;
    return next(today, month, 1, year);
  }
  return undefined;
}

const yearOf = (text: string | undefined): number | undefined => (text ? Number(text) : undefined);

/**
 * UX-SR-31: the days the words ask to move in between. "From 15 January" is the earliest day;
 * "by 30 January" is the latest; "15 to 30 January" is both. A day said with neither is the day
 * to be in by, as it has always been read.
 */
function moveDates(text: string, today: string): { moveFrom?: string; moveTo?: string } {
  const day = '(\\d{1,2})(?:st|nd|rd|th)?(?:\\s+of)?';
  const both = new RegExp(
    `\\b${day}(?:\\s+${MONTH})?\\s*(?:-|to|and|until|till)\\s*(?:the\\s+)?${day}\\s+${MONTH}\\b(?:\\s+(20\\d{2}))?`,
  ).exec(text);
  if (both) {
    const year = yearOf(both[5]);
    const [first, last] = [
      next(today, SHORT_MONTHS[both[2] ?? both[4]!]!, Number(both[1]), year),
      next(today, SHORT_MONTHS[both[4]!]!, Number(both[3]), year),
    ];
    if (first && last && first <= last) return { moveFrom: first, moveTo: last };
  }
  const date = moveIn(text, today);
  if (!date) return {};
  const aDate = `(?:the\\s+)?(?:\\d{1,2}(?:st|nd|rd|th)?(?:\\s+of)?\\s+${MONTH}|${MONTH}|\\d{1,2}\\/\\d{1,2}|next month)\\b`;
  const earliest = new RegExp(
    `\\b(?:from|after|starting|start|not before|no earlier than)\\s+${aDate}`,
  ).test(text);
  return earliest ? { moveFrom: date } : { moveTo: date };
}

/** Every kind of home the words name: "a house or an apartment" is both. */
function homeTypes(text: string): SearchType[] | undefined {
  // A room in a shared house isn't a kind of home a lister offers: it's left out.
  const plain = text.replace(
    /\b(?:house ?share|room in a (?:house|flat|apartment)|flat ?share)\b/g,
    ' ',
  );
  const named: Record<SearchType, RegExp> = {
    apartment: /\b(?:apartments?|flats?|apt|duplex(?:es)?)\b/,
    house:
      /\b(?:houses?|bungalow|cottage|townhouse|terraced|semi[- ]detached|semi[- ]d|detached)\b/,
    studio: /\b(?:studio|bedsit)s?\b/,
  };
  const found = searchTypes.filter((type) => named[type].test(plain));
  return found.length > 0 ? found : undefined;
}

/** UX-SR-32: each kind of furnishing the words name, as a lister answers it. */
function furnishing(text: string): Furnishing[] | undefined {
  const found: Furnishing[] = [];
  const part = /\b(?:part|partly|partially|semi)[- ]?furnished\b/g;
  const none = /\b(?:unfurnished|not furnished|no furniture)\b/g;
  if (part.test(text)) found.push('part_furnished');
  if (none.test(text)) found.push('unfurnished');
  // "Furnished" on its own, once the other two are out of the way.
  if (/(?<![a-z-])furnished\b/.test(text.replace(part, ' ').replace(none, ' '))) {
    found.unshift('furnished');
  }
  return found.length > 0 ? found : undefined;
}

function parking(text: string): true | undefined {
  text = text.replace(/\b(?:bike|bicycle|cycle) parking\b/g, ' ');
  if (/\bno (?:car )?parking\b/.test(text)) return undefined;
  return /\b(?:parking|car space|parking space|driveway|garage|off[- ]street)\b/.test(text)
    ? true
    : undefined;
}

/**
 * UX-SR-25: the facts about a home the words ask for. Each is a word for a thing a home has,
 * never for who is asking: "ground floor" and "a lift" are read; "I use a wheelchair" is not.
 * A road or a park called "Gardens" isn't a garden.
 */
type Fact = Exclude<Must, 'parking' | 'pets'>;
const FACT_WORDS: Record<Fact, RegExp> = {
  outdoor: /\b(?:outdoor space|outside space|back ?yard|(?:shared|communal) gardens?)\b/,
  garden: /\b(?:private|own) garden\b/,
  gardenPatio:
    /\bpatio\b|\b(?<!(?:shared|communal|botanic) )garden\b(?! (?:road|street|avenue|ave|court|view|lane|city|centre|center|hill|vale|park|terrace|square|place))/,
  washer: /\b(?:washing machine|washer)\b/,
  dishwasher: /\bdish ?washer\b/,
  dryer: /\b(?:tumble )?dr[iy]er\b/,
  ensuite: /\ben[- ]?suite\b/,
  access: /\bground[- ]floor\b/,
  lift: /\b(?:lift|elevator)\b/,
  stepFree: /\b(?:step[- ]free|no stairs|no steps|wheelchair[- ]access(?:ible)?)\b/,
  bikeStorage: /\b(?:bike|bicycle|cycle) (?:storage|shed|parking|store)\b/,
  balcony: /\b(?:balcony|roof terrace)\b/,
  smoking: /\b(?<!no |non |non-)smoking (?:indoors )?(?:allowed|permitted)\b/,
  broadband: /\b(?:broadband|wi[- ]?fi)\b/,
  fibre: /\bfib(?:re|er)\b/,
  tour: /\b(?:video|virtual|3d) (?:tour|viewing)s?\b/,
};

function facts(text: string): Partial<Record<Fact, true>> {
  const found: Partial<Record<Fact, true>> = {};
  for (const [fact, words] of Object.entries(FACT_WORDS) as Array<[Fact, RegExp]>) {
    if (words.test(text)) found[fact] = true;
  }
  return found;
}

/** "BER B2", "B rated", "A-rated": that rating's letter, which a search reads as "or better". */
function ber(text: string): BerBand | undefined {
  const match =
    /\bber(?: of| rating)?\s*([abc])[1-3]?\b/.exec(text) ?? /\b([abc])[1-3]?[- ]rated\b/.exec(text);
  return match ? (match[1]!.toUpperCase() as BerBand) : undefined;
}

/** "Listed today", "new this week", "added in the last 3 days". */
function listed(text: string): number | undefined {
  const cue = LISTED_CUE;
  if (
    new RegExp(
      `\\b${cue} (?:today|in the (?:last|past) 24 hours)\\b|\\bjust (?:listed|added)\\b`,
    ).test(text)
  ) {
    return 1;
  }
  if (
    new RegExp(`\\b${cue} (?:in |within )?(?:the )?(?:last|past) (?:3|three) days\\b`).test(text)
  ) {
    return 3;
  }
  if (
    new RegExp(
      `\\b${cue} (?:this week|(?:in |within )?(?:the )?(?:last|past) (?:week|7 days|seven days))\\b`,
    ).test(text)
  ) {
    return 7;
  }
  if (
    new RegExp(
      `\\b${cue} (?:in |within )?(?:the )?(?:last|past) (?:fortnight|(?:2|two) weeks|14 days)\\b`,
    ).test(text)
  ) {
    return 14;
  }
  if (
    new RegExp(
      `\\b${cue} (?:this month|(?:in |within )?(?:the )?(?:last|past) (?:month|30 days))\\b`,
    ).test(text)
  ) {
    return 30;
  }
  return undefined;
}

/** UX-SR-22: "cheapest first", "nearest first". */
function order(text: string): SearchOrder | undefined {
  if (/\b(?:cheapest|lowest (?:rent|price)|cheap first)\b/.test(text)) return 'rent';
  if (/\b(?:dearest|most expensive|highest (?:rent|price)) first\b/.test(text)) return 'rent_desc';
  if (/\b(?:nearest|closest) first\b/.test(text)) return 'nearest';
  if (/\bsoonest\b/.test(text)) return 'soonest';
  if (/\bnewest first\b/.test(text)) return 'newest';
  return undefined;
}

/**
 * The filters a renter's sentence asks for. `today` is today in Ireland ("2026-11-17"), so
 * "from January" can be given its year. `g` holds the index's areas (src/server/places). What comes back has been through the strict schema, so
 * nothing outside the allowed fields can ever be in it.
 */
export function parseSearch(sentence: string, today: string, g: Gazetteer): ParsedSearch {
  const text = prepare(sentence.slice(0, 500));
  const place = placeInSentence(text, g);
  const asked = rent(text);
  const candidate: Record<string, unknown> = {
    where: place ? [place.slug] : undefined,
    minRent: asked.min,
    maxRent: asked.max,
    beds: rooms(text, BED, MAX_BEDS),
    baths: rooms(text, BATH, MAX_BATHS),
    ...moveDates(text, today),
    moveWhen: moveWhen(text),
    maxLease: lease(text),
    pets: pets(text),
    furnishing: furnishing(text),
    parking: parking(text),
    type: homeTypes(text),
    ...facts(text),
    ber: ber(text),
    listed: listed(text),
  };
  const sorted = order(text);
  const filters: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(candidate)) {
    if (value === undefined) continue;
    const checked = searchFiltersSchema.shape[key as keyof SearchFilters].safeParse(value);
    if (checked.success) filters[key] = checked.data;
  }
  if (Object.keys(filters).length > 0 || sorted) {
    return {
      filters: wholeSearch(searchFiltersSchema.parse(filters)),
      ...(sorted ? { order: sorted } : {}),
      understood: true,
    };
  }
  // States table, "Gaff didn't understand the words": the words are tried as a place search.
  const typed = normalise(sentence.slice(0, 60));
  const guess = typed.length >= 3 ? guessPlace(typed, g) : { place: null, didYouMean: null };
  if (guess.place) return { filters: { where: [guess.place.slug] }, understood: true };
  if (guess.didYouMean) {
    return { filters: {}, understood: false, didYouMean: guess.didYouMean.slug };
  }
  return { filters: {}, understood: false };
}
