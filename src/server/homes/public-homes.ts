import {
  displayLine,
  displaySecond,
  displayCode,
  exactPin,
} from '@/server/lettings/listing-display';
import { type SQL, and, asc, desc, eq, inArray, isNotNull, isNull, or, sql } from 'drizzle-orm';
import { type Tx, withSystem } from '@/db/client';
import { addedHomes as lettings } from '@/db/added-homes';
import { developments, lettingFacts, lettingPhotos, organisations, unitTypes } from '@/db/schema';
import {
  type HomeFacts,
  type PublicLister,
  homeHref,
  homePageState,
  homeSummary,
  homeTitle,
  isPublicRef,
  listerMayShowHomes,
  placeOf,
  publicLister,
} from '@/domain/homes/home-page';
import { enquiriesClosed } from '@/domain/lettings/enquiries-close';
import { type MoreFacts, readMoreFacts, withUnitFacts } from '@/domain/lettings/more-facts';
import { placedPoint, publicPoint, shownApproximately } from '@/domain/map/pin';
import type { OrganisationKind } from '@/domain/organisations/kinds';
import { mayHaveLogo } from '@/domain/organisations/logo';
import type { Point } from '@/domain/places/geo';
import { COVER_WIDTH, SHOWN_WIDTH } from '@/domain/lettings/photo-files';
import { previewPhotoKey } from '@/domain/lettings/photos';
import { photoHref, photoSources, type KeptPhoto } from '@/ports/photo-store';

/**
 * THE PUBLIC QUERY for homes on Gaff (UX-LT-21, UX-LS-1, UX-LS-11): every live home whose lister
 * left "On gaff.ie" on, with a BER and a photo, not hidden, and listed by someone who may have it
 * live. Its card and its page come from here, and nothing else is in them: facts about the home,
 * the four fixed criteria, the lister as renters may know them, and the lister's own number for
 * "Call" (Q43). No renter, no owner, nothing about who has enquired, and no internal ID: a home
 * is known by its public reference.
 *
 * A visitor has no account and a search runs across every lister, so this reads as the system
 * (as `resolveAccessLink` does), and only through these columns. Search reads the same homes
 * through `publicHomesForSearch`, so a home is in search exactly when it has a page.
 */

/** A home's photo on its public page. Photos of homes only, served from Gaff's own address. */
export interface PublicPhoto {
  /** M43: at the width a page usually shows it. */
  src: string;
  /** M43: every size kept, for the browser to choose from. */
  srcSet?: string;
  /** M43: the small size, for a card in a list. */
  small: string;
  /** M43: the JPEG a link preview shows (`og:image`). */
  preview: string;
}

/** M43: a kept photo, as a public page loads it. */
export function publicPhotoOf(photo: KeptPhoto): PublicPhoto {
  const shown = photoSources(photo, SHOWN_WIDTH);
  return {
    ...shown,
    small: photoSources(photo, COVER_WIDTH).src,
    preview: photo.widths.length > 0 ? photoHref(previewPhotoKey(photo.storageKey)) : shown.src,
  };
}

/** A live home on Gaff, as its card and its page show it. */
export interface PublicHome {
  /** The page is at `homeHref(ref)`. */
  ref: string;
  href: string;
  home: HomeFacts;
  /** In the lister's order: the first is the cover. Never empty. */
  photos: PublicPhoto[];
  /** M44: floor plans, shown after the photos. */
  floorPlans: PublicPhoto[];
  lister: PublicLister;
  /** Q86, Q89: the lister's logo, named by the lister. Null: none, and always for a person. */
  logo: ListerLogo | null;
  /** Q43: the number renters can ring instead, as the lister gave it. Null: no "Call". */
  phone: string | null;
  /** When it went live: homes are newest first. */
  liveAt: Date;
  /**
   * UX-LP-5, M52 (BA-14): false once its lister has stopped taking enquiries. The page stays,
   * says so and has no "Ask to view"; the home is in no search (`openToEnquiries`).
   */
  askable: boolean;
  /** BA-15 (M33, M75): the development and type it belongs to. Null: a home on its own. */
  unit: PublicUnit | null;
}

