import { describe, expect, it } from 'vitest';
import {
  CLEAR,
  inListOrder,
  kindOf,
  layoutPins,
  marksOf,
  type MarkKind,
  middleOf,
  MOST_COVERED,
  PILL_HEIGHT,
  pillWidth,
  type PinLayout,
  sameMark,
} from './layout';
import { groupByPoint, homesIn, type MapPin, type PinGroup } from './points';

/**
 * A pin at a place on a made-up screen. A pixel is a ten-thousandth of a degree, about eleven
 * metres up and down: far enough apart that homes a few pixels from each other are different
 * places, as they are on a map zoomed out.
 */
const DEGREES = 10_000;
const pin = (id: string, x: number, y: number, rentCents = 185_000): MapPin => ({
  id,
  lat: -y / DEGREES,
  lng: x / DEGREES,
  rentCents,
  title: `Home ${id}`,
});
const label = (site: { kind: MarkKind; pins: readonly PinGroup[] }) =>
  site.kind === 'count' ? String(homesIn(site.pins)) : site.kind === 'place' ? '€1,850+' : '€1,850';
const view = {
  toPixel: (point: { lat: number; lng: number }) => ({
    x: point.lng * DEGREES,
    y: -point.lat * DEGREES,
  }),
  width: 800,
  height: 600,
  label,
  margin: 0,
};
const lay = (pins: MapPin[]) => layoutPins(inListOrder(groupByPoint(pins), pins), view);
const keys = (groups: readonly PinGroup[]) => groups.map((group) => group.key);
/** What a layout draws, in the order of the list: each pin's kind and the homes it stands for. */
const drawn = (layout: PinLayout) =>
  layout.sites.map((site) => [site.kind, keys(site.pins).join(',')]);
const WIDE = pillWidth('€1,850');
/** A site's box on the screen, as the layout counts it. */
const boxOf = (site: PinLayout['sites'][number]) => {
  const { x, y } = view.toPixel(site);
  const half = pillWidth(label(site), site.kind) / 2;
  return { left: x - half, right: x + half, top: y - 16, bottom: y + 16 };
};

