import { contextWords } from '@/domain/places/context';
import { curatedPlaces } from '@/domain/places/curated';
import { COUNTY_POPULATION } from '@/domain/places/counties';
import { parseRoutingKey, routingKeyAreaName } from '@/domain/places/eircode';
import { isArea, type Gazetteer, type Place, type PlaceKind } from '@/domain/places/gazetteer';
import { distanceMetres, distanceToLineMetres, type Point } from '@/domain/places/geo';
import { joinSurnames, normalise, queryWords } from '@/domain/places/normalise';
import { rankSuggestions } from '@/domain/places/suggest';
import { MAX_PLACES, WITHIN_KM } from './filters';
import { canonicalPlaceSlug, PLACE_SLUG } from './place-slug';

/**
 * UX-SR-4, UX-SR-5, M56, M113: "Where" in a search is one place from Gaff's own place index
 * (ADR-0018): a county, city, town, village, Dublin district or area, an Eircode routing key, or
 * a street, landmark or townland to search near. A search's address carries the place's slug.
 * Nothing typed is sent to a map or address provider (rule 10): the index is Gaff's own copy.
 *
 * Domain code never loads the index. The server passes a Gazetteer in (src/server/places).
 */

export { normalise };
export { canonicalPlaceSlug, LEGACY_PLACE_IDS, MAX_PLACE_SLUG, PLACE_SLUG } from './place-slug';
export type { Gazetteer, Place };

/**
 * What a search's place means:
 * - an area: the home's address names it (UX-SR-4);
 * - near: within a distance of a street, landmark or townland (M113);
 * - a routing key: the home's Eircode starts with it.
 */
export type SearchPlace =
  /** `plusMetres` (UX-SR-29): also the homes whose point is within this of the place's edge. */
  | { kind: 'area'; slug: string; place: Place; plusMetres?: number }
  | { kind: 'near'; slug: string; place: Place; withinMetres: number }
  | { kind: 'routing_key'; slug: string; routingKey: string; town: string | null };

/** M113: how far "near" reaches, by default: 1 km in Dublin or a city, 3 km elsewhere. */
export const NEAR_IN_A_CITY_METRES = 1000;
export const NEAR_ELSEWHERE_METRES = 3000;
/** Within this of a city's centre, a street is a city street. */
const CITY_REACH_METRES = 8000;

export function defaultNearMetres(place: Place, g: Gazetteer): number {
  if (place.county === 'Dublin') return NEAR_IN_A_CITY_METRES;
  const inCity = g.places.some(
    (p) => p.kind === 'city' && distanceMetres(p.centre, place.centre) <= CITY_REACH_METRES,
  );
  return inCity ? NEAR_IN_A_CITY_METRES : NEAR_ELSEWHERE_METRES;
}

/**
 * The place a slug names, or null if the index doesn't know it. `withinKm` is the renter's own
 * distance (M113, UX-SR-29). For a place to search near it is how far "near" reaches; without
 * it, the default for where the place is. For a town, village, district or neighbourhood it is
 * how far past the place the search also looks; without it, the place alone. A county, and an
 * Eircode area, take no distance.
 */
export function searchPlace(slug: string, g: Gazetteer, withinKm?: number): SearchPlace | null {
  const canonical = canonicalPlaceSlug(slug);
  const place = g.bySlug(canonical);
  const chosen =
    withinKm !== undefined && (WITHIN_KM as readonly number[]).includes(withinKm)
      ? withinKm * 1000
      : null;
  if (place && isArea(place)) {
    const plus = chosen !== null && takesDistance(place) ? { plusMetres: chosen } : {};
    return { kind: 'area', slug: canonical, place, ...plus };
  }
  if (place) {
    return {
      kind: 'near',
      slug: canonical,
      place,
      withinMetres: chosen ?? defaultNearMetres(place, g),
    };
  }
  const key = PLACE_SLUG.test(canonical) ? parseRoutingKey(canonical) : null;
  if (key) {
    // A Dublin district is its own place: "d06" is Dublin 6.
    const district = g.byRoutingKey(key);
    if (district) {
      const plus = chosen !== null ? { plusMetres: chosen } : {};
      return { kind: 'area', slug: district.slug, place: district, ...plus };
    }
    return { kind: 'routing_key', slug: key.toLowerCase(), routingKey: key, town: null };
  }
  return null;
}

