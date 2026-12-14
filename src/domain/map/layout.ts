import type { MapPin, PinGroup } from './points';

/**
 * M117 (Q69, Q70): how the homes in view are drawn. Every pin is a price. Where two prices would
 * sit on top of each other, the one further down the list is a small pin instead: the same white
 * pill with no words, which opens into its price when it is pointed at (Q70: it was an ink dot).
 * Small pins too close to tell apart share one. So a price is always whole and readable, and
 * nothing on the map is a count beside a price. Zooming in gives the small pins room, and they
 * become prices. The layout calls a small pin a dot.
 *
 * A home that would sit right under another's price can't be seen as a small pin either. Its
 * price pill is drawn as a stack instead, which says there is more than one home there, and
 * pressing a stack goes in on it.
 *
 * It is worked out from where the pins are on the screen, so it is the same for every map
 * provider, and from the order of the search's results, so the homes at the top of the list are
 * the ones with their price showing.
 */

/** A price pill, as the layout counts it: its height, and the clear space kept round it. */
export const PILL_HEIGHT = 32;
export const PILL_GAP = 6;
/** Dots closer than this, across or down, are one dot. */
export const DOT_CELL = 18;

/** How wide a pill with these words is, near enough: the layout needs no measuring. */
export function pillWidth(label: string): number {
  return Math.max(56, Math.round(label.length * 8.5) + 26);
}

/** One dot: a home whose price has no room, or several such homes too close to tell apart. */
export interface MapDot {
  /** The first pin's key: the same while the same pin leads the dot. */
  key: string;
  lat: number;
  lng: number;
  /** In the order of the list. */
  groups: PinGroup[];
}

/** One price on the map, and the pins hidden right under it, if any: then it is a stack. */
export interface MapPill {
  group: PinGroup;
  /** In the order of the list. */
  under: PinGroup[];
}

export interface PinLayout {
  /** The pins shown as their price. */
  pills: MapPill[];
  dots: MapDot[];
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

/**
 * Lays the pins out. `groups` come most important first; each takes a pill if one fits clear of
 * the pills already placed, and is a dot if not. Pins further than `margin` outside the map's
 * box aren't drawn at all: they come into it as the map moves.
 */
export function layoutPins(
  groups: readonly PinGroup[],
  view: {
    toPixel: (point: { lat: number; lng: number }) => { x: number; y: number };
    width: number;
    height: number;
    label: (group: PinGroup) => string;
    margin?: number;
  },
): PinLayout {
  const margin = view.margin ?? Math.round(Math.max(view.width, view.height) / 2);
  const placed: Array<{
    left: number;
    right: number;
    top: number;
    bottom: number;
    pill: MapPill;
  }> = [];
  const pills: MapPill[] = [];
  const dots: MapDot[] = [];
  const cells = new Map<string, MapDot>();
  for (const group of groups) {
    const { x, y } = view.toPixel(group);
    if (!Number.isFinite(x) || !Number.isFinite(y)) continue;
    if (x < -margin || x > view.width + margin || y < -margin || y > view.height + margin) continue;
    const half = pillWidth(view.label(group)) / 2 + PILL_GAP / 2;
    const tall = PILL_HEIGHT / 2 + PILL_GAP / 2;
    const box = { left: x - half, right: x + half, top: y - tall, bottom: y + tall };
    const clear = placed.every(
      (other) =>
        box.right <= other.left ||
        box.left >= other.right ||
        box.bottom <= other.top ||
        box.top >= other.bottom,
    );
    if (clear) {
      const pill = { group, under: [] };
      placed.push({ ...box, pill });
      pills.push(pill);
      continue;
    }
    // Right under a price, where a dot couldn't be seen: that price is a stack.
    const inset = PILL_GAP / 2;
    const over = placed.find(
      (other) =>
        x > other.left + inset &&
        x < other.right - inset &&
        y > other.top + inset &&
        y < other.bottom - inset,
    );
    if (over) {
      over.pill.under.push(group);
      continue;
    }
    const cell = `${Math.floor(x / DOT_CELL)}:${Math.floor(y / DOT_CELL)}`;
    const shared = cells.get(cell);
    if (shared) {
      shared.groups.push(group);
      continue;
    }
    const dot = { key: group.key, lat: group.lat, lng: group.lng, groups: [group] };
    cells.set(cell, dot);
    dots.push(dot);
  }
  return { pills, dots };
}

/** Whether a pin's own price is showing. */
export function showsPrice(layout: PinLayout, group: PinGroup): boolean {
  return layout.pills.some((pill) => pill.group === group);
}

/**
 * Q70: one pin as a map draws it. A home has the same mark whether there is room for its price or
 * not, so a map keeps the one element and changes its look: nothing is taken away and put back as
 * the map moves or a home is pointed at, which is what made pins flicker.
 */
export interface MapMark {
  /** The pin's own key: the same while this pin is the one drawn here. */
  key: string;
  group: PinGroup;
  /** The other pins it stands for, in the order of the list: pressing it goes in on them all. */
  more: PinGroup[];
  /** There is room for its price. Without it, it is a small pin until it is looked at. */
  price: boolean;
  /** The home being looked at: pointed at, in the list or on the map, or chosen. */
  on: boolean;
}

/**
 * What a map draws for a layout: one mark for each price and each small pin. A home being looked
 * at that has no mark of its own (it is under a price, or shares a small pin it doesn't lead)
 * gets one, showing its price over whatever stands for it. In the order of their keys, which
 * never changes, so a map never has to move one mark past another.
 */
export function marksOf(layout: PinLayout, lit: readonly PinGroup[]): MapMark[] {
  const marks: MapMark[] = [
    ...layout.pills.map((pill) => ({
      key: pill.group.key,
      group: pill.group,
      more: pill.under,
      price: true,
      on: lit.includes(pill.group),
    })),
    ...layout.dots.map((dot) => ({
      key: dot.key,
      group: dot.groups[0]!,
      more: dot.groups.slice(1),
      price: false,
      on: lit.includes(dot.groups[0]!),
    })),
  ];
  const drawn = new Set(marks.map((mark) => mark.group));
  for (const group of lit) {
    if (drawn.has(group)) continue;
    drawn.add(group);
    marks.push({ key: group.key, group, more: [], price: true, on: true });
  }
  return marks.sort((a, b) => a.key.localeCompare(b.key));
}

/** Whether two marks are drawn the same, so a map can leave the one it has alone. */
export function sameMark(a: MapMark, b: MapMark): boolean {
  return (
    a.group === b.group &&
    a.price === b.price &&
    a.on === b.on &&
    a.more.length === b.more.length &&
    a.more.every((group, i) => group === b.more[i])
  );
}
