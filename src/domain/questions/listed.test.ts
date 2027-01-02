import { describe, expect, it } from 'vitest';
import { answerFromListing } from './listed';

const says = (topic: Parameters<typeof answerFromListing>[0], facts: object, parking?: string) =>
  answerFromListing(topic, { parking: parking ?? null, more: facts });

describe('What a listing already answers', () => {
  it('says yes or no to what the lister said', () => {
    expect(says('parking', {}, 'space')).toBe('Yes, there is.');
    expect(says('parking', {}, 'none')).toBe('No, sorry, there isn’t any.');
    expect(says('parking', {}, 'street')).toBe('There’s on-street parking.');
    expect(says('lift', { lift: false })).toBe('No, sorry, there isn’t one.');
    expect(says('dishwasher', { appliances: ['dishwasher'] })).toBe('Yes, there is.');
    expect(says('balcony', { outdoorSpace: 'none' })).toBe('No, sorry, there isn’t one.');
    expect(says('garden', { outdoorSpace: 'shared_garden' })).toBe('There’s a shared garden.');
  });

  it('never takes a box nobody ticked for a no', () => {
    expect(says('parking', {})).toBeNull();
    expect(says('dishwasher', { appliances: ['dryer'] })).toBeNull();
    expect(says('garden', { outdoorSpace: 'balcony' })).toBeNull();
    expect(says('storage', {})).toBeNull();
    const listing = { balcony: false, bikeStorage: false };
    expect(says('balcony', { listing })).toBeNull();
    expect(says('bikes', { listing })).toBeNull();
    expect(says('lift', { listing, lift: false })).toBeNull();
  });
});
