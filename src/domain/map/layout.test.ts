import { describe, expect, it } from 'vitest';
import {
  inListOrder,
  layoutPins,
  marksOf,
  MOST_COVERED,
  PILL_HEIGHT,
  pillWidth,
  placeOf,
  sameMark,
  showsPrice,
} from './layout';
import { groupByPoint, ownPins, POINT_STEP, type MapPin, type PinGroup } from './points';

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

describe('M117 (Q71): prices may lie partly over each other, and the rest are small pins', () => {
  const WIDE = pillWidth('€1,850');

  it('shows every home as its price when there is room', () => {
    const layout = lay([pin('a', 100, 100), pin('b', 400, 300), pin('c', 700, 500)]);
    expect(prices(layout)).toEqual(['a', 'b', 'c']);
    expect(layout.dots).toEqual([]);
    expect(layout.pills.every((pill) => pill.under.length === 0)).toBe(true);
  });

  it('keeps both prices when one lies over a third of the other or less', () => {
    // Beside it, a third of its width under the first.
    const beside = lay([pin('first', 300, 300), pin('second', 300 + (WIDE * 2) / 3, 300)]);
    expect(prices(beside)).toEqual(['first', 'second']);
    // Under it, three quarters of a pin down: its figures are whole.
    const under = lay([pin('first', 300, 300), pin('second', 300, 300 + 0.75 * PILL_HEIGHT)]);
    expect(prices(under)).toEqual(['first', 'second']);
    expect(under.dots).toEqual([]);
  });

  it('makes a home squeezed between two prices a small pin: more of its price would be hidden', () => {
    // A quarter under one and a quarter under the other is half hidden, and every price in
    // front counts, not only the nearest. There is room between them for a small pin.
    const layout = lay([
      pin('left', 300, 300),
      pin('right', 300 + 1.5 * WIDE, 300),
      pin('between', 300 + 0.75 * WIDE, 302),
    ]);
    expect(prices(layout)).toEqual(['left', 'right']);
    expect(layout.dots.map((dot) => dot.key)).toEqual(['between']);
    expect(layout.dots[0]!.groups.map((group) => group.key)).toEqual(['between']);
    expect(layout.pills.every((pill) => pill.under.length === 0)).toBe(true);
  });

  it('never hides more than a third of a price, however many are in front of it', () => {
    const pins = Array.from({ length: 200 }, (_, i) =>
      pin(`h${String(i).padStart(3, '0')}`, (i * 37) % 800, (i * 91) % 600),
    );
    const pills = lay(pins).pills.map((pill) => pill.group);
    expect(pills.length).toBeGreaterThan(20);
    const box = (group: PinGroup) => {
      const { x, y } = view.toPixel(group);
      return { left: x - WIDE / 2, right: x + WIDE / 2, top: y - 16, bottom: y + 16 };
    };
    pills.forEach((group, i) => {
      const mine = box(group);
      // The pills placed before it are the ones in front.
      const covered = pills.slice(0, i).reduce((sum, other) => {
        const theirs = box(other);
        const across = Math.min(mine.right, theirs.right) - Math.max(mine.left, theirs.left);
        const down = Math.min(mine.bottom, theirs.bottom) - Math.max(mine.top, theirs.top);
        return sum + (across > 0 && down > 0 ? across * down : 0);
      }, 0);
      expect(covered).toBeLessThanOrEqual(MOST_COVERED * WIDE * PILL_HEIGHT + 1e-6);
    });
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
    const between = 300 + 0.75 * WIDE;
    const layout = lay([
      pin('left', 300, 300),
      pin('right', 300 + 1.5 * WIDE, 300),
      pin('lower-left', 300, 400),
      pin('lower-right', 300 + 1.5 * WIDE, 400),
      pin('dot-1', between, 301),
      pin('dot-2', between + 1, 302),
      // Squeezed too, between another pair: far from the first two.
      pin('dot-far', between, 401),
    ]);
    expect(prices(layout)).toEqual(['left', 'right', 'lower-left', 'lower-right']);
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
    expect(pillWidth('€12,850')).toBeGreaterThan(pillWidth('€1,850'));
    const pins = [pin('a', 300, 300), pin('b', 300 + (WIDE * 2) / 3, 300)];
    expect(lay(pins).dots).toEqual([]);
    const long = layoutPins(inListOrder(groupByPoint(pins), pins), {
      ...view,
      label: () => '€12,850',
    });
    // With longer words, more than a third of the second would be under the first.
    expect(prices(long)).toEqual(['a']);
  });

  it('makes a price a stack when other homes sit under it, where a small pin would be hidden or only peep out', () => {
    const layout = lay([
      pin('top', 300, 300),
      pin('hidden-1', 304, 302),
      pin('hidden-2', 290, 296),
      // Just past the price's edge: half of a small pin here would be under it.
      pin('peeping', 300 + WIDE / 2 + 4, 301),
    ]);
    expect(prices(layout)).toEqual(['top']);
    expect(keys(layout.pills[0]!.under)).toEqual(['hidden-1', 'hidden-2', 'peeping']);
    expect(layout.dots).toEqual([]);
  });

  it('says whether a home shows its own price', () => {
    const pins = [
      pin('price', 300, 300),
      pin('right', 300 + 1.5 * WIDE, 300),
      pin('under', 302, 300),
      pin('dot', 300 + 0.75 * WIDE, 301),
    ];
    const groups = inListOrder(groupByPoint(pins), pins);
    const layout = layoutPins(groups, view);
    expect(groups.map((group) => showsPrice(layout, group))).toEqual([true, true, false, false]);
  });
});