describe('M117 (Q72): a rent where there is room, and a count where there isn’t', () => {
  it('shows every home as its rent when there is room', () => {
    expect(drawn(lay([pin('a', 100, 100), pin('b', 400, 300), pin('c', 700, 500)]))).toEqual([
      ['home', 'a'],
      ['home', 'b'],
      ['home', 'c'],
    ]);
  });

  it('keeps both rents when one lies over a third of the other or less', () => {
    // Beside it, a third of its width under the first.
    expect(drawn(lay([pin('first', 300, 300), pin('second', 300 + (WIDE * 2) / 3, 300)]))).toEqual([
      ['home', 'first'],
      ['home', 'second'],
    ]);
    // Under it, three quarters of a pin down: its figures are whole.
    expect(
      drawn(lay([pin('first', 300, 300), pin('second', 300, 300 + 0.75 * PILL_HEIGHT)])),
    ).toEqual([
      ['home', 'first'],
      ['home', 'second'],
    ]);
  });

  it('makes two homes one count when more of the second rent would be hidden', () => {
    const layout = lay([pin('first', 300, 300), pin('second', 330, 304), pin('apart', 600, 300)]);
    expect(drawn(layout)).toEqual([
      ['count', 'first,second'],
      ['home', 'apart'],
    ]);
    // The count is drawn in the middle of its homes, and keeps its first home's key.
    const [count] = layout.sites;
    expect(count!.key).toBe('first');
    expect(view.toPixel(count!)).toEqual({ x: 315, y: 302 });
  });

  it('counts the cover of every rent in front, not only the nearest', () => {
    // A quarter under one and a quarter under another is half hidden, so it has no room of its
    // own. It joins the one that hides more of it; the count they make is small, and clear of
    // the other, which keeps its rent.
    const layout = lay([
      pin('left', 300, 300),
      pin('right', 300 + 1.5 * WIDE, 300),
      pin('between', 300 + 0.75 * WIDE - 2, 302),
    ]);
    expect(drawn(layout)).toEqual([
      ['count', 'left,between'],
      ['home', 'right'],
    ]);
  });

  it('draws every home in view once', () => {
    const pins = Array.from({ length: 300 }, (_, i) =>
      pin(`h${String(i).padStart(3, '0')}`, (i * 53) % 800, (i * 29) % 600),
    );
    const all = lay(pins).sites.flatMap((site) => site.pins);
    expect(new Set(keys(all)).size).toBe(all.length);
    expect(all.length).toBe(groupByPoint(pins).length);
  });

  it('never hides more than a third of a rent, and lets nothing touch a count', () => {
    for (const spread of [37, 53, 71, 113]) {
      const pins = Array.from({ length: 400 }, (_, i) =>
        pin(`h${String(i).padStart(3, '0')}`, (i * spread) % 800, (i * 91) % 600),
      );
      const { sites } = lay(pins);
      expect(sites.length).toBeGreaterThan(5);
      sites.forEach((site, i) => {
        const mine = boxOf(site);
        // The sites placed before it are the ones in front.
        const covered = sites.slice(0, i).reduce((sum, other) => {
          const theirs = boxOf(other);
          const across = Math.min(mine.right, theirs.right) - Math.max(mine.left, theirs.left);
          const down = Math.min(mine.bottom, theirs.bottom) - Math.max(mine.top, theirs.top);
          return sum + (across > 0 && down > 0 ? across * down : 0);
        }, 0);
        const area = (mine.right - mine.left) * PILL_HEIGHT;
        expect(covered).toBeLessThanOrEqual(MOST_COVERED * area + 1e-6);
        if (site.pins.length === 1) return;
        // A pin that stands for several: a clear space all round it.
        for (const other of sites) {
          if (other === site) continue;
          const theirs = boxOf(other);
          const apart =
            theirs.left >= mine.right + CLEAR - 1e-6 ||
            theirs.right <= mine.left - CLEAR + 1e-6 ||
            theirs.top >= mine.bottom + CLEAR - 1e-6 ||
            theirs.bottom <= mine.top - CLEAR + 1e-6;
          expect(apart, `${site.key} and ${other.key}`).toBe(true);
        }
      });
    }
  });

  it('takes into a count a rent that would touch it', () => {
    // The first two are a count between them; the third would be clear of either rent alone,
    // but not of the count.
    const layout = lay([pin('a', 300, 300), pin('b', 320, 300), pin('c', 310 + 50, 300)]);
    expect(drawn(layout)).toEqual([['count', 'a,b,c']]);
  });

  it('keeps the home nearer the top of the list first, in a count and among rents', () => {
    const ordered = [pin('b-newest', 300, 300), pin('a-older', 305, 300), pin('c', 600, 300)];
    expect(drawn(lay(ordered))).toEqual([
      ['count', 'b-newest,a-older'],
      ['home', 'c'],
    ]);
    expect(lay(ordered).sites[0]!.key).toBe('b-newest');
    expect(lay([...ordered].reverse()).sites.map((site) => site.key)).toEqual(['c', 'a-older']);
  });

  it('leaves out pins beyond the margin, and keeps those inside it', () => {
    const pins = [pin('in', 400, 300), pin('edge', 840, 300), pin('out', 2000, 300)];
    expect(drawn(lay(pins))).toEqual([['home', 'in']]);
    const wide = layoutPins(inListOrder(groupByPoint(pins), pins), { ...view, margin: 100 });
    expect(drawn(wide)).toEqual([
      ['home', 'in'],
      ['home', 'edge'],
    ]);
  });

  it('gives longer words more room, and a count the least', () => {
    expect(pillWidth('€12,850')).toBeGreaterThan(pillWidth('€1,850'));
    expect(pillWidth('€1,850+', 'place')).toBeGreaterThan(pillWidth('€1,850'));
    // One figure is as wide as it is high: round. More figures are a little wider.
    expect(pillWidth('7', 'count')).toBe(PILL_HEIGHT);
    expect(pillWidth('124', 'count')).toBeGreaterThan(pillWidth('24', 'count'));
    expect(pillWidth('124', 'count')).toBeLessThan(pillWidth('€1,850'));
    const pins = [pin('a', 300, 300), pin('b', 300 + (WIDE * 2) / 3, 300)];
    const long = layoutPins(inListOrder(groupByPoint(pins), pins), {
      ...view,
      label: () => '€12,850',
    });
    expect(drawn(long)).toEqual([['count', 'a,b']]);
  });

  it('handles 2,000 homes quickly, at any zoom', () => {
    const pins = Array.from({ length: 2000 }, (_, i) =>
      pin(String(i).padStart(4, '0'), (i * 37) % 800, (i * 91) % 600),
    );
    const groups = inListOrder(groupByPoint(pins), pins);
    for (const scale of [0.05, 1, 20]) {
      const started = performance.now();
      const layout = layoutPins(groups, {
        ...view,
        toPixel: (point) => ({
          x: 400 + (point.lng * DEGREES - 400) * scale,
          y: 300 + (-point.lat * DEGREES - 300) * scale,
        }),
        margin: 400,
      });
      expect(performance.now() - started).toBeLessThan(400);
      expect(layout.sites.length).toBeGreaterThan(0);
    }
  });
});

