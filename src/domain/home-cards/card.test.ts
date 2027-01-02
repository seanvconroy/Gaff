import { describe, expect, it } from 'vitest';
import { cardFor, quickly, type WaitingQuestion } from './card';

const asked = (over: Partial<WaitingQuestion> = {}): WaitingQuestion => ({
  id: 'q1',
  who: 'Priya',
  phone: '0871234567',
  question: 'Is there parking?',
  waits: 'no_facts',
  ...over,
});
const on = { answering: 'on' as const, asked: ['Priya'] };

describe('A home’s card shows the one thing that needs someone', () => {
  it('a new home asks one question, and says who asked', () => {
    expect(cardFor({ answering: 'waiting', asked: ['Priya'] })).toEqual({
      needsYou: true,
      pill: 'New enquiry',
      title: 'Priya just asked about this home',
      line: 'Let Gaff answer?',
      primary: 'switch_on',
      quiet: 'not_now',
      reply: null,
    });
    const title = (names: string[]) => cardFor({ answering: 'waiting', asked: names }).title;
    expect(title(['Priya', 'Tom'])).toBe('Priya and 1 other asked about this home');
    expect(title(['Priya', 'Tom', 'Ana'])).toBe('Priya and 2 others asked about this home');
    expect(title([])).toBe('Someone asked about this home');
  });

  it('once answered, nothing needs them, and they can change their mind', () => {
    expect(cardFor({ ...on, answered: { who: 'Priya', seconds: 40 } })).toMatchObject({
      needsYou: false,
      title: 'Priya was answered in 40 seconds',
      line: 'You don’t need to do anything.',
      primary: null,
      quiet: 'switch_off',
    });
    expect(cardFor({ ...on, answered: { who: 'Priya', seconds: 90_000 } }).title).toBe(
      'Priya has been answered',
    );
    expect(cardFor({ answering: 'off', asked: ['Priya', 'Tom'] })).toMatchObject({
      needsYou: false,
      line: '2 people have asked about it.',
      primary: 'switch_on',
    });
  });

  it('says the time it really took, while it’s worth saying', () => {
    expect([1, 40, 130, 5000].map(quickly)).toEqual(['a second', '40 seconds', '2 minutes', null]);
  });

  it('a question about the home is answered once for everyone, with a tap where that’s enough', () => {
    expect(cardFor({ ...on, question: asked() })).toMatchObject({
      needsYou: true,
      title: 'Is there parking?',
      line: 'Priya asked. Answer once, and Gaff tells anyone else who asks.',
      reply: { questionId: 'q1', how: 'yes_or_no', ring: null },
      quiet: null,
    });
    expect(cardFor({ ...on, question: asked({ question: 'What’s the heating?' }) }).reply).toEqual({
      questionId: 'q1',
      how: 'write',
      ring: null,
    });
    // What someone asks about themselves is theirs alone.
    expect(cardFor({ ...on, question: asked({ question: 'Could I move in sooner?' }) }).line).toBe(
      'Priya asked.',
    );
  });

  it('shows what someone wrote in full, with their number if they want to talk', () => {
    const text = 'Could I speak to someone?';
    expect(
      cardFor({ ...on, question: asked({ question: text, waits: 'asked_for_person' }) }),
    ).toMatchObject({
      title: 'Priya would like to talk to you',
      line: '“Could I speak to someone?”',
      reply: { how: 'write_or_leave', ring: '087 123 4567' },
    });
    expect(
      cardFor({ ...on, question: asked({ question: 'I use a wheelchair.', waits: 'adjustment' }) })
        .line,
    ).toBe('“I use a wheelchair.”');
  });

  it('an email that didn’t arrive becomes a phone number', () => {
    expect(
      cardFor({ ...on, question: asked({ question: '', waits: 'undelivered' }) }),
    ).toMatchObject({
      title: 'Our email didn’t reach Priya',
      line: null,
      reply: { how: 'ring', ring: '087 123 4567' },
    });
  });

  it('still brings questions when Gaff is switched off, and says why nothing has gone yet', () => {
    expect(cardFor({ answering: 'off', asked: ['Priya'], question: asked() }).needsYou).toBe(true);
    expect(cardFor({ ...on, confirming: true })).toMatchObject({
      needsYou: false,
      title: 'We’re confirming your agency',
      line: 'Priya is answered as soon as that’s done.',
    });
  });

  it('counts who would like to see it', () => {
    expect(cardFor({ ...on, toView: 1 }).title).toBe('1 person would like to see it');
    expect(cardFor({ ...on, toView: 3 }).title).toBe('3 people would like to see it');
  });
});