/** UX-SR-29: a distance can be added round every place but a county, which is its own edge. */
export function takesDistance(place: Pick<Place, 'kind'>): boolean {
  return place.kind !== 'county';
}

/**
 * UX-SR-29: the places a search names, in the order it names them, each once. One the index
 * doesn't know is left out; a search whose places are all unknown looks nowhere.
 */
export function searchPlaces(
  slugs: readonly string[],
  g: Gazetteer,
  withinKm?: number,
): SearchPlace[] {
  const found = new Map<string, SearchPlace>();
  for (const slug of slugs) {
    const place = searchPlace(slug, g, withinKm);
    if (place && !found.has(place.slug)) found.set(place.slug, place);
  }
  return [...found.values()];
}

/**
 * UX-SR-29: what a distance means to a place. `near`: how far "near" reaches (a road, a
 * landmark, a townland). `area`: how far past the place the search also looks. `none`: nothing
 * (a county, an Eircode area).
 */
export type PlaceReach = 'near' | 'area' | 'none';

/** The same, from a place's kind alone, as a suggestion carries it. */
export function reachOfKind(kind: string): PlaceReach {
  if (kind === 'street' || kind === 'landmark' || kind === 'townland') return 'near';
  return kind === 'county' || kind === 'routing_key' ? 'none' : 'area';
}

export function reachOf(where: SearchPlace): PlaceReach {
  if (where.kind === 'near') return 'near';
  return where.kind === 'area' && takesDistance(where.place) ? 'area' : 'none';
}

/** Whether the renter's distance means anything to any of a search's places. */
export function usesDistance(places: readonly SearchPlace[]): boolean {
  return places.some((where) => reachOf(where) !== 'none');
}

/** "Rathgar", "Rathgar and Donnybrook", "Rathgar, Donnybrook and Ranelagh". */
export function placesLabel(labels: readonly string[]): string {
  if (labels.length <= 1) return labels[0] ?? '';
  return `${labels.slice(0, -1).join(', ')} and ${labels[labels.length - 1]}`;
}

const countyWords = (county: string) => (county === 'Dublin' ? 'Co. Dublin' : `Co. ${county}`);

/**
 * How a place is named on a chip, in the place search and in a saved search: "Ranelagh,
 * Dublin 6", "Bray, Co. Wicklow", "Co. Cork", "Near Highfield Road, Rathgar", "P17, Kinsale".
 */
export function placeLabel(where: SearchPlace): string {
  if (where.kind === 'routing_key') {
    const town = where.town ?? routingKeyAreaName(where.routingKey);
    return town ? `${where.routingKey}, ${town}` : `Eircode area ${where.routingKey}`;
  }
  // A name given in English and Irish ("Dingle / Daingean Uí Chúis") is named by the first.
  const place = { ...where.place, name: where.place.name.split(' / ')[0]! };
  if (where.kind === 'near') {
    const at = place.context ? contextWords(place.context).split(',')[0]!.trim() : '';
    return at && normalise(at) !== normalise(place.name)
      ? `Near ${place.name}, ${at}`
      : `Near ${place.name}`;
  }
  switch (place.kind) {
    case 'county':
      return place.county === 'Dublin' ? 'Dublin' : `Co. ${place.name}`;
    case 'district':
    case 'city':
      return place.name;
    case 'area':
      return place.context
        ? `${place.name}, ${contextWords(place.context)}`
        : `${place.name}, ${countyWords(place.county)}`;
    default:
      return `${place.name}, ${countyWords(place.county)}`;
  }
}

/**
 * The names a place goes by, normalised: its name (each side of a "/"), Irish name, aliases.
 * In an address, "Cork city" is also written "Cork"; in a sentence, "Cork" is the county.
 */