describe('Q72: a pin says what it stands for', () => {
  // A hundred-thousandth of a degree is about a metre.
  const at = (id: string, metresNorth: number, rentCents = 185_000, alike?: number): MapPin => ({
    id,
    lat: 53.3 + metresNorth / 111_320,
    lng: -6.26,
    rentCents,
    title: `Home ${id}`,
    ...(alike ? { alike } : {}),
  });
  const pinsOf = (homes: MapPin[]) => inListOrder(groupByPoint(homes), homes);

  it('one home is a home', () => {
    expect(kindOf(pinsOf([at('a', 0)]))).toBe('home');
  });

  it('homes at one point are a place: going in could never set them apart', () => {
    expect(kindOf(pinsOf([at('a', 0), at('b', 0), at('c', 1)]))).toBe('place');
  });

  it('a development’s alike homes are a place, though they are one pin from the server', () => {
    const pins = pinsOf([at('a', 0, 265_000, 12)]);
    expect(kindOf(pins)).toBe('place');
    expect(homesIn(pins)).toBe(12);
  });

  it('next-door homes are a place, and homes further apart are a count', () => {
    expect(kindOf(pinsOf([at('a', 0), at('b', 8)]))).toBe('place');
    expect(kindOf(pinsOf([at('a', 0), at('b', 8), at('c', 14)]))).toBe('place');
    expect(kindOf(pinsOf([at('a', 0), at('b', 30)]))).toBe('count');
    expect(kindOf(pinsOf([at('a', 0), at('b', 8), at('c', 40)]))).toBe('count');
  });

  it('a count is every home, a development’s alike homes among them', () => {
    expect(homesIn(pinsOf([at('a', 0), at('b', 0), at('c', 40, 200_000, 5)]))).toBe(7);
  });

  it('lays next-door homes out as one place at any zoom that can’t show them apart', () => {
    const homes = [at('a', 0), at('b', 8)];
    const close = layoutPins(pinsOf(homes), {
      ...view,
      // Two pixels a metre: sixteen pixels between them.
      toPixel: (point) => ({ x: 400, y: 300 - (point.lat - 53.3) * 111_320 * 2 }),
    });
    expect(close.sites.map((site) => [site.kind, site.pins.length])).toEqual([['place', 2]]);
  });
});