describe('Q71: homes at one point each have a pin, one under the other', () => {
  // About 1.1 metres of latitude: the same point, as a map counts it.
  const here = (id: string, rentCents: number) => pin(id, 300, 300, rentCents);

  it('gives two or three homes at one point a price each, the cheapest at the top and in front', () => {
    const pins = [here('dear', 230_000), here('cheap', 165_000), here('middle', 190_000)];
    const groups = ownPins(inListOrder(groupByPoint(pins), pins));
    expect(groups.map((group) => [group.key, group.homes.length, group.shift?.y])).toEqual([
      ['cheap', 1, -POINT_STEP],
      ['middle', 1, 0],
      ['dear', 1, POINT_STEP],
    ]);
    const layout = layoutPins(groups, view);
    expect(prices(layout)).toEqual(['cheap', 'middle', 'dear']);
    expect(layout.dots).toEqual([]);
    // Each is drawn where the layout counted it: its point, and its own step from it.
    expect(groups.map((group) => placeOf(group, view.toPixel))).toEqual([
      { x: 300, y: 300 - POINT_STEP },
      { x: 300, y: 300 },
      { x: 300, y: 300 + POINT_STEP },
    ]);
    const marks = marksOf(layout, []);
    const z = (key: string) => marks.find((mark) => mark.key === key)!.z;
    expect(z('cheap')).toBeGreaterThan(z('middle'));
    expect(z('middle')).toBeGreaterThan(z('dear'));
  });

  it('keeps more homes than that on one pin, which lists them', () => {
    const pins = ['a', 'b', 'c', 'd'].map((id, i) => here(id, 150_000 + i * 10_000));
    const groups = ownPins(inListOrder(groupByPoint(pins), pins));
    expect(groups.map((group) => [group.key, group.homes.length, group.shift])).toEqual([
      ['a', 4, undefined],
    ]);
  });

  it('leaves a home alone at its point where it is', () => {
    const pins = [pin('a', 100, 100), pin('b', 400, 300)];
    const groups = ownPins(inListOrder(groupByPoint(pins), pins));
    expect(groups.map((group) => group.shift)).toEqual([undefined, undefined]);
  });
});

describe('Q70: one mark for each pin, whether or not its price is showing', () => {
  // A price with a home under it; another beside it; and two homes squeezed between the two,
  // too close to each other to tell apart.
  const wide = pillWidth('€1,850');
  const pins = [
    pin('price', 300, 300),
    pin('beside', 300 + 1.5 * wide, 300),
    pin('under', 302, 300),
    pin('small', 300 + 0.75 * wide, 301),
    pin('small-too', 300 + 0.75 * wide + 1, 302),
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
      ['beside', 'price', '', false],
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
      ['beside', 'price', '', false],
      ['price', 'price', 'under', false],
      ['small', 'small', 'small-too', true],
    ]);
  });

  it('gives a home with no mark of its own one, with its price, while it is looked at', () => {
    expect(drawn([group('under'), group('small-too'), group('under')])).toEqual([
      ['beside', 'price', '', false],
      ['price', 'price', 'under', false],
      ['small', 'small', 'small-too', false],
      ['small-too', 'price', '', true],
      ['under', 'price', '', true],
    ]);
  });

  it('says when a mark is drawn the same as before', () => {
    const [before] = marksOf(layout, []);
    const [again] = marksOf(layoutPins(groups, view), []);
    const [lit] = marksOf(layout, [group('beside')]);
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
