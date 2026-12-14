import { describe, expect, it } from 'vitest';
import {
  DOT_CELL,
  inListOrder,
  layoutPins,
  marksOf,
  PILL_GAP,
  PILL_HEIGHT,
  pillWidth,
  sameMark,
  showsPrice,
} from './layout';
import { groupByPoint, type MapPin, type PinGroup } from './points';

/** A pin at a place on a made-up screen: one degree is a thousand pixels. */
const pin = (id: string, x: number, y: number, rentCents = 185_000): MapPin => ({
  id,
  lat: -y / 1000,
  lng: x / 1000,
  rentCents,
  title: `Home ${id}`,
});
const view = {
  toPixel: (point: { lat: number; lng: number }) => ({ x: point.lng * 1000, y: -point.lat * 1000 }),
  width: 800,
  height: 600,
  label: () => '€1,850',
  margin: 0,
};
const lay = (pins: MapPin[]) => layoutPins(inListOrder(groupByPoint(pins), pins), view);
const keys = (groups: readonly PinGroup[]) => groups.map((group) => group.key);
const prices = (layout: { pills: Array<{ group: PinGroup }> }) =>
  layout.pills.map((pill) => pill.group.key);

describe('M117 (Q69): prices never overlap, and the rest are dots', () => {
  it('shows every home as its price when there is room', () => {
    const layout = lay([pin('a', 100, 100), pin('b', 400, 300), pin('c', 700, 500)]);
    expect(prices(layout)).toEqual(['a', 'b', 'c']);
    expect(layout.dots).toEqual([]);
    expect(layout.pills.every((pill) => pill.under.length === 0)).toBe(true);
  });

  it('makes the home further down the list a dot when two prices would overlap', () => {
    const layout = lay([pin('first', 300, 300), pin('second', 350, 305), pin('apart', 600, 300)]);
    expect(prices(layout)).toEqual(['first', 'apart']);
    expect(layout.dots.map((dot) => dot.key)).toEqual(['second']);
    expect(layout.dots[0]!.groups.map((group) => group.key)).toEqual(['second']);
  });

  it('never places two pills that touch', () => {
    const pins = Array.from({ length: 200 }, (_, i) =>
      pin(`h${String(i).padStart(3, '0')}`, (i * 37) % 800, (i * 91) % 600),
    );
    const pills = lay(pins).pills.map((pill) => pill.group);
    expect(pills.length).toBeGreaterThan(10);
    const width = pillWidth('€1,850') + PILL_GAP;
    const height = PILL_HEIGHT + PILL_GAP;
    for (const a of pills) {
      for (const b of pills) {
        if (a === b) continue;
        const dx = Math.abs(view.toPixel(a).x - view.toPixel(b).x);
        const dy = Math.abs(view.toPixel(a).y - view.toPixel(b).y);
        expect(dx >= width || dy >= height).toBe(true);
      }
    }
  });

  it('draws every home in view once: as a price, or in one dot', () => {
    const pins = Array.from({ length: 300 }, (_, i) =>
      pin(`h${String(i).padStart(3, '0')}`, (i * 53) % 800, (i * 29) % 600),
    );
    const layout = lay(pins);
    const drawn = [
      ...layout.pills.flatMap((pill) => [pill.group, ...pill.under]),
      ...layout.dots.flatMap((dot) => dot.groups),
    ];
    expect(new Set(keys(drawn)).size).toBe(drawn.length);
    expect(drawn.length).toBe(groupByPoint(pins).length);
  });

  it('gives dots too close to tell apart one dot, led by the home highest in the list', () => {
    const layout = lay([
      pin('price', 300, 300),
      pin('dot-1', 350, 301),
      pin('dot-2', 351, 302),
      pin('dot-far', 350, 301 + DOT_CELL),
    ]);
    expect(prices(layout)).toEqual(['price']);
    expect(layout.dots.map((dot) => [dot.key, dot.groups.length])).toEqual([
      ['dot-1', 2],
      ['dot-far', 1],
    ]);
  });

  it('keeps the price of the home nearer the top of the list', () => {
    const ordered = [pin('b-newest', 300, 300), pin('a-older', 305, 300)];
    expect(prices(lay(ordered))).toEqual(['b-newest']);
    expect(prices(lay([...ordered].reverse()))).toEqual(['a-older']);
  });

  it('leaves out pins beyond the margin, and keeps those inside it', () => {
    const pins = [pin('in', 400, 300), pin('edge', 840, 300), pin('out', 2000, 300)];
    expect(prices(lay(pins))).toEqual(['in']);
    const wide = layoutPins(inListOrder(groupByPoint(pins), pins), { ...view, margin: 100 });
    expect(prices(wide)).toEqual(['in', 'edge']);
  });

  it('gives a longer label more room', () => {
    expect(pillWidth('From €1,850')).toBeGreaterThan(pillWidth('€1,850'));
    const pins = [pin('a', 300, 300), pin('b', 300 + pillWidth('€1,850') + PILL_GAP, 300)];
    expect(lay(pins).dots).toEqual([]);
    const long = layoutPins(inListOrder(groupByPoint(pins), pins), {
      ...view,
      label: () => 'From €1,850',
    });
    expect(long.dots).toHaveLength(1);
  });

  it('makes a price a stack when other homes sit right under it, where a dot could not be seen', () => {
    const layout = lay([
      pin('top', 300, 300),
      pin('hidden-1', 304, 302),
      pin('hidden-2', 290, 296),
      pin('beside', 350, 301),
    ]);
    expect(prices(layout)).toEqual(['top']);
    expect(keys(layout.pills[0]!.under)).toEqual(['hidden-1', 'hidden-2']);
    expect(layout.dots.map((dot) => dot.key)).toEqual(['beside']);
  });

  it('says whether a home shows its own price', () => {
    const pins = [pin('price', 300, 300), pin('under', 302, 300), pin('dot', 350, 301)];
    const groups = inListOrder(groupByPoint(pins), pins);
    const layout = layoutPins(groups, view);
    expect(groups.map((group) => showsPrice(layout, group))).toEqual([true, false, false]);
  });
});