/** Q86, Q89: a lister's logo as a page draws it: where it loads from, and whose it is. */
export interface ListerLogo {
  src: string;
  name: string;
}

/** An agency's or a landlord team's logo, where it has one. Never a private landlord's. */
export function listerLogoOf(lister: {
  kind: OrganisationKind;
  name: string;
  logoKey: string | null;
}): ListerLogo | null {
  if (!lister.logoKey || !mayHaveLogo(lister.kind)) return null;
  return { src: photoHref(lister.logoKey), name: lister.name.trim() };
}

/**
 * BA-15: a development's home, as renters may know it: the development's and the type's public
 * references (never their IDs), their names, and the home's own number, floor and floor area.
 */
export interface PublicUnit {
  developmentRef: string;
  developmentName: string;
  typeRef: string;
  typeName: string;
  unitLabel: string;
  floor: number | null;
  floorAreaSqm: number | null;
}

/** What a list of homes shows of one (UX-SR-6): the cover, the rent, one line, the date. */
export interface PublicHomeCard {
  href: string;
  title: string;
  line: string;
  photo: { src: string; alt: string };
  availableFrom: string;
}

export function homeCardOf(home: PublicHome): PublicHomeCard {
  return {
    href: home.href,
    title: home.home.more?.listing ? homeTitle(home.home) : home.home.addressLine1,
    line: home.home.more?.listing
      ? homeSummary(home.home)
      : `${homeSummary(home.home)} · ${home.home.area}`,
    // The address is beside it on the card, so the picture adds no words.
    photo: { src: home.photos[0]!.small, alt: '' },
    availableFrom: home.home.availableFrom,
  };
}

/**
 * UX-TS-1: the lister may have a home live (`goLiveGate`), as the database can say it: a
 * landlord's team; a private landlord who has confirmed it's them (Q47); or a confirmed agency
 * with its licence on the register. A test holds it to the gate for every kind of lister.
 */
const listerMayShow = and(
  // BA-10 (M107): not while Gaff's team has paused the lister's listings.
  isNull(organisations.listingsPausedAt),
  or(
    eq(organisations.kind, 'landlord'),
    and(eq(organisations.kind, 'private_landlord'), isNotNull(organisations.identityVerifiedAt)),
    and(
      eq(organisations.kind, 'agency'),
      sql`coalesce(trim(${organisations.psraLicenceNumber}), '') <> ''`,
      isNotNull(organisations.confirmedAt),
      isNull(organisations.licenceLapsedAt),
    ),
  ),
)!;

/** A floor plan alone isn't a photo of the home (M44). */
const hasAPhoto = sql`exists (select 1 from ${lettingPhotos} where ${lettingPhotos.lettingId} = ${lettings.id} and ${lettingPhotos.kind} = 'photo')`;

/** UX-LT-21, UX-LT-22: on gaff.ie, with a BER and a photo, not hidden, by a lister who may show it. */
export const onGaff = and(
  eq(lettings.onGaff, true),
  isNull(lettings.hiddenAt),
  // M49 (BA-13): a live home nobody confirmed has stepped back; a let one still says so.
  or(isNull(lettings.staleAt), eq(lettings.status, 'let')),
  isNotNull(lettings.berRating),
  hasAPhoto,
  listerMayShow,
)!;

/**
 * A home whose money is in is let to anyone looking, though its letting isn't finished until the
 * last job on its card is done.
 */
const isToLet = and(eq(lettings.status, 'live'), isNull(lettings.letAt))!;
const publicStatus = sql<
  (typeof lettings.$inferSelect)['status']
>`case when ${lettings.status} = 'live' and ${lettings.letAt} is not null then 'let' else ${lettings.status} end`;

