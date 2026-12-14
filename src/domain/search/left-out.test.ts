import { describe, expect, it } from 'vitest';
import type { MoreFacts } from '@/domain/lettings/more-facts';
import { factsLeftOut } from './left-out';

describe('UX-SR-24: the facts renters search on that a home doesn’t state', () => {
  it('UX-SR-24: a home that states nothing leaves them all out', () => {
    expect(factsLeftOut({ bathrooms: null, furnished: null, parking: null, more: {} })).toEqual([
      'outdoor',
      'appliances',
      'parking',
      'bathrooms',
      'furnishing',
      'floor',
      'broadband',
    ]);
  });

  it('UX-SR-24: a fact stated either way isn’t left out', () => {
    expect(
      factsLeftOut({
        bathrooms: 1,
        furnished: 'unfurnished',
        parking: 'none',
        more: {
          outdoorSpace: 'none',
          appliances: ['washing_machine'],
          floor: 2,
          broadband: 'other',
        },
      }),
    ).toEqual([]);
  });

  it('UX-SR-24: a lift answers "Ground floor or a lift" without the floor', () => {
    const home = { bathrooms: 1, furnished: 'furnished', parking: 'space' };
    const rest: MoreFacts = { outdoorSpace: 'balcony', appliances: ['dryer'], broadband: 'fibre' };
    expect(factsLeftOut({ ...home, more: { ...rest, lift: true } })).toEqual([]);
    expect(factsLeftOut({ ...home, more: { ...rest, lift: false } })).toEqual(['floor']);
  });
});