export function namesOf(place: Place, inAddress = false): string[] {
  const names = [
    place.name,
    ...place.name.split(' / '),
    place.irishName,
    ...(place.aliases ?? []),
  ].filter((n): n is string => Boolean(n));
  const said = names.map(normalise);
  if (place.kind === 'district' && place.routingKey) said.push(...districtWords(place.routingKey));
  if (place.kind === 'city' && inAddress) {
    said.push(...said.filter((n) => n.endsWith(' city')).map((n) => n.slice(0, -5)));
  }
  return [...new Set(said.filter(Boolean))];
}

const addressNames = new WeakMap<Place, string[]>();

/** A place's names as an address would write them, worked out once for each place. */
function addressNamesOf(place: Place): string[] {
  let names = addressNames.get(place);
  if (!names) {
    names = namesOf(place, true).map(streetName);
    addressNames.set(place, names);
  }
  return names;
}

/** "D06" is also "dublin 6", "dublin 06", "d6", "d 6" and "d06"; "D6W" is "dublin 6w" and "d6w". */
function districtWords(routingKey: string): string[] {
  const west = routingKey === 'D6W';
  const number = west ? '6' : String(Number(routingKey.slice(1)));
  const forms = west ? ['6w', '6 w'] : [number, number.padStart(2, '0')];
  return forms.flatMap((n) => [`dublin ${n}`, `d${n}`, `d ${n}`]);
}

/** Where `needle` (normalised) sits in `words`, as whole words. -1 if it doesn't. */
function wordIndex(words: readonly string[], needle: string): number {
  const parts = needle.split(' ');
  outer: for (let i = 0; i + parts.length <= words.length; i++) {
    for (let j = 0; j < parts.length; j++) if (words[i + j] !== parts[j]) continue outer;
    return i;
  }
  return -1;
}

/** What of a home a place is matched against: the home's own facts. */
export interface HomeAddress {
  addressLine1: string;
  addressLine2: string | null;
  area: string;
  county: string;
  eircode: string | null;
  /**
   * M125: where the home is on the map, as renters see it (`publicPoint`), or null when its
   * lister hasn't placed its pin. With one, a "near" search measures the distance from the
   * street or landmark (M113); without one, it reads the address.
   */
  point?: Point | null;
}

const routingKeyOf = (eircode: string | null): string | null =>
  eircode ? eircode.replace(/\s+/g, '').slice(0, 3).toUpperCase() : null;

/** A street's name in one form: "Highfield Rd" and "Highfield Road" are both "highfield road". */
export function streetName(street: string): string {
  const words = queryWords(street);
  return words
    .map((forms, i) => {
      if (forms.length === 1) return forms[0]!;
      // "St" is a street at the end of a name, and a saint anywhere else.
      return i === words.length - 1 ? forms[1]! : forms[forms.length - 1]!;
    })
    .join(' ');
}

const wordsOfHome = new WeakMap<HomeAddress, string[]>();

function addressWords(home: HomeAddress): string[] {
  const known = wordsOfHome.get(home);
  if (known) return known;
  // Each part of the address on its own, so "St" at the end of a part is that part's street.
  const words = [home.addressLine1, home.addressLine2 ?? '', home.area]
    .join(',')
    .split(',')
    .flatMap((part) => streetName(part).split(' '))
    .filter(Boolean);
  wordsOfHome.set(home, words);
  return words;
}

/**
 * BA-14: a home's address as search reads it, one word after another. The database reads an
 * address the same way (the SQL function `gaff_address_words`, ADR-0030), so a search can match
 * places in SQL; a test holds the two to the same words for generated addresses. This is the
 * rule; the SQL is its twin.
 */
export function addressWordsOf(home: Pick<HomeAddress, 'addressLine1' | 'addressLine2' | 'area'>) {
  return [home.addressLine1, home.addressLine2 ?? '', home.area]
    .join(',')
    .split(',')
    .flatMap((part) => streetName(part).split(' '))
    .filter(Boolean)
    .join(' ');
}