const columns = {
  id: lettings.id,
  publicRef: lettings.publicRef,
  status: publicStatus,
  onGaff: lettings.onGaff,
  hiddenAt: lettings.hiddenAt,
  pageRemovedAt: lettings.pageRemovedAt,
  staleAt: lettings.staleAt,
  enquiriesCloseAt: lettings.enquiriesCloseAt,
  liveAt: lettings.liveAt,
  exactPin,
  addressLine1: displayLine,
  addressLine2: displaySecond,
  eircode: displayCode,
  latitude: lettings.latitude,
  longitude: lettings.longitude,
  pointSource: lettings.pointSource,
  area: lettings.area,
  county: lettings.county,
  monthlyRentCents: lettings.monthlyRentCents,
  availableFrom: lettings.availableFrom,
  propertyType: lettings.propertyType,
  bedrooms: lettings.bedrooms,
  bathrooms: lettings.bathrooms,
  furnished: lettings.furnished,
  parking: lettings.parking,
  berRating: lettings.berRating,
  description: lettings.description,
  moreFacts: lettings.moreFacts,
  criteria: lettings.criteria,
  noSmokingIndoors: lettings.noSmokingIndoors,
  listerKind: organisations.kind,
  listerName: organisations.name,
  psraLicenceNumber: organisations.psraLicenceNumber,
  confirmedAt: organisations.confirmedAt,
  licenceLapsedAt: organisations.licenceLapsedAt,
  identityVerifiedAt: organisations.identityVerifiedAt,
  listingsPausedAt: organisations.listingsPausedAt,
  phone: sql<string | null>`case
    when ${lettings.moreFacts} #>> '{listing,showPhone}' = 'false' then null
    when ${lettings.moreFacts} #>> '{listing,showPhone}' = 'true' then coalesce(${lettings.listingPhone}, ${organisations.phone})
    else ${organisations.phone}
  end`,
  logoKey: organisations.logoKey,
  // BA-15: the development and type it belongs to, by their public references.
  developmentRef: developments.publicRef,
  developmentName: developments.name,
  typeRef: unitTypes.publicRef,
  typeName: unitTypes.name,
  unitLabel: lettings.unitLabel,
  unitFloor: lettings.unitFloor,
  floorAreaSqm: unitTypes.floorAreaSqm,
};

function selectRows(tx: Tx, where: SQL) {
  return tx
    .select(columns)
    .from(lettings)
    .innerJoin(organisations, eq(organisations.id, lettings.organisationId))
    .leftJoin(developments, eq(developments.id, lettings.developmentId))
    .leftJoin(unitTypes, eq(unitTypes.id, lettings.unitTypeId))
    .where(where)
    .orderBy(desc(lettings.liveAt), desc(lettings.createdAt));
}

type Row = Awaited<ReturnType<typeof selectRows>>[number];

interface Loaded {
  row: Row;
  photos: PublicPhoto[];
  floorPlans: PublicPhoto[];
  facts: string[];
}

async function load(tx: Tx, where: SQL, limit?: number): Promise<Loaded[]> {
  const rows = limit ? await selectRows(tx, where).limit(limit) : await selectRows(tx, where);
  if (rows.length === 0) return [];
  const ids = rows.map((row) => row.id);
  const photos = await tx
    .select({
      lettingId: lettingPhotos.lettingId,
      storageKey: lettingPhotos.storageKey,
      widths: lettingPhotos.widths,
      kind: lettingPhotos.kind,
    })
    .from(lettingPhotos)
    .where(inArray(lettingPhotos.lettingId, ids))
    .orderBy(asc(lettingPhotos.position), asc(lettingPhotos.createdAt));
  // "Anything else renters often ask?", as set up. Answers to renters' questions stay off the
  // page: they were written for one conversation.
  const facts = await tx
    .select({ lettingId: lettingFacts.lettingId, answer: lettingFacts.answer })
    .from(lettingFacts)
    .where(
      and(
        inArray(lettingFacts.lettingId, ids),
        eq(lettingFacts.source, 'setup'),
        isNull(lettingFacts.retiredAt),
      ),
    )
    .orderBy(asc(lettingFacts.createdAt));
  return rows.map((row) => ({
    row,
    photos: photos
      .filter((photo) => photo.lettingId === row.id && photo.kind === 'photo')
      .map(publicPhotoOf),
    floorPlans: photos
      .filter((photo) => photo.lettingId === row.id && photo.kind === 'floor_plan')
      .map(publicPhotoOf),
    facts: facts.filter((fact) => fact.lettingId === row.id).map((fact) => fact.answer),
  }));
}

