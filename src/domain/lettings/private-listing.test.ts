import { describe, expect, it } from 'vitest';
import {
  privateSchema,
  firstProblem,
  resumeListing,
  listingOrder,
  headings,
  issue,
  deposit,
  rooms,
  publicLocation,
} from './private-listing';

describe('Whole property listings', () => {
  const home = privateSchema.parse({
    step: 0,
    type: 'apartment',
    single: 1,
    double: 2,
    rent: '1,800',
    address: {
      addressLine1: 'Apartment 3',
      addressLine2: 'Example Road',
      area: 'Ranelagh',
      county: 'Dublin',
      eircode: 'D06 F2X3',
    },
  });
  it('starts with location and validates in journey order while preserving saved step IDs', () => {
    const fresh = resumeListing();
    expect(fresh.step).toBe(1);
    expect(fresh.street).toBe(true);
    expect(firstProblem({ ...fresh, address: home.address }, 0)).toBe(2);
    expect(resumeListing({ ...fresh, step: 2, address: home.address }).street).toBe(true);
    expect(firstProblem(fresh, 0)).toBe(1);
    expect(firstProblem({ ...fresh, address: home.address, street: false }, 0)).toBe(0);
    expect(listingOrder.slice(0, 4)).toEqual([1, 2, 0, 4]);
    expect([...listingOrder].sort((a, b) => a - b)).toEqual(
      headings.map((_, i) => i).filter((i) => i !== 3 && i !== 9),
    );
  });
  it('resumes old type-only drafts at location without losing the property type', () => {
    const old = privateSchema.parse({ step: 0, type: 'studio' });
    expect(resumeListing(old)).toEqual({ ...old, step: 1 });
    expect(resumeListing({ ...home, step: 3 })).toMatchObject({ step: 2, street: false });
    expect(resumeListing({ ...home, step: 14, street: true })).toMatchObject({
      step: 2,
      street: false,
    });
    for (const step of [0, 1, 2, 4, 14]) {
      const draft = { ...home, step };
      expect(resumeListing(draft)).toEqual(draft);
    }
  });
  it('takes an older draft without an Eircode back to its address and blocks publishing', () => {
    const old = { ...home, step: 14, address: { ...home.address!, eircode: undefined } };
    expect(resumeListing(old)).toEqual({ ...old, step: 1 });
    expect(firstProblem(old, 3)).toBe(1);
    expect(issue(old, 1, 3)).toContain('Eircode');
  });
  it('requires an applicable rating and accepts an empty number', () => {
    expect(issue({ ...home, scale: 'current', rating: 'B' }, 7, 0)).toBeUndefined();
    expect(issue({ ...home, scale: 'previous', rating: 'B' }, 7, 0)).toBeTruthy();
    expect(
      issue({ ...home, scale: 'previous', rating: 'B2', berNumber: '123456789' }, 7, 0),
    ).toBeUndefined();
    expect(issue({ ...home, scale: 'current', rating: 'A0', berNumber: '012' }, 7, 0)).toMatch(
      /nine/,
    );
  });
  it('only offers exemption on the current scale and preserves older exempt drafts', () => {
    expect(issue({ ...home, rating: 'exempt' }, 7, 0)).toMatch(/issue date/);
    expect(issue({ ...home, scale: 'previous', rating: 'exempt' }, 7, 0)).toBeTruthy();
    expect(issue({ ...home, scale: 'current', rating: 'exempt' }, 7, 0)).toBeUndefined();
    const saved = privateSchema.parse({ ...home, scale: 'exempt', berNumber: '123456789' });
    expect(saved).toMatchObject({ scale: 'current', rating: 'exempt', berNumber: '' });
    expect(issue(saved, 7, 0)).toBeUndefined();
  });
  it('keeps the Eircode private with either display setting', () => {
    expect(publicLocation(home)).toBe('Ranelagh, Dublin');
    expect(publicLocation({ ...home, street: true })).toBe(
      'Apartment 3, Example Road, Ranelagh, Dublin',
    );
  });
  it('combines bedroom types except for studios', () => {
    expect(rooms(home)).toBe(3);
    expect(rooms({ ...home, type: 'studio' })).toBe(0);
  });
  it('checks rent, deposit and photos independently', () => {
    expect(deposit(home)).toBe(180000);
    expect(deposit({ ...home, deposit: 'none' })).toBe(0);
    expect(issue({ ...home, deposit: 'custom', amount: '1800.01' }, 11, 3)).toMatch(/deposit/);
    expect(issue(home, 11, 0)).toBeUndefined();
    expect(issue(home, 8, 2)).toBeTruthy();
    expect(issue(home, 8, 3)).toBeUndefined();
    expect(resumeListing({ ...home, step: 9 }).step).toBe(8);
    expect(issue({ ...home, tourUrl: 'https://example.com' }, 8, 3)).toMatch(/YouTube or Vimeo/);
    expect(issue({ ...home, tourUrl: 'https://vimeo.com/123' }, 8, 2)).toMatch(/three photos/);
  });
});