/** The metres from a home's point to a street's line or a landmark's centre. */
function metresFrom(place: Place, point: Point): number {
  return place.line?.length
    ? distanceToLineMetres(point, place.line)
    : distanceMetres(place.centre, point);
}

/**
 * Whether a home is in a search's place (UX-SR-4, "Matched against the home's address"):
 * - a county is the home's county;
 * - a Dublin district is its Eircode's routing key, or the district written in its address;
 * - a routing key is its Eircode's routing key;
 * - a city, town, village or area is its name in the address, in the same county;
 * - near a street, landmark or townland (M113): within the distance of it, measured from the
 *   home's point; for a home whose pin isn't placed, as far as the address allows: the street's
 *   name in the address, or the landmark's neighbourhood, in the same county and routing key.
 */
export function placeHasHome(where: SearchPlace, home: HomeAddress): boolean {
  const homeKey = routingKeyOf(home.eircode);
  if (where.kind === 'routing_key') return homeKey === where.routingKey;
  const { place } = where;
  // A distance doesn't stop at a county's edge: a home with a point is measured.
  if (where.kind === 'near' && home.point) {
    return metresFrom(place, home.point) <= where.withinMetres;
  }
  // UX-SR-29: past the place's own edge, as far as was asked, for a home with a point.
  if (
    where.kind === 'area' &&
    where.plusMetres !== undefined &&
    home.point &&
    distanceMetres(place.centre, home.point) <= place.radiusMetres + where.plusMetres
  ) {
    return true;
  }
  if (home.county !== place.county) return false;
  if (where.kind === 'near') {
    if (place.routingKey && homeKey && homeKey !== place.routingKey) return false;
    const words = addressWords(home);
    if (place.kind === 'landmark') {
      const at = place.context ? contextWords(place.context).split(',')[0]!.trim() : '';
      if (at && wordIndex(words, streetName(at)) >= 0) return true;
      return Boolean(place.routingKey && homeKey === place.routingKey);
    }
    return wordIndex(words, streetName(place.name)) >= 0;
  }
  if (place.kind === 'county') return true;
  if (place.routingKey && place.kind === 'district' && homeKey === place.routingKey) return true;
  const words = addressWords(home);
  return addressNamesOf(place).some((name) => wordIndex(words, name) >= 0);
}

/** The more specific a place, the better it says what the renter meant. */
const specificity: Record<PlaceKind, number> = {
  county: 0,
  city: 1,
  town: 1,
  village: 1,
  district: 2,
  area: 3,
  townland: 3,
  street: 4,
  landmark: 4,
};

/** Words before a place that make it a place: "in Rush", "near Trim", "county Clare". */
const CUES = new Set(['in', 'near', 'around', 'at', 'co', 'county', 'to', 'of']);

/**
 * Names of towns and counties that are also everyday words or first names. In a sentence, they
 * (and every village, and every area beyond the curated base) count only after a cue: "no rush"
 * isn't Rush, "Clare here" isn't County Clare.
 */
const EVERYDAY_NAMES = new Set([
  'clare',
  'kerry',
  'shannon',
  'douglas',
  'mahon',
  'rush',
  'marino',
  'sutton',
  'callan',
  'trim',
  'clones',
  'boyle',
  'virginia',
  'clara',
  'knock',
  'prosperous',
  'tallow',
  'milford',
  'newport',
  'enfield',
  'kells',
  'cashel',
]);

const curatedSlugs = new Set(curatedPlaces.map((p) => p.slug));

function needsCue(place: Place, name: string): boolean {
  if (place.kind === 'village') return true;
  if (place.kind === 'area' && !curatedSlugs.has(place.slug)) return true;
  return EVERYDAY_NAMES.has(name);
}

/**
 * UX-SR-3, UX-MT-12: the place a sentence names, if it names one of the index's areas. Where it
 * names several ("Ranelagh, Dublin 6"), the most specific wins, then one in a county the sentence
 * also names, then a curated place, then the bigger place and county, then the first said. A name
 * inside a longer one ("Dublin" in "Dublin 6W") is the longer one.
 */
