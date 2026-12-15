import { describe, expect, it } from 'vitest';
import { askHref, homePageHref } from './links';

describe('UX-AV-3: what search knows travels to a home, and on to asking to view', () => {
  it('UX-SR-6: a result opens the home by its public reference', () => {
    expect(homePageHref('3f9a1c2b7d4e')).toBe('/homes/3f9a1c2b7d4e');
  });

  it('UX-AV-3: the renter’s own plans go with it, in search’s own names; nothing else of the search does', () => {
    const filters = {
      where: ['ranelagh'],
      maxRent: 2000,
      beds: 2,
      pets: true as const,
      moveFrom: '2027-01-15',
      moveTo: '2027-01-30',
      stay: 12 as const,
      furnishing: ['furnished' as const],
    };
    // UX-SR-32: the earliest day they can move in, and how long they'd stay. "Pets considered"
    // is asked of a home, and says nothing of who is asking, so it doesn't travel.
    expect(homePageHref('3f9a1c2b7d4e', filters)).toBe(
      '/homes/3f9a1c2b7d4e?earliest=2027-01-15&stay=12',
    );
    expect(homePageHref('3f9a1c2b7d4e', { where: ['ranelagh'], pets: true })).toBe(
      '/homes/3f9a1c2b7d4e',
    );
    expect(askHref('3f9a1c2b7d4e', { stay: 6 })).toBe('/homes/3f9a1c2b7d4e/ask?stay=6');
  });
});