function listerOf(row: Row) {
  return {
    kind: row.listerKind,
    name: row.listerName,
    psraLicenceNumber: row.psraLicenceNumber,
    confirmedAt: row.confirmedAt,
    licenceLapsedAt: row.licenceLapsedAt,
    identityVerifiedAt: row.identityVerifiedAt,
    listingsPausedAt: row.listingsPausedAt,
  };
}

function stateOf({ row, photos }: Loaded) {
  return homePageState({
    status: row.status,
    onGaff: row.onGaff,
    berRating: row.berRating,
    photos: photos.length,
    hiddenAt: row.hiddenAt,
    pageRemovedAt: row.pageRemovedAt,
    staleAt: row.staleAt,
    listerMayShow: listerMayShowHomes(listerOf(row)),
  });
}

function factsOf({ row, facts }: Loaded): HomeFacts {
  return {
    addressLine1: row.addressLine1,
    area: row.area,
    county: row.county,
    monthlyRentCents: row.monthlyRentCents,
    availableFrom: row.availableFrom,
    propertyType: row.propertyType,
    bedrooms: row.bedrooms,
    bathrooms: row.bathrooms,
    furnished: row.furnished,
    parking: row.parking,
    berRating: row.berRating,
    description: row.description,
    criteria: row.criteria,
    noSmokingIndoors: row.noSmokingIndoors,
    facts,
    more: moreFactsOf(row),
  };
}

/**
 * BA-14 with BA-15: a home's own "more facts", and, for a development's home, the floor it is
 * on and its type's floor area where the lister hasn't said otherwise on the home itself. One
 * place, so a home's page says each once.
 */
function moreFactsOf(row: Loaded['row']): MoreFacts {
  return withUnitFacts(
    readMoreFacts(row.moreFacts),
    row.typeRef ? { floor: row.unitFloor, floorAreaSqm: row.floorAreaSqm } : null,
  );
}

function toPublicHome(loaded: Loaded): PublicHome {
  const { row, photos } = loaded;
  return {
    ref: row.publicRef,
    href: homeHref(row.publicRef),
    home: factsOf(loaded),
    photos,
    floorPlans: loaded.floorPlans,
    lister: publicLister(listerOf(row)),
    logo: listerLogoOf({ kind: row.listerKind, name: row.listerName, logoKey: row.logoKey }),
    phone: row.phone?.trim() || null,
    liveAt: row.liveAt ?? new Date(0),
    unit:
      row.developmentRef && row.developmentName && row.typeRef && row.typeName && row.unitLabel
        ? {
            developmentRef: row.developmentRef,
            developmentName: row.developmentName,
            typeRef: row.typeRef,
            typeName: row.typeName,
            unitLabel: row.unitLabel,
            floor: row.unitFloor,
            floorAreaSqm: row.floorAreaSqm,
          }
        : null,
    askable: !enquiriesClosed(row.enquiriesCloseAt),
  };
}

/**
 * What search matches a home on (UX-SR-4, UX-SR-5): where it is, and the same facts its page
 * shows. The second address line and the Eircode are here only to place the home in a town or a
 * Dublin district: search never shows them.
 */
export interface PlacedHome {
  home: PublicHome;
  addressLine2: string | null;
  eircode: string | null;
  /**
   * M125: where renters see it on the map: the lister's pin, or within about 150 metres of it
   * for a private landlord's home (`publicPoint`). Null: no pin yet, so it's in the list alone.
   */
  point: Point | null;
}