export function placeInSentence(sentence: string, g: Gazetteer): Place | null {
  return placesSaid(sentence, g).best;
}

/** Words that join one place to the next: "Rathgar and Donnybrook", "Rathgar, Ranelagh or Milltown". */
const JOINS = new Set(['and', 'or', 'in', 'near', 'around']);

/** Whether `inner` is a place inside `outer`: Ranelagh is in Dublin 6, and both are in Dublin. */
function isWithin(inner: Place, outer: Place): boolean {
  if (inner.slug === outer.slug || inner.county !== outer.county) return false;
  if (outer.kind === 'county') return true;
  if (outer.kind === 'district') {
    return Boolean(outer.routingKey && inner.routingKey === outer.routingKey) || saysSo();
  }
  return (outer.kind === 'city' || outer.kind === 'town') && saysSo();
  function saysSo(): boolean {
    const context = inner.context ? ` ${normalise(inner.context)} ` : '';
    return namesOf(outer).some((name) => context.includes(` ${name} `));
  }
}

/**
 * UX-SR-29: the places a sentence names, in the order it says them (the one that says best what was meant is
 * `placeInSentence`). More than one counts only when the sentence joins them itself, "Rathgar
 * and Donnybrook" or "Rathgar, Ranelagh or Milltown", and never a place together with the place
 * it is in: "Ranelagh, Dublin 6" is Ranelagh. At most `MAX_PLACES`.
 */
export function placesInSentence(sentence: string, g: Gazetteer): Place[] {
  return placesSaid(sentence, g).places;
}

/** The places a sentence names, in the order it says them, and the one that says most. */
function placesSaid(sentence: string, g: Gazetteer): { best: Place | null; places: Place[] } {
  // Q60: surnames joined in the sentence and in each name, so "O Briensbridge" is the village.
  const words = joinSurnames(normalise(sentence)).split(' ').filter(Boolean);
  if (words.length === 0) return { best: null, places: [] };
  const found: Array<{ place: Place; at: number; end: number }> = [];
  for (const place of g.places) {
    for (const said of namesOf(place)) {
      const name = joinSurnames(said);
      const at = wordIndex(words, name);
      if (at < 0 || (needsCue(place, name) && !CUES.has(words[at - 1] ?? ''))) continue;
      found.push({ place, at, end: at + name.split(' ').length });
    }
  }
  const whole = found.filter(
    (one) =>
      !found.some(
        (other) =>
          other.at <= one.at && other.end >= one.end && other.end - other.at > one.end - one.at,
      ),
  );
  const counties = new Set(
    whole.filter((f) => f.place.kind === 'county').map((f) => f.place.county),
  );
  whole.sort(
    (a, b) =>
      specificity[b.place.kind] - specificity[a.place.kind] ||
      Number(counties.has(b.place.county)) - Number(counties.has(a.place.county)) ||
      Number(curatedSlugs.has(b.place.slug)) - Number(curatedSlugs.has(a.place.slug)) ||
      (b.place.population ?? 0) - (a.place.population ?? 0) ||
      (COUNTY_POPULATION[b.place.county] ?? 0) - (COUNTY_POPULATION[a.place.county] ?? 0) ||
      a.at - b.at,
  );
  const best = whole[0];
  if (!best) return { best: null, places: [] };
  // The others the sentence joins to it: each said once, where it is said, in the same county
  // as the best one when two places share a name.
  const said = new Map<number, { place: Place; at: number; end: number }>();
  for (const one of whole) {
    if (!said.has(one.at) || one === best) said.set(one.at, one);
  }
  const inOrder = [...said.values()].sort((a, b) => a.at - b.at);
  // Side by side counts as joined: a comma is gone by now, so "Rathgar, Ranelagh" is two words.
  const joined = (a: { end: number }, b: { at: number }) =>
    b.at >= a.end && words.slice(a.end, b.at).every((word) => JOINS.has(word));
  const run = [best];
  const start = inOrder.indexOf(best);
  for (let i = start + 1; i < inOrder.length && joined(inOrder[i - 1]!, inOrder[i]!); i++) {
    run.push(inOrder[i]!);
  }
  for (let i = start - 1; i >= 0 && joined(inOrder[i]!, inOrder[i + 1]!); i--) {
    run.unshift(inOrder[i]!);
  }
  const named = run.map((one) => one.place);
  // Never a place with the place it is in ("Rathgar, Dublin 6 and Donnybrook" is Rathgar and
  // Donnybrook), or the best one with a place inside it.
  const places = named.filter(
    (place) =>
      place === best.place ||
      !(isWithin(place, best.place) || named.some((other) => isWithin(other, place))),
  );
  // In the order they were said. Past the most a search may name, the best one is still kept.
  const kept = places.slice(0, MAX_PLACES);
  if (!kept.includes(best.place)) kept[kept.length - 1] = best.place;
  return { best: best.place, places: kept };
}

