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

export interface MatchableHome {
  id: string;
  addressLine1: string;
  addressLine2?: string | null;
  unitLabel?: string | null;
  daftUrl: string | null;
  myhomeUrl: string | null;
}

/**
 * R6: which of the operator's homes an enquiry is about: by the advert's ID first, then by the
 * address. Only a single clear match counts. A home whose own advert on that portal is another
 * one is never matched by its address: two homes in one building share most of theirs.
 */
export function matchLetting(
  enquiry: Pick<ParsedEnquiry, 'advertId' | 'addressHint'> & Partial<Pick<ParsedEnquiry, 'portal'>>,
  subject: string,
  lettings: readonly MatchableHome[],
): string | null {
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
  if (byAdvert.length === 1) return byAdvert[0]!.id;
  const said =
    enquiry.addressHint ?? subject.replace(/^.*?\b(?:enquiry|inquiry)\b\s*[:–-]?\s*/i, '');
  // Two homes under one advert are told apart by the address.
  const possible =
    byAdvert.length > 1
      ? byAdvert
      : lettings.filter((home) => !(enquiry.advertId && advertsOf(home).length > 0));
  const byAddress = possible.filter((home) => isThisHome(said, home));
  return byAddress.length === 1 ? byAddress[0]!.id : null;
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