function publicPointOf(row: Row): Point | null {
  const placed = placedPoint(row);
  return placed && !row.exactPin ? publicPoint(placed, row.listerKind) : placed;
}

/**
 * BA-14 (UX-LP-5, M52), THE ONE "ENQUIRIES CLOSED" CONDITION: a home whose lister has stopped
 * taking enquiries keeps its page, which says so, but is in no search, place page, map, alert or
 * list of similar homes. `enquiriesClosed` (src/domain/lettings/enquiries-close.ts) is its rule.
 */
export const openToEnquiries = or(
  isNull(lettings.enquiriesCloseAt),
  sql`${lettings.enquiriesCloseAt} > now()`,
)!;

/** Every live home on Gaff, newest first, for search to match. The same homes as `publicHomes`. */
export async function publicHomesForSearch(): Promise<PlacedHome[]> {
  return withSystem((tx) => publicHomesForSearchIn(tx));
}

/**
 * The same, in a transaction the caller holds. BA-14: search itself asks the database
 * (src/server/search/query.ts); this whole list is what the tests hold that search to, read
 * through the domain's rules (`searchHomes`), and what the saved-search job reads.
 */
export async function publicHomesForSearchIn(tx: Tx): Promise<PlacedHome[]> {
  const loaded = await load(tx, and(isToLet, onGaff, openToEnquiries)!);
  return loaded
    .filter((home) => stateOf(home) === 'live')
    .map((home) => ({
      home: toPublicHome(home),
      addressLine2: home.row.addressLine2,
      eircode: home.row.eircode,
      point: publicPointOf(home.row),
    }));
}

/** What a search can ask of the homes on Gaff. WP-21 adds its filters here. */
export interface PublicHomesQuery {
  /** One home, by its public reference. */
  ref?: string;
  /** BA-15 (M75): a development's homes, by the development's public reference. */
  developmentRef?: string;
  limit?: number;
}

/** Live homes on Gaff, newest first: each one's card and page data, and nothing else. */
export async function publicHomes(query: PublicHomesQuery = {}): Promise<PublicHome[]> {
  if (query.ref !== undefined && !isPublicRef(query.ref)) return [];
  if (query.developmentRef !== undefined && !isPublicRef(query.developmentRef)) return [];
  const loaded = await withSystem((tx) =>
    load(
      tx,
      and(
        isToLet,
        onGaff,
        query.ref !== undefined ? eq(lettings.publicRef, query.ref) : undefined,
        query.developmentRef !== undefined
          ? eq(developments.publicRef, query.developmentRef)
          : undefined,
      )!,
      query.limit,
    ),
  );
  // The domain's rule has the last word, so the page and search can never disagree with it.
  return loaded.filter((home) => stateOf(home) === 'live').map(toPublicHome);
}

/** What a home's address shows (UX-LS-1, UX-LS-10): its page, "has been let", or nothing. */
export type PublicHomePage =
  | {
      state: 'live';
      home: PublicHome;
      privateHome: boolean;
      /**
       * Q89: where the page's map shows the home: the lister's pin, or for a private landlord's
       * home a point within about 150 metres of it, drawn as an area (`publicPoint`). Null: no
       * pin was placed, so the page has no map.
       */
      where: { point: Point; approximate: boolean } | null;
    }
  | {
      state: 'let';
      title: string;
      /** "Ranelagh": for "See other homes in Ranelagh". */
      place: string;
      /**
       * M73, M74 (BA-12): what similar homes are found by, and where its place's page is:
       * facts about the home and where search places it, as for `publicHomesForSearch`. Read on
       * the server only; the page shows none of it.
       */
      facts: LetHomeFacts;
    };

/** A let home's facts, for similar homes and its place (M73, M74). Nothing about any person. */
export interface LetHomeFacts {
  ref: string;
  addressLine1: string;
  addressLine2: string | null;
  area: string;
  county: string;
  eircode: string | null;
  point: Point | null;
  propertyType: string;
  bedrooms: number;
  rentCents: number;
}

