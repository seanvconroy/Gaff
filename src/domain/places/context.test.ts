import { describe, expect, it } from 'vitest';
import { contextWords } from './context';

describe('M56: where a place is, without what kind of place it is', () => {
  it('M56: drops "Area in", "Village in" and "Townland near"', () => {
    expect(contextWords('Area in Cork city')).toBe('Cork city');
    expect(contextWords('Village in County Kildare')).toBe('Co. Kildare');
    expect(contextWords('Townland near Malahide, County Dublin')).toBe('Malahide, Co. Dublin');
  });

  it('M56: leaves a street’s or a landmark’s neighbourhood as it is, with "Co." for the county', () => {
    expect(contextWords('Rathgar, Dublin 6')).toBe('Rathgar, Dublin 6');
    expect(contextWords('Youghal, County Cork')).toBe('Youghal, Co. Cork');
    expect(contextWords('County Kerry')).toBe('Co. Kerry');
  });
});
