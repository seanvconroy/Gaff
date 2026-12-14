/**
 * M117: where a chosen pin's card sits on the map at 900px and up: beside its pin, as near as it
 * can be without covering it, and always whole inside the map. Under the pin when there's room,
 * over it when there isn't, and held in from the map's edges. Positions are CSS pixels from the
 * map's top left corner.
 */
export interface Box {
  width: number;
  height: number;
}

export interface CardPlace {
  left: number;
  top: number;
  /** Which side of the pin the card is on. `over`: neither fits, so it lies across the pin. */
  side: 'below' | 'above' | 'over';
}

/** A pin's pill is drawn at or just above its point: this much is kept clear either side. */
export const PIN_CLEAR = { above: 48, below: 28 } as const;
/** The card never comes nearer the map's edge than this. */
export const CARD_MARGIN = 12;

const within = (value: number, min: number, max: number) => Math.min(Math.max(value, min), max);

/** Part of the map that a card keeps off: Gaff's controls in its corners. */
export interface KeepOff {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/**
 * Null when the card can't be whole inside the map at all: it keeps its place at the foot.
 * `keepOff` is where the map's own controls are: a card that would lie over one moves along,
 * towards the middle of the map, when there is room for it there.
 */
export function placeCard(
  pin: { x: number; y: number },
  map: Box,
  card: Box,
  keepOff: readonly KeepOff[] = [],
): CardPlace | null {
  const room = { width: map.width - 2 * CARD_MARGIN, height: map.height - 2 * CARD_MARGIN };
  if (card.width > room.width || card.height > room.height) return null;
  const furthest = map.width - card.width - CARD_MARGIN;
  const centred = within(pin.x - card.width / 2, CARD_MARGIN, furthest);
  /** As near under or over the pin as the controls allow, at this height. */
  const leftAt = (top: number) => {
    let left = centred;
    for (const off of keepOff) {
      const level = top < off.bottom + CARD_MARGIN && top + card.height > off.top - CARD_MARGIN;
      const across = left < off.right + CARD_MARGIN && left + card.width > off.left - CARD_MARGIN;
      if (!level || !across) continue;
      const onTheRight = (off.left + off.right) / 2 > map.width / 2;
      const moved = onTheRight ? off.left - CARD_MARGIN - card.width : off.right + CARD_MARGIN;
      if (moved >= CARD_MARGIN && moved <= furthest) left = moved;
    }
    return left;
  };
  const below = pin.y + PIN_CLEAR.below;
  if (below >= CARD_MARGIN && below + card.height <= map.height - CARD_MARGIN) {
    return { left: leftAt(below), top: below, side: 'below' };
  }
  const above = pin.y - PIN_CLEAR.above - card.height;
  if (above >= CARD_MARGIN && above + card.height <= map.height - CARD_MARGIN) {
    return { left: leftAt(above), top: above, side: 'above' };
  }
  // No room either side (a short map, or a pin moved out of view): as near as the map allows.
  const top = within(below, CARD_MARGIN, map.height - card.height - CARD_MARGIN);
  return { left: leftAt(top), top, side: 'over' };
}

/** The pin kept in view above a card at the map's foot is never pushed nearer the top than this. */
export const PIN_FLOOR = 96;

/**
 * Q72: below 900px the card is at the foot of the map, where it can lie over the pin that was
 * pressed. How far the map is moved up so that pin is in view just above the card: nothing when
 * it already is. `cardTop` is the card's top edge, from the map's top.
 */
export function liftFor(pin: { y: number }, cardTop: number): number {
  const lowest = Math.max(PIN_FLOOR, cardTop - PIN_CLEAR.below);
  return pin.y > lowest ? Math.round(pin.y - lowest) : 0;
}