function letPageOf({ row }: Loaded): PublicHomePage {
  return {
    state: 'let',
    title: homeTitle({ ...row, more: readMoreFacts(row.moreFacts) }),
    place: placeOf(row.area),
    facts: {
      ref: row.publicRef,
      addressLine1: row.addressLine1,
      addressLine2: row.addressLine2,
      area: row.area,
      county: row.county,
      eircode: row.eircode,
      point: publicPointOf(row),
      propertyType: row.propertyType,
      bedrooms: row.bedrooms,
      rentCents: row.monthlyRentCents,
    },
  };
}

/** A home's page by its public reference. Null: "not available", whatever the reason. */
export async function publicHomePage(ref: string): Promise<PublicHomePage | null> {
  if (!isPublicRef(ref)) return null;
  const [found] = await withSystem((tx) =>
    load(
      tx,
      and(eq(lettings.publicRef, ref), inArray(lettings.status, ['live', 'let']), onGaff)!,
      1,
    ),
  );
  if (!found) return null;
  const state = stateOf(found);
  if (state === 'live') return livePageOf(found);
  if (state === 'let') return letPageOf(found);
  return null;
}

function livePageOf(found: Loaded): PublicHomePage {
  return {
    state: 'live',
    home: toPublicHome(found),
    where: whereOf(found.row),
    privateHome: found.row.listerKind === 'private_landlord' && !found.row.developmentRef,
  };
}

function whereOf(row: Row): { point: Point; approximate: boolean } | null {
  const point = publicPointOf(row);
  return point ? { point, approximate: !row.exactPin && shownApproximately(row.listerKind) } : null;
}

/**
 * Saved (WP-23): the pages of several homes at once, by their public references, as each one's
 * own address would show it: live, "has been let", or missing (no page any more, whatever the
 * reason). The same rules as `publicHomePage`, read in one go.
 */
export async function publicHomePages(
  refs: readonly string[],
): Promise<Map<string, PublicHomePage>> {
  const wanted = [...new Set(refs.filter(isPublicRef))];
  const pages = new Map<string, PublicHomePage>();
  if (wanted.length === 0) return pages;
  const loaded = await withSystem((tx) =>
    load(
      tx,
      and(inArray(lettings.publicRef, wanted), inArray(lettings.status, ['live', 'let']), onGaff)!,
    ),
  );
  for (const found of loaded) {
    const state = stateOf(found);
    if (state === 'live') {
      pages.set(found.row.publicRef, livePageOf(found));
    } else if (state === 'let') pages.set(found.row.publicRef, letPageOf(found));
  }
  return pages;
}

/**
 * The letting behind a live home's public reference, for what a visitor does from its page
 * (asking to view, WP-22; reporting it, WP-26). Everything after it is scoped to the lister.
 */
export async function resolvePublicHome(ref: string): Promise<{
  organisationId: string;
  lettingId: string;
  rentCents: number;
  /** UX-LP-5 (BA-14): asking to view is closed; reporting and saving still work. */
  enquiriesClosed: boolean;
} | null> {
  if (!isPublicRef(ref)) return null;
  const [found] = await withSystem((tx) =>
    tx
      .select({
        organisationId: lettings.organisationId,
        lettingId: lettings.id,
        // M85: what Saved compares with, to say a saved home's rent has come down.
        rentCents: lettings.monthlyRentCents,
        enquiriesCloseAt: lettings.enquiriesCloseAt,
      })
      .from(lettings)
      .innerJoin(organisations, eq(organisations.id, lettings.organisationId))
      .where(and(eq(lettings.publicRef, ref), isToLet, onGaff)),
  );
  if (!found) return null;
  const { enquiriesCloseAt, ...home } = found;
  return { ...home, enquiriesClosed: enquiriesClosed(enquiriesCloseAt) };
}
