import { describe, expect, it } from 'vitest';
import { groupByPoint, type MapPin } from '@/domain/map/points';
import { markName, homesInView, mapWords, pinLabel, pinName, stackName } from './map';

const pin = (id: string, rentCents: number, lat = 53.3225): MapPin => ({
  id,
  lat,
  lng: -6.2655,
  rentCents,
  title: '2-bed apartment · Ranelagh, Dublin 6',
});
const [one] = groupByPoint([pin('a', 225_000)]);
const [shared] = groupByPoint([pin('a', 225_000), pin('b', 165_000), pin('c', 190_000)]);

describe('M117 (Q69): every pin is a rent, never a count', () => {
  it('shows a home’s rent in whole euro', () => {
    expect(pinLabel(one!)).toBe('€2,250');
  });

  it('Q71: shows the lowest rent of homes that share a pin, and no other word', () => {
    expect(pinLabel(shared!)).toBe('€1,650');
  });

  it('names a pin in full for a screen reader', () => {
    expect(pinName(one!)).toBe('€2,250 a month, 2-bed apartment · Ranelagh, Dublin 6');
    expect(pinName(shared!)).toBe('3 homes here, from €1,650 a month');
  });

  it('says what pressing a pin that stands for several homes does', () => {
    expect(stackName(one!, 3)).toBe(
      '€2,250 a month, 2-bed apartment · Ranelagh, Dublin 6, and 3 more homes here: zoom in',
    );
    expect(stackName(one!, 1)).toMatch(/and 1 more home here: zoom in$/);
  });

  it('Q70: names a pin the same whether its price is showing or it is a small pin', () => {
    expect(markName({ group: one!, more: [] })).toBe(pinName(one!));
    // The homes it stands for are counted, not the pins: three share the second pin.
    expect(markName({ group: one!, more: [shared!] })).toBe(stackName(one!, 3));
  });
});

describe('M57: what a screen reader hears of the map', () => {
  it('tells a screen reader how many homes are in view as the map comes to rest', () => {
    expect(homesInView(0)).toBe('No homes on this part of the map.');
    expect(homesInView(1)).toBe('1 home on this part of the map.');
    expect(homesInView(12)).toBe('12 homes on this part of the map.');
  });
});

describe('Q69: the map’s own controls are named for what they do', () => {
  it('has a name for each, with no jargon', () => {
    expect(mapWords.zoomIn).toBe('Zoom in');
    expect(mapWords.zoomOut).toBe('Zoom out');
    expect(mapWords.bigger).toBe('Make the map bigger');
    expect(mapWords.smaller).toBe('Show the list');
  });
});
