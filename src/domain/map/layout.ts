import { distanceMetres } from '@/domain/places/geo';
import { homesIn, type MapPin, type PinGroup } from './points';

/**
 * M117 (Q72): how the homes in view are drawn. A pin always says what it stands for, and there
 * are three things it can stand for:
 *
 * - **One home**: its rent, "€1,850". Pressing it opens the home's card.
 * - **The homes at one place** (flats in one house, a development, next-door homes that going in
 *   could never set apart): the lowest of their rents and a plus, "€1,850+". Pressing it lists
 *   them.
 * - **Homes too close to show apart at this zoom**: how many, "24". Pressing it goes in on them,
 *   and they come apart into their own pins.
 *
 * A euro sign is a rent and a bare number is a count, so neither is taken for the other, and what
 * a pin shows says what pressing it does.
 *
 * Rents may lie partly over each other, as pins on a map do: the home nearer the top of the list
 * is in front, and the one behind keeps its rent for as long as two thirds of it can be seen,
 * which leaves its figures whole. A home with less room than that joins the pin that hides it,
 * and that pin becomes a count, drawn in the middle of its homes. A count never touches another
 * pin: one that would touch it joins it. So at any zoom the map is rents where there is room and
 * counts where there isn't, and nothing is half seen.
 *
 * It is worked out from where the pins are on the screen, so it is the same for every map
 * provider, and from the order of the search's results, so the homes at the top of the list are
 * the ones with their rent showing and in front.
 */

/** A pin, as the layout counts it. */
export const PILL_HEIGHT = 32;
/** The most of a rent that the rents in front of it may cover: past it, they are one count. */
export const MOST_COVERED = 1 / 3;
/** The clear space round a pin that stands for several pins: nothing comes nearer. */
export const CLEAR = 4;
/**
 * Homes all within this of each other are one place. Going in as far as a map goes sets homes
 * further apart than this side by side; nearer, they would be one pin at every zoom, so they are
 * a place, which lists them.
 */
export const PLACE_METRES = 15;

/** What a pin stands for: one home, the homes at one place, or homes too close to show apart. */
export type MarkKind = 'home' | 'place' | 'count';

/** How wide a pin with these words is, near enough: the layout needs no measuring. */
export function pillWidth(label: string, kind: MarkKind = 'home'): number {
  // A count is as wide as it is high until it has a third figure.
  if (kind === 'count') return Math.max(PILL_HEIGHT, label.length * 8 + 18);
  return Math.round(label.length * 7.25) + 26;
}

/** One thing the map draws: the pins it stands for, and where. */
export interface MapSite {
  /** The key of its first pin in the list: a pin keeps it as it comes out of a count. */
  key: string;
  /** Where it is drawn: the pin's own point, or the middle of the pins it stands for. */
  lat: number;
  lng: number;
  /** In the order of the list. */
  pins: PinGroup[];
  kind: MarkKind;
}

export interface PinLayout {
  /** In the order of the list, by each one's first pin: the first is in front. */
  sites: MapSite[];
}

/** The pins in the order of the search's results: a shared pin takes its first home's place. */
export function inListOrder(groups: readonly PinGroup[], listed: readonly MapPin[]): PinGroup[] {
  const place = new Map(listed.map((pin, i) => [pin.id, i]));
  const first = (group: PinGroup) =>
    Math.min(...group.homes.map((home) => place.get(home.id) ?? Number.MAX_SAFE_INTEGER));
  return groups
    .map((group) => ({ group, at: first(group) }))
    .sort((a, b) => a.at - b.at || a.group.key.localeCompare(b.group.key))
    .map(({ group }) => group);
}

interface Span {
  minLat: number;
  maxLat: number;
  minLng: number;
  maxLng: number;
}

/** What pins stand for, from how many homes they are and how far apart. */
function kindFor(pins: readonly PinGroup[], span: Span): MarkKind {
  if (pins.length === 1) return homesIn(pins) === 1 ? 'home' : 'place';
  const across = distanceMetres(
    { lat: span.minLat, lng: span.minLng },
    { lat: span.maxLat, lng: span.maxLng },
  );
  return across <= PLACE_METRES ? 'place' : 'count';
}

const spanOf = (pins: readonly PinGroup[]): Span => ({
  minLat: Math.min(...pins.map((pin) => pin.lat)),
  maxLat: Math.max(...pins.map((pin) => pin.lat)),
  minLng: Math.min(...pins.map((pin) => pin.lng)),
  maxLng: Math.max(...pins.map((pin) => pin.lng)),
});