describe('Q70: one mark for each pin, whatever it says', () => {
  // A count of two, a rent apart, and two homes at one point.
  const pins = [
    pin('count', 300, 300),
    pin('counted', 310, 302),
    pin('apart', 600, 300),
    pin('flat-1', 300, 500, 165_000),
    pin('flat-2', 300, 500, 170_000),
  ];
  const groups = inListOrder(groupByPoint(pins), pins);
  const layout = layoutPins(groups, view);
  const group = (key: string) => groups.find((each) => each.key === key)!;
  const seen = (at: PinGroup[], open: PinGroup[] | null = null) =>
    marksOf(layout, { at, open }).map((mark) => [
      mark.key,
      mark.kind,
      keys(mark.pins).join(','),
      mark.on ? (mark.open ? 'open' : 'on') : '',
    ]);

  it('draws each site as one mark, in an order that never changes', () => {
    expect(seen([])).toEqual([
      ['apart', 'home', 'apart', ''],
      ['count', 'count', 'count,counted', ''],
      ['flat-1', 'place', 'flat-1', ''],
    ]);
  });

  it('keeps a pin’s key when it stops having room, so a map changes it in place', () => {
    const roomy = marksOf(layoutPins([group('count')], view), { at: [], open: null });
    expect(roomy.map((mark) => [mark.key, mark.kind])).toEqual([['count', 'home']]);
    const crowded = marksOf(layout, { at: [], open: null }).find((mark) => mark.key === 'count')!;
    expect(crowded.kind).toBe('count');
  });

  it('lights the mark of the home being pointed at, in front of the rest, and adds nothing', () => {
    expect(seen([group('apart')])).toEqual([
      ['apart', 'home', 'apart', 'on'],
      ['count', 'count', 'count,counted', ''],
      ['flat-1', 'place', 'flat-1', ''],
    ]);
    const marks = marksOf(layout, { at: [group('apart')], open: null });
    const z = (key: string) => marks.find((mark) => mark.key === key)!.z;
    expect(z('apart')).toBeGreaterThan(z('count'));
    // Without it, the top of the list is in front.
    const plain = marksOf(layout, { at: [], open: null });
    const front = (key: string) => plain.find((mark) => mark.key === key)!.z;
    expect(front('count')).toBeGreaterThan(front('apart'));
    expect(front('apart')).toBeGreaterThan(front('flat-1'));
  });

  it('gives a home in a count its own mark, with its rent, while it is looked at in the list', () => {
    // The count itself is never lit: it isn't one home. That holds for its first home too.
    expect(seen([group('counted')])).toEqual([
      ['apart', 'home', 'apart', ''],
      ['count', 'count', 'count,counted', ''],
      ['counted:on', 'home', 'counted', 'on'],
      ['flat-1', 'place', 'flat-1', ''],
    ]);
    expect(seen([group('count')]).map(([key, , , lit]) => [key, lit])).toEqual([
      ['apart', ''],
      ['count', ''],
      ['count:on', 'on'],
      ['flat-1', ''],
    ]);
    const mark = marksOf(layout, { at: [group('counted')], open: null }).find(
      (each) => each.key === 'counted:on',
    )!;
    expect({ lat: mark.lat, lng: mark.lng }).toEqual(middleOf([group('counted')]));
  });

  it('marks the pin whose card or list is open', () => {
    expect(seen([], [group('flat-1')])).toEqual([
      ['apart', 'home', 'apart', ''],
      ['count', 'count', 'count,counted', ''],
      ['flat-1', 'place', 'flat-1', 'open'],
    ]);
    // Open, and now one of a count (the map came out): it keeps a mark of its own.
    expect(seen([], [group('counted')])).toEqual([
      ['apart', 'home', 'apart', ''],
      ['count', 'count', 'count,counted', ''],
      ['counted:on', 'home', 'counted', 'open'],
      ['flat-1', 'place', 'flat-1', ''],
    ]);
    // Pointed at as well: still one mark for it.
    expect(seen([group('counted')], [group('counted')])).toHaveLength(4);
  });

  it('says when a mark is drawn the same as before', () => {
    const [before] = marksOf(layout, { at: [], open: null });
    const [again] = marksOf(layoutPins(groups, view), { at: [], open: null });
    const [lit] = marksOf(layout, { at: [group('apart')], open: null });
    expect(sameMark(before!, again!)).toBe(true);
    expect(sameMark(before!, lit!)).toBe(false);
    const count = marksOf(layout, { at: [], open: null }).find((mark) => mark.key === 'count')!;
    expect(sameMark(count, { ...count, pins: [count.pins[0]!] })).toBe(false);
    expect(sameMark(count, { ...count, lat: count.lat + 0.001 })).toBe(false);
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
