import { describe, expect, it } from 'vitest';
import { applyingStanding, backTo, householdName } from './applying';

const person = (status: string, more = {}) => ({
  status,
  passedOver: null,
  staysOnListAt: null,
  ...more,
});

describe('Where someone stands once people can apply', () => {
  it('says nothing while viewings say it all', () => {
    for (const status of ['enquired', 'invited', 'waitlisted', 'booked', 'attended', 'no_show']) {
      expect(applyingStanding(person(status), false)).toBeNull();
    }
  });

  it('says the home is offered to someone else to everyone but them', () => {
    for (const status of ['enquired', 'booked', 'attended', 'applied']) {
      expect(applyingStanding(person(status), true)).toEqual({ at: 'someone_else', stays: false });
    }
    expect(applyingStanding(person('offered'), true)).toEqual({ at: 'offered' });
    // They were told no before, and that hasn't changed.
    expect(applyingStanding(person('not_invited'), true)).toBeNull();
  });

  it('keeps a no as it was told, and who asked to stay on the list', () => {
    const passed = { passedOver: 'someone_else', staysOnListAt: new Date() };
    expect(applyingStanding(person('not_chosen', passed), false)).toEqual({
      at: 'someone_else',
      stays: true,
    });
    expect(applyingStanding(person('not_chosen', { passedOver: 'none_chosen' }), true)).toEqual({
      at: 'none_chosen',
    });
    expect(applyingStanding(person('declined'), false)).toEqual({ at: 'withdrawn' });
  });
});

describe('A household', () => {
  it('is its first names', () => {
    expect(householdName(['Ana Costa'])).toBe('Ana');
    expect(householdName(['Ana Costa', 'Luís Costa'])).toBe('Ana and Luís');
    expect(householdName(['Grace A', 'Femi A', 'Aoibh B'])).toBe('Grace, Femi and Aoibh');
  });

  it('goes back to where it was when the home comes free', () => {
    expect(backTo({ hasApplied: true, came: true })).toBe('applied');
    expect(backTo({ hasApplied: false, came: true })).toBe('attended');
    expect(backTo({ hasApplied: false, came: false })).toBe('enquired');
  });
});