/** What these pins are, drawn as one: a home, a place, or a count. */
export function kindOf(pins: readonly PinGroup[]): MarkKind {
  return kindFor(pins, spanOf(pins));
}

/** The middle of some pins: where a pin that stands for them is drawn. */
export function middleOf(pins: readonly PinGroup[]): { lat: number; lng: number } {
  return {
    lat: pins.reduce((sum, pin) => sum + pin.lat, 0) / pins.length,
    lng: pins.reduce((sum, pin) => sum + pin.lng, 0) / pins.length,
  };
}

interface Box {
  left: number;
  right: number;
  top: number;
  bottom: number;
}

/** A site as it is being laid out. */
interface Placed extends MapSite {
  /** Each pin's place in the list, beside `pins`. */
  order: number[];
  sumLat: number;
  sumLng: number;
  span: Span;
  box: Box;
}

const overlap = (a: Box, b: Box): number => {
  const across = Math.min(a.right, b.right) - Math.max(a.left, b.left);
  const down = Math.min(a.bottom, b.bottom) - Math.max(a.top, b.top);
  return across > 0 && down > 0 ? across * down : 0;
};

/** Whether two boxes come within `clear` of each other. */
const near = (a: Box, b: Box, clear: number): boolean =>
  a.left - clear < b.right &&
  b.left - clear < a.right &&
  a.top - clear < b.bottom &&
  b.top - clear < a.bottom;

/**
 * Lays the pins out. `groups` come most important first, and that one is in front. Each is its
 * own pin if enough of it shows past the pins already placed; if not, it and the pin that hides
 * it are one. Pins further than `margin` outside the map's box aren't drawn at all: they come
 * into it as the map moves.
 */
export function layoutPins(
  groups: readonly PinGroup[],
  view: {
    toPixel: (point: { lat: number; lng: number }) => { x: number; y: number };
    width: number;
    height: number;
    /** The words a pin of this kind shows for these pins: their width is what is laid out. */
    label: (site: { kind: MarkKind; pins: readonly PinGroup[] }) => string;
    margin?: number;
  },
): PinLayout {
  const margin = view.margin ?? Math.round(Math.max(view.width, view.height) / 2);
  const sites: Placed[] = [];

  /** Where a site is and how big, from the pins it has now. */
  const measure = (site: Placed) => {
    site.lat = site.sumLat / site.pins.length;
    site.lng = site.sumLng / site.pins.length;
    site.kind = kindFor(site.pins, site.span);
    const { x, y } = view.toPixel(site);
    const half = pillWidth(view.label(site), site.kind) / 2;
    const tall = PILL_HEIGHT / 2;
    site.box = { left: x - half, right: x + half, top: y - tall, bottom: y + tall };
  };

  /** One site takes another's pins: they are one pin now, led by whichever is first in the list. */
  const join = (host: Placed, other: Placed) => {
    const pins: PinGroup[] = [];
    const order: number[] = [];
    for (let a = 0, b = 0; a < host.pins.length || b < other.pins.length;) {
      const fromHost =
        b >= other.pins.length || (a < host.pins.length && host.order[a]! < other.order[b]!);
      pins.push(fromHost ? host.pins[a]! : other.pins[b]!);
      order.push(fromHost ? host.order[a++]! : other.order[b++]!);
    }
    host.pins = pins;
    host.order = order;
    host.key = pins[0]!.key;
    host.sumLat += other.sumLat;
    host.sumLng += other.sumLng;
    host.span = {
      minLat: Math.min(host.span.minLat, other.span.minLat),
      maxLat: Math.max(host.span.maxLat, other.span.maxLat),
      minLng: Math.min(host.span.minLng, other.span.minLng),
      maxLng: Math.max(host.span.maxLng, other.span.maxLng),
    };
    measure(host);
  };

  /** A pin that stands for several keeps clear of the rest: whatever it would touch joins it. */
  const settle = (host: Placed) => {
    for (;;) {
      const at = sites.findIndex((other) => other !== host && near(host.box, other.box, CLEAR));
      if (at === -1) return;
      const [other] = sites.splice(at, 1);
      join(host, other!);
    }
  };

  groups.forEach((group, i) => {
    const { x, y } = view.toPixel(group);
    if (!Number.isFinite(x) || !Number.isFinite(y)) return;
    if (x < -margin || x > view.width + margin || y < -margin || y > view.height + margin) return;
    const fresh: Placed = {
      key: group.key,
      lat: group.lat,
      lng: group.lng,
      pins: [group],
      kind: 'home',
      order: [i],
      sumLat: group.lat,
      sumLng: group.lng,
      span: { minLat: group.lat, maxLat: group.lat, minLng: group.lng, maxLng: group.lng },
      box: { left: 0, right: 0, top: 0, bottom: 0 },
    };
    measure(fresh);
    // It would touch a pin that stands for several: it is one of them.
    let host = sites.find((site) => site.pins.length > 1 && near(site.box, fresh.box, CLEAR));
    if (!host) {
      // How much of it the pins in front would cover. Where they cover each other too it counts
      // twice, which only ever errs towards a count.
      let covered = 0;
      let most = 0;
      for (const site of sites) {
        const hidden = overlap(fresh.box, site.box);
        covered += hidden;
        if (hidden > most) {
          most = hidden;
          host = site;
        }
      }
      const area = (fresh.box.right - fresh.box.left) * PILL_HEIGHT;
      if (covered <= MOST_COVERED * area) {
        sites.push(fresh);
        return;
      }
    }
    join(host!, fresh);
    settle(host!);
  });

  return {
    sites: sites
      .sort((a, b) => a.order[0]! - b.order[0]!)
      .map(({ key, lat, lng, pins, kind }) => ({ key, lat, lng, pins, kind })),
  };
}

