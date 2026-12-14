import { describe, expect, it } from 'vitest';
import { CARD_MARGIN, liftFor, PIN_CLEAR, PIN_FLOOR, placeCard } from './card-place';

const map = { width: 640, height: 700 };
const card = { width: 320, height: 330 };

describe('M117: where a chosen pin’s card sits', () => {
  it('is under its pin, centred on it, when there’s room', () => {
    expect(placeCard({ x: 320, y: 200 }, map, card)).toEqual({
      left: 160,
      top: 200 + PIN_CLEAR.below,
      side: 'below',
    });
  });

  it('is over its pin when there’s no room under it', () => {
    expect(placeCard({ x: 320, y: 600 }, map, card)).toEqual({
      left: 160,
      top: 600 - PIN_CLEAR.above - card.height,
      side: 'above',
    });
  });

  it('is held in from the map’s sides', () => {
    expect(placeCard({ x: 10, y: 200 }, map, card)?.left).toBe(CARD_MARGIN);
    expect(placeCard({ x: 635, y: 200 }, map, card)?.left).toBe(640 - 320 - CARD_MARGIN);
  });

  it('is always whole inside the map, wherever the pin is', () => {
    for (const x of [-500, 0, 100, 320, 600, 2000]) {
      for (const y of [-500, 0, 150, 350, 500, 699, 2000]) {
        const place = placeCard({ x, y }, map, card)!;
        expect(place.left).toBeGreaterThanOrEqual(CARD_MARGIN);
        expect(place.left + card.width).toBeLessThanOrEqual(map.width - CARD_MARGIN);
        expect(place.top).toBeGreaterThanOrEqual(CARD_MARGIN);
        expect(place.top + card.height).toBeLessThanOrEqual(map.height - CARD_MARGIN);
      }
    }
  });

  it('lies across the pin only when neither side has room', () => {
    const short = { width: 640, height: 420 };
    expect(placeCard({ x: 320, y: 210 }, short, card)?.side).toBe('over');
    expect(placeCard({ x: 320, y: 20 }, short, card)?.side).toBe('below');
  });

  it('has no place on a map too small to hold it', () => {
    expect(placeCard({ x: 100, y: 100 }, { width: 300, height: 700 }, card)).toBeNull();
    expect(placeCard({ x: 100, y: 100 }, { width: 640, height: 300 }, card)).toBeNull();
  });
});

describe('Q72: a card keeps off the map’s own controls', () => {
  // Zoom in, Zoom out and the bigger map, in the top right corner; "Draw" in the top left.
  const zoom = { left: map.width - 60, top: 12, right: map.width - 12, bottom: 164 };
  const draw = { left: 12, top: 12, right: 112, bottom: 60 };

  it('moves along from the controls when it would lie over them', () => {
    // A pin by the top right corner: the card under it would cover Zoom in.
    const pin = { x: map.width - 72, y: 72 };
    const plain = placeCard(pin, map, card)!;
    expect(plain.left + card.width).toBeGreaterThan(zoom.left);
    const place = placeCard(pin, map, card, [zoom, draw])!;
    expect(place.side).toBe('below');
    expect(place.left + card.width).toBeLessThanOrEqual(zoom.left - CARD_MARGIN);
    expect(place.left).toBeGreaterThanOrEqual(CARD_MARGIN);
  });

  it('moves the other way from controls on the left', () => {
    const place = placeCard({ x: 60, y: 20 }, map, card, [zoom, draw])!;
    expect(place.left).toBeGreaterThanOrEqual(draw.right + CARD_MARGIN);
  });

  it('stays under its pin when it is clear of them', () => {
    const pin = { x: 320, y: 300 };
    expect(placeCard(pin, map, card, [zoom, draw])).toEqual(placeCard(pin, map, card));
    // Level with the controls but to their side: nothing to keep off.
    const high = { x: 250, y: 40 };
    expect(placeCard(high, map, card, [zoom])).toEqual(placeCard(high, map, card));
  });

  it('keeps its place on a map too narrow to move along', () => {
    const narrow = { width: 360, height: 700 };
    const off = { left: 300, top: 12, right: 348, bottom: 164 };
    expect(placeCard({ x: 300, y: 72 }, narrow, card, [off])).toEqual(
      placeCard({ x: 300, y: 72 }, narrow, card),
    );
  });
});

describe('Q72: below 900px the pressed pin stays in view above its card', () => {
  it('leaves the map alone when the pin is clear of the card', () => {
    expect(liftFor({ y: 200 }, 400)).toBe(0);
    expect(liftFor({ y: 400 - PIN_CLEAR.below }, 400)).toBe(0);
  });

  it('moves the map up by as much as brings the pin just above the card', () => {
    expect(liftFor({ y: 450 }, 400)).toBe(450 - (400 - PIN_CLEAR.below));
    expect(liftFor({ y: 380 }, 400)).toBe(8);
  });

  it('never sends the pin nearer the top than the map’s own controls', () => {
    // A tall list on a short map: the pin stops under the controls, not behind them.
    expect(liftFor({ y: 300 }, 100)).toBe(300 - PIN_FLOOR);
    expect(liftFor({ y: 80 }, 100)).toBe(0);
  });
});
