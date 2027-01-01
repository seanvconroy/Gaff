import { describe, expect, it } from 'vitest';
import { cardFor } from './card';

describe('A home’s card shows the one thing that needs someone', () => {
  it('a new home asks one question, and says who asked', () => {
    expect(cardFor({ answering: 'waiting', asked: ['Priya'] })).toEqual({
      needsYou: true,
      pill: 'New enquiry',
      title: 'Priya just asked about this home',
      line: 'Let Gaff answer?',
      primary: 'switch_on',
      quiet: 'not_now',
    });
    const title = (asked: string[]) => cardFor({ answering: 'waiting', asked }).title;
    expect(title(['Priya', 'Tom'])).toBe('Priya and 1 other asked about this home');
    expect(title(['Priya', 'Tom', 'Ana'])).toBe('Priya and 2 others asked about this home');
    expect(title([])).toBe('Someone asked about this home');
  });

  it('once answered, nothing needs them, and they can change their mind', () => {
    expect(cardFor({ answering: 'on', asked: ['Priya'] })).toMatchObject({
      needsYou: false,
      primary: null,
      quiet: 'switch_off',
    });
    expect(cardFor({ answering: 'off', asked: ['Priya', 'Tom'] })).toMatchObject({
      needsYou: false,
      line: '2 people have asked about it.',
      primary: 'switch_on',
    });
  });
});
