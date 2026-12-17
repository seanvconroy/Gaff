import { describe, expect, it } from 'vitest';
import { berBandOf, berWords } from './ber';

describe('UX-LS-8, UX-LS-12: the BER as its badge', () => {
  it('UX-LS-12: each rating is in its band of the scale, for the badge’s colour', () => {
    expect(berBandOf('A0')).toBe('a');
    expect(berBandOf('A')).toBe('a');
    expect(berBandOf('A1')).toBe('a');
    expect(berBandOf('b3')).toBe('b');
    expect(berBandOf('C2')).toBe('c');
    expect(berBandOf('D1')).toBe('d');
    expect(berBandOf('E2')).toBe('e');
    expect(berBandOf('F')).toBe('f');
    expect(berBandOf('G')).toBe('g');
  });

  it('UX-LS-8: a home that needs no BER is exempt, and says so in words', () => {
    expect(berBandOf('exempt')).toBe('exempt');
    expect(berWords('exempt')).toBe('Exempt');
  });

  it('UX-LS-12: anything that isn’t a rating has no badge', () => {
    expect(berBandOf(null)).toBeNull();
    expect(berBandOf('')).toBeNull();
    expect(berBandOf('H1')).toBeNull();
    expect(berBandOf('C4')).toBeNull();
  });

  it('UX-LS-12: the rating is written as the certificate writes it', () => {
    expect(berWords(' c2 ')).toBe('C2');
  });
});
