import { describe, expect, it } from 'vitest';
import { fixtureGazetteer } from '@/domain/places/fixture';
import { parseSearch } from '@/domain/search/parse';
import { searchCopy } from './search';

const g = fixtureGazetteer();
const read = (words: string) => parseSearch(words, '2026-12-16', g).filters;

describe('Q74: the example searches in the empty search box', () => {
  it.each(searchCopy.examples)('“$long” is a search Gaff reads, with a place', ({ long }) => {
    const filters = read(long);
    expect(filters.where).toBeDefined();
    expect(Object.keys(filters).length).toBeGreaterThanOrEqual(3);
  });

  it.each(searchCopy.examples)('“$short” is read too, in fewer words', ({ long, short }) => {
    expect(short.length).toBeLessThan(long.length);
    expect(Object.keys(read(short)).length).toBeGreaterThanOrEqual(2);
  });

  it('rule 3: every example is about a home, never about who is looking', () => {
    const words = searchCopy.examples.flatMap(({ long, short }) => [long, short]).join(' ');
    expect(words).not.toMatch(
      /family|couple|professional|student|single|young|quiet|mature|working|HAP|\bfor (?:me|us|a)\b/i,
    );
  });

  it('there is more than one, so they can take turns, and few enough to go round once', () => {
    expect(searchCopy.examples.length).toBeGreaterThanOrEqual(2);
    expect(searchCopy.examples.length).toBeLessThanOrEqual(5);
  });
});