/**
 * States table, "Gaff didn't understand the words": the words tried as a place search. The best
 * area whose name matches what was typed; or, when only a near spelling does, nothing, with the
 * near spelling offered as "Did you mean …?".
 */
export function guessPlace(
  typed: string,
  g: Gazetteer,
): { place: Place | null; didYouMean: Place | null } {
  const ranked = rankSuggestions(typed, g.places);
  const best = ranked.groups[0]?.items[0]?.place ?? null;
  if (!best) return { place: null, didYouMean: null };
  return ranked.didYouMean ? { place: null, didYouMean: best } : { place: best, didYouMean: null };
}

/**
 * BA-14: what the database is asked, for a home to be in a search's place: the same rule as
 * `placeHasHome`, as plain values the search's SQL is built from (src/server/search/query.ts).
 * A test holds the SQL to `placeHasHome` for generated homes and places.
 */
export type PlacePlan =
  | { kind: 'routing_key'; routingKey: string }
  | {
      kind: 'area';
      county: string;
      /** A county: every home in it. */
      wholeCounty: boolean;
      /** A Dublin district: its Eircode's routing key, as well as its names. */
      districtKey: string | null;
      /** The names an address would write it by, each as `addressWordsOf` writes words. */
      names: string[];
      /** UX-SR-29: or a home with a point within this of the centre. Null: the place alone. */
      reach: { centre: Point; metres: number } | null;
    }
  | {
      kind: 'near';
      /** A home with a point: within this of the centre, or of the street's line. */
      withinMetres: number;
      centre: Point;
      line: Point[][] | null;
      /** A home without one: in this county, with this routing key if both have one, and… */
      county: string;
      routingKey: string | null;
      /** …one of these in its address, or (a landmark) its Eircode in the landmark's key. */
      names: string[];
      orRoutingKey: string | null;
    };

export function placePlan(where: SearchPlace): PlacePlan {
  if (where.kind === 'routing_key') return { kind: 'routing_key', routingKey: where.routingKey };
  const { place } = where;
  if (where.kind === 'near') {
    const landmark = place.kind === 'landmark';
    const at = landmark && place.context ? contextWords(place.context).split(',')[0]!.trim() : '';
    const said = landmark ? (at ? streetName(at) : '') : streetName(place.name);
    return {
      kind: 'near',
      withinMetres: where.withinMetres,
      centre: place.centre,
      line: place.line?.length ? place.line : null,
      county: place.county,
      routingKey: place.routingKey ?? null,
      names: said ? [said] : [],
      orRoutingKey: landmark ? (place.routingKey ?? null) : null,
    };
  }
  return {
    kind: 'area',
    county: place.county,
    wholeCounty: place.kind === 'county',
    districtKey: place.kind === 'district' ? (place.routingKey ?? null) : null,
    names: addressNamesOf(place).filter(Boolean),
    reach:
      where.plusMetres !== undefined
        ? { centre: place.centre, metres: place.radiusMetres + where.plusMetres }
        : null,
  };
}
