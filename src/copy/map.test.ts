import { describe, expect, it } from 'vitest';
import { groupByPoint, type MapPin } from '@/domain/map/points';
import { homesHere, homesInView, listedRent, mapWords, markLabel, markName, pinPrice } from './map';

const pin = (id: string, rentCents: number, lat = 53.3225): MapPin => ({
  id,
  lat,
  lng: -6.2655,
  rentCents,
  title: '2-bed apartment · Ranelagh, Dublin 6',
});
const [one] = groupByPoint([pin('a', 225_000)]);
const [shared] = groupByPoint([pin('a', 225_000), pin('b', 165_000), pin('c', 190_000)]);
/** A development's twelve alike homes: one pin from the server. */
const [alike] = groupByPoint([{ ...pin('d', 265_000), alike: 12 }]);

describe('M117 (Q72): a pin says what it stands for', () => {
  it('shows one home’s rent in whole euro', () => {
    expect(pinPrice(225_000)).toBe('€2,250');
    expect(pinPrice(149_950)).toBe('€1,500');
    expect(markLabel({ kind: 'home', pins: [one!] })).toBe('€2,250');
  });

  it('shows the lowest rent at a place, with a plus', () => {
    expect(markLabel({ kind: 'place', pins: [shared!] })).toBe('€1,650+');
    expect(markLabel({ kind: 'place', pins: [one!, shared!] })).toBe('€1,650+');
  });

  it('shows how many homes a count stands for, as a bare number: never a euro sign', () => {
    expect(markLabel({ kind: 'count', pins: [one!, shared!] })).toBe('4');
    expect(markLabel({ kind: 'count', pins: [one!, alike!] })).toBe('13');
  });

  it('names a pin in full for a screen reader, and a count by what pressing it does', () => {
    expect(markName({ kind: 'home', pins: [one!] })).toBe(
      '€2,250 a month, 2-bed apartment · Ranelagh, Dublin 6',
    );
    expect(markName({ kind: 'place', pins: [shared!] })).toBe('3 homes here, from €1,650 a month');
    expect(markName({ kind: 'place', pins: [alike!] })).toBe('12 homes here, from €2,650 a month');
    expect(markName({ kind: 'count', pins: [one!, shared!] })).toBe('4 homes: zoom in');
  });

  it('lists a place’s homes by their rent, a development’s alike homes from their lowest', () => {
    expect(listedRent(one!.homes[0]!)).toBe('€2,250 a month');
    expect(listedRent(alike!.homes[0]!)).toBe('From €2,650 a month');
    expect(homesHere(3)).toBe('3 homes here');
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
