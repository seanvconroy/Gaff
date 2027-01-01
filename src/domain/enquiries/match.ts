import { counties } from '@/domain/lettings/new-letting';
import { advertIdFromUrl, type ParsedEnquiry } from './parse';

/** Lowercase words without accents or punctuation, padded so we only match whole words. */
function words(text: string): string {
  const plain = text
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
  return ` ${plain} `;
}

/** What people call one home in a building: "Apartment 4", "Apt. 4B", "Flat 2", "Unit 12". */
const UNIT = /\b(?:apartment|apt|flat|unit|studio|suite|room|no|number)\s+([a-z]?\d+[a-z]?)\b/g;

function unitsIn(padded: string): string[] {
  return [...padded.matchAll(UNIT)].map((found) => found[1]!);
}

/**
 * Whether an address is this home's. The home's first line must be there, whole words only, and
 * nothing may say it's another home at the same place: a different unit, or a number in front
 * ("Apartment 4, 12 Ranelagh Road" and "4, 12 Ranelagh Road" aren't "12 Ranelagh Road").
 */
function isThisHome(address: string, home: MatchableHome): boolean {
  const said = words(address);
  const line = words(home.addressLine1);
  const at = said.indexOf(line);
  if (at === -1 || line.trim() === '') return false;
  const before = said.slice(0, at + 1);
  const saidUnits = unitsIn(`${before}| ${said.slice(at + line.length - 1)}`);
  const ownUnits = unitsIn(words([home.unitLabel, home.addressLine2].filter(Boolean).join(' ')));
  if (saidUnits.some((unit) => !ownUnits.includes(unit))) return false;
  // One of several homes at this address, and the enquiry doesn't say which.
  if (ownUnits.some((unit) => !saidUnits.includes(unit))) return false;
  const justBefore = before.trim().split(' ').at(-1) ?? '';
  return !/^[a-z]?\d+[a-z]?$/.test(justBefore) || ownUnits.includes(justBefore);
}

/** "apartment 9 linden court" and "linden court": a building with its homes' numbers left out. */
const buildingOf = (line: string) => words(line.replace(/[,]/g, ' ')).replace(UNIT, ' ');

/**
 * Whether an address might be this home's, where it can't be told: one of them names a home in
 * the building and the other doesn't.
 */
function mightBeThisHome(address: string, home: MatchableHome): boolean {
  const own = [home.unitLabel, home.addressLine1, home.addressLine2].filter(Boolean).join(' ');
  const units = [unitsIn(words(address)).length > 0, unitsIn(words(own)).length > 0];
  if (units[0] === units[1]) return false;
  const building = buildingOf(home.addressLine1).replace(/\s+/g, ' ');
  return building.trim().length >= 5 && buildingOf(address).replace(/\s+/g, ' ').includes(building);
}

const DISTRICT = /\bdublin (\d{1,2}w?)\b/;
const countyIn = (padded: string) =>
  counties.find((county) => padded.includes(` ${county.toLowerCase()} `));
/** The names of places in an address, without its county or district. */
const placesIn = (padded: string) =>
  padded
    .split(' ')
    .filter((word) => /^[a-z]{3,}$/.test(word) && word !== 'county' && !countyIn(` ${word} `));

/**
 * Whether two addresses with the same first line are in the same place. "12 Main Street, Naas"
 * and "12 Main Street, Kells, Co. Meath" are two homes. Where what each says can't settle it
 * ("Drumcondra" and "Glasnevin"), it is null, and a person is asked.
 */
function samePlace(address: string, home: MatchableHome): boolean | null {
  const own = words([home.area, home.county].filter(Boolean).join(' '));
  const said = words(address);
  const at = said.indexOf(words(home.addressLine1));
  const rest = ` ${said.slice(at === -1 ? 0 : at + words(home.addressLine1).length).trim()} `;
  if (own.trim() === '' || rest.trim() === '') return true;
  const districts = [DISTRICT.exec(own)?.[1], DISTRICT.exec(rest)?.[1]];
  if (districts[0] && districts[1]) return districts[0] === districts[1];
  const named = [countyIn(own), countyIn(rest)];
  if (named[0] && named[1] && named[0] !== named[1]) return false;
  const [ours, theirs] = [placesIn(own), placesIn(rest)];
  if (ours.length === 0 || theirs.length === 0) return true;
  return ours.some((place) => theirs.includes(place)) ? true : null;
}

export interface MatchableHome {
  id: string;
  addressLine1: string;
  addressLine2?: string | null;
  unitLabel?: string | null;
  area?: string | null;
  county?: string | null;
  daftUrl: string | null;
  myhomeUrl: string | null;
}

export type HomeMatch =
  { kind: 'one'; id: string } | { kind: 'which'; ids: string[] } | { kind: 'none' };

/**
 * R6: which of the operator's homes an enquiry is about: by the advert's ID first, then by the
 * address. Only a single clear match counts. Where it might be one of theirs and can't be told
 * (two homes at nearly the same address, or a known address under a new advert), it says which
 * it might be, for a person to choose.
 */
export function matchHome(
  enquiry: Pick<ParsedEnquiry, 'advertId' | 'addressHint'> & Partial<Pick<ParsedEnquiry, 'portal'>>,
  subject: string,
  lettings: readonly MatchableHome[],
): HomeMatch {
  const advertsOf = (home: MatchableHome) =>
    (enquiry.portal === 'daft'
      ? [home.daftUrl]
      : enquiry.portal === 'myhome'
        ? [home.myhomeUrl]
        : [home.daftUrl, home.myhomeUrl]
    ).flatMap((url) => (url ? [advertIdFromUrl(url)].filter((id) => id !== null) : []));
  const byAdvert = enquiry.advertId
    ? lettings.filter((home) => advertsOf(home).includes(enquiry.advertId!))
    : [];
  if (byAdvert.length === 1) return { kind: 'one', id: byAdvert[0]!.id };
  const said =
    enquiry.addressHint ?? subject.replace(/^.*?\b(?:enquiry|inquiry)\b\s*[:–-]?\s*/i, '');
  // Two homes under one advert are told apart by the address.
  const possible = byAdvert.length > 1 ? byAdvert : lettings;
  const sure: string[] = [];
  const unsure: string[] = [];
  for (const home of possible) {
    const place = samePlace(said, home);
    if (place === false) continue;
    if (isThisHome(said, home)) {
      // A home whose own advert on that portal is another one isn't matched by its address.
      const otherAdvert =
        byAdvert.length === 0 && enquiry.advertId !== null && advertsOf(home).length > 0;
      (place && !otherAdvert ? sure : unsure).push(home.id);
    } else if (mightBeThisHome(said, home)) {
      unsure.push(home.id);
    }
  }
  if (sure.length === 1) return { kind: 'one', id: sure[0]! };
  const ids = [...sure, ...unsure];
  return ids.length > 0 ? { kind: 'which', ids } : { kind: 'none' };
}

/** The one home an enquiry is clearly about, or null. */
export function matchLetting(...args: Parameters<typeof matchHome>): string | null {
  const match = matchHome(...args);
  return match.kind === 'one' ? match.id : null;
}

/** R6: the same renter enquiring twice (say on Daft and on MyHome) is one application. */
export function isSameRenter(
  a: { emailNormalised: string; phoneE164: string | null },
  b: { emailNormalised: string; phoneE164: string | null },
): boolean {
  return (
    a.emailNormalised === b.emailNormalised || (a.phoneE164 !== null && a.phoneE164 === b.phoneE164)
  );
}
