import { developmentCopy } from '@/copy/developments';
import { availableFrom, cardFacts, cardLine, cardWhere, rentParts } from '@/copy/search';
import { developmentHref, groupAlike } from '@/domain/developments/development';
import { CARD_PHOTOS } from '@/domain/lettings/photo-files';
import type { MapPin } from '@/domain/map/points';
import { inBBox, IRELAND, type BBox } from '@/domain/places/geo';
import type { SearchFilters } from '@/domain/search/filters';
import { irishToday, formatRent } from '@/lib/format';
import { type PublicHome, publicHomes } from '@/server/homes/public-homes';
import { searchOnGaff } from './query';
import { resolveSearch } from './where';

/**
 * M57, M117, M125: the search map's data. Pins are the homes that fit the search and have a
 * placed pin, at the point renters may see (`publicPoint`). Each pin is
 * the home's public reference, its point, its rent and its card's line: nothing about any
 * person, and nothing the home's own page doesn't already show.
 */

/** The map holds at most this many pins at once: past it, they come a view at a time. */
export const MAX_PINS = 2000;

export interface MapAnswer {
  points: MapPin[];
  /**
   * Every pin of the search is here, wherever the map looks: moving the map asks for nothing
   * more (Q69). False past `MAX_PINS`: then these are the pins of one view.
   */
  complete: boolean;
}

/**
 * The search whose homes the map's pins are: the search itself, without its map area. A map
 * area is only ever what the map showed when it last came to rest, so the pins around it are
 * the homes the list will show as the map moves there, and are on the map already when it does.
 */
export function pinsSearch(filters: SearchFilters): SearchFilters {
  const { box: _box, ...rest } = filters;
  return rest;
}

/**
 * The pins of a search. All of them, in the list's own order, when there are no more than
 * `most`; otherwise those in `view` (all of Ireland without one).
 */
export async function mapPins(
  filters: SearchFilters,
  view: BBox | null,
  most = MAX_PINS,
): Promise<MapAnswer> {
  const resolved = await resolveSearch(filters);
  // BA-14: through the same query as the list, the homes that fit and nothing else.
  const { fits } = await searchOnGaff(resolved.filters, resolved.g, {
    fitsOnly: true,
    noPhotos: true,
  });
  const pinned = fits.filter((home) => home.point);
  // BA-15 (M75): a development's alike homes are one pin, as they are one card: at the first of
  // them, with the lowest rent, its card naming how many (`mapCard`).
  const pins = groupAlike(pinned).map((group) =>
    group.kind === 'one'
      ? { home: group.home, rentCents: group.home.rentCents, title: cardLine(group.home) }
      : {
          home: group.homes[0]!,
          rentCents: Math.min(...group.homes.map((home) => home.rentCents)),
          title: `${developmentCopy.search.alike(group.homes.length)} · ${cardLine(group.homes[0]!)}`,
          // Q72: the pin says it is more than one home, and a count on the map counts them all.
          alike: group.homes.length,
        },
  );
  const complete = pins.length <= most;
  const shown = complete
    ? pins
    : pins.filter(({ home }) => inBBox(home.point!, view ?? IRELAND)).slice(0, MAX_PINS);
  return {
    points: shown.map(({ home, rentCents, title, ...more }) => ({
      id: home.id,
      lat: home.point!.lat,
      lng: home.point!.lng,
      rentCents,
      title,
      ...('alike' in more ? { alike: more.alike } : {}),
    })),
    complete,
  };
}

/**
 * M117: what a pin's card shows: the home's first photos to look through (the cover first, as
 * its card in the list has them), the rent, what the home is, where, and when it's available
 * (Q86).
 */
export interface MapCard {
  id: string;
  href: string;
  title: string;
  /** The end of the title a card reads at an ordinary weight: "a month". */
  per: string;
  /** "2 bed · 1 bath · Apartment" */
  facts: string;
  /** "Ranelagh, Dublin 6"; for a development's homes, its name first. */
  line: string;
  free: string;
  photos: Array<{ src: string }>;
}

/** UX-SR-6: a card's photos, at a card's size: the first few, never a floor plan (M44). */
const cardPhotosOf = (home: PublicHome): MapCard['photos'] =>
  home.photos.slice(0, CARD_PHOTOS).map((photo) => ({ src: photo.small }));

export async function mapCard(ref: string, now = new Date()): Promise<MapCard | null> {
  const [home] = await publicHomes({ ref, limit: 1 });
  if (!home) return null;
  if (home.unit) {
    // BA-15: a development's home stands for its type's free homes there, as its pin does.
    const unit = home.unit;
    const alike = (await publicHomes({ developmentRef: unit.developmentRef })).filter(
      (each) => each.unit?.typeRef === unit.typeRef,
    );
    if (alike.length > 1) {
      const soonest = alike.map((each) => each.home.availableFrom).sort()[0]!;
      return {
        id: home.ref,
        href: developmentHref(unit.developmentRef, unit.typeRef),
        title: developmentCopy.search.from(
          Math.min(...alike.map((each) => each.home.monthlyRentCents)),
        ),
        per: rentParts(0).per,
        facts: `${developmentCopy.search.alike(alike.length)} · ${cardFacts(home.home)}`,
        line: `${unit.developmentName} · ${cardWhere(home.home)}`,
        free: availableFrom(soonest, irishToday(now)),
        photos: cardPhotosOf(home),
      };
    }
  }
  return {
    id: home.ref,
    href: home.href,
    title: home.home.more?.listing ? cardWhere(home.home) : formatRent(home.home.monthlyRentCents),
    per: home.home.more?.listing ? '' : rentParts(0).per,
    facts: home.home.more?.listing ? formatRent(home.home.monthlyRentCents) : cardFacts(home.home),
    line: home.home.more?.listing ? cardFacts(home.home) : cardWhere(home.home),
    free: availableFrom(home.home.availableFrom, irishToday(now)),
    photos: cardPhotosOf(home),
  };
}