/**
 * Q70: one pin as a map draws it. A home has the same mark whether it is its own pin or leads a
 * count, so a map keeps the one element and changes its look: nothing is taken away and put back
 * as the map moves or a home is pointed at, which is what made pins flicker.
 */
export interface MapMark extends MapSite {
  /** The home being looked at: pointed at, in the list or on the map, or with its card open. */
  on: boolean;
  /** Its card, or the list of its homes, is open. */
  open: boolean;
  /**
   * How near the front it is drawn: the higher, the nearer. The home being looked at is in front
   * of everything, then the rest, the top of the list first.
   */
  z: number;
}

/** In front of everything else. */
const Z_ON = 1_000_000;

const samePins = (a: readonly PinGroup[], b: readonly PinGroup[]) =>
  a.length === b.length && a.every((pin, i) => pin === b[i]);

/**
 * What a map draws for a layout: a mark for each site. A home being looked at that has no pin of
 * its own (it is one of a count) gets one, showing its rent over the count: so does a place or a
 * home whose card is open. Pointing at a pin on the map never adds one: only a home pointed at
 * in the list, or opened, can. In the order of their keys, which never changes, so a map never
 * has to move one mark past another: which is in front is `z`.
 */
export function marksOf(
  layout: PinLayout,
  looking: {
    /** The pins being pointed at, in the list or on the map. */
    at: readonly PinGroup[];
    /** The pins whose card or list is open. */
    open: readonly PinGroup[] | null;
  },
): MapMark[] {
  const count = layout.sites.length;
  const marks: MapMark[] = layout.sites.map((site, i) => {
    const open = looking.open !== null && samePins(site.pins, looking.open);
    // A count is never the home being looked at: that home gets its own mark, over it.
    const on = open || (site.pins.length === 1 && looking.at.includes(site.pins[0]!));
    return { ...site, on, open, z: on ? Z_ON : count - i };
  });
  const extra = (pins: readonly PinGroup[], open: boolean) => {
    const leads = marks.some((mark) => mark.on && samePins(mark.pins, pins));
    if (leads || marks.some((mark) => mark.key === `${pins[0]!.key}:on`)) return;
    marks.push({
      key: `${pins[0]!.key}:on`,
      ...middleOf(pins),
      pins: [...pins],
      kind: kindOf(pins) === 'count' ? 'place' : kindOf(pins),
      on: true,
      open,
      z: Z_ON,
    });
  };
  if (looking.open && looking.open.length > 0) extra(looking.open, true);
  for (const pin of looking.at) {
    if (looking.open?.includes(pin)) continue;
    extra([pin], false);
  }
  return marks.sort((a, b) => a.key.localeCompare(b.key));
}

/** Whether two marks are drawn the same, so a map can leave the one it has alone. */
export function sameMark(a: MapMark, b: MapMark): boolean {
  return (
    a.key === b.key &&
    a.kind === b.kind &&
    a.on === b.on &&
    a.open === b.open &&
    a.z === b.z &&
    a.lat === b.lat &&
    a.lng === b.lng &&
    samePins(a.pins, b.pins)
  );
}