describe('Q70: one mark for each pin, whether or not its price is showing', () => {
  const pins = [
    pin('price', 300, 300),
    pin('under', 302, 300),
    pin('small', 350, 301),
    pin('small-too', 351, 302),
    pin('apart', 600, 300),
  ];
  const groups = inListOrder(groupByPoint(pins), pins);
  const layout = layoutPins(groups, view);
  const group = (key: string) => groups.find((each) => each.key === key)!;
  const drawn = (lit: PinGroup[]) =>
    marksOf(layout, lit).map((mark) => [
      mark.key,
      mark.price ? 'price' : 'small',
      keys(mark.more).join(','),
      mark.on,
    ]);

  it('draws a price and a small pin as one kind of mark, in an order that never changes', () => {
    expect(drawn([])).toEqual([
      ['apart', 'price', '', false],
      ['price', 'price', 'under', false],
      ['small', 'small', 'small-too', false],
    ]);
  });

  it('keeps a pin’s key when it stops having room for its price, so a map changes it in place', () => {
    const roomy = marksOf(layoutPins([group('small')], view), []);
    expect(roomy.map((mark) => [mark.key, mark.price])).toEqual([['small', true]]);
    expect(marksOf(layout, []).find((mark) => mark.key === 'small')!.price).toBe(false);
  });

  it('lights the mark of the home being looked at, and adds nothing', () => {
    expect(drawn([group('small')])).toEqual([
      ['apart', 'price', '', false],
      ['price', 'price', 'under', false],
      ['small', 'small', 'small-too', true],
    ]);
  });

  it('gives a home with no mark of its own one, with its price, while it is looked at', () => {
    expect(drawn([group('under'), group('small-too'), group('under')])).toEqual([
      ['apart', 'price', '', false],
      ['price', 'price', 'under', false],
      ['small', 'small', 'small-too', false],
      ['small-too', 'price', '', true],
      ['under', 'price', '', true],
    ]);
  });

  it('says when a mark is drawn the same as before', () => {
    const [before] = marksOf(layout, []);
    const [again] = marksOf(layoutPins(groups, view), []);
    const [lit] = marksOf(layout, [group('apart')]);
    expect(sameMark(before!, again!)).toBe(true);
    expect(sameMark(before!, lit!)).toBe(false);
    const stack = marksOf(layout, []).find((mark) => mark.key === 'price')!;
    expect(sameMark(stack, { ...stack, more: [] })).toBe(false);
  });
});

describe('M117: pins follow the order of the list', () => {
  it('puts a shared pin where its first home is in the list', () => {
    const pins = [
      pin('z-top', 100, 100),
      pin('m-shared', 400, 300, 200_000),
      pin('a-last', 700, 500),
      pin('b-shared', 400, 300, 150_000),
    ];
    const ordered = inListOrder(groupByPoint(pins), pins);
    expect(ordered.map((group) => group.homes.map((home) => home.id))).toEqual([
      ['z-top'],
      ['b-shared', 'm-shared'],
      ['a-last'],
    ]);
  });
});
