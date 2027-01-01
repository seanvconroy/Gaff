import { describe, expect, it } from 'vitest';
import {
  answerFromHome,
  askedInFirstMessage,
  isAboutTheHome,
  asksForAnAdjustment,
  asksToView,
  isYesOrNo,
  saidAs,
  saysNothingMore,
  topicOf,
} from './topics';

describe('What a question is about', () => {
  it('knows the simplest forms, however they are put', () => {
    for (const asked of [
      'Is there parking?',
      'Hi, is there any parking at the apartment?',
      'Does it come with a parking space',
      'Just wondering if there is parking available?',
      'Do you have car parking?',
    ]) {
      expect(topicOf(asked), asked).toBe('parking');
    }
    expect(topicOf('Does the apartment have a balcony?')).toBe('balcony');
    expect(topicOf('Is there a lift in the building?')).toBe('lift');
    expect(topicOf('Is there somewhere to keep my bike?')).toBe('bikes');
  });

  it('leaves anything with more to it in its own words', () => {
    for (const asked of [
      'How much is the parking?',
      'Is there parking for two cars?',
      'Is there free parking on the street?',
      'Is there parking or a garage?',
      'Is there a balcony or garden?',
      'Is there private parking?',
      'Is parking included?',
      'Is there a lift big enough for a piano?',
      'Is the parking underground?',
      'Is there a park nearby?',
      'Is there no parking?',
    ]) {
      expect(topicOf(asked), asked).toBeNull();
    }
  });

  it('offers Yes and No only where they answer it', () => {
    expect(isYesOrNo('Is there parking?')).toBe(true);
    expect(isYesOrNo('Could we move in on the 1st?')).toBe(true);
    expect(isYesOrNo('What’s the heating?')).toBe(false);
    expect(isYesOrNo('Is the heating gas or electric?')).toBe(false);
    expect(saidAs('yes', 'Is there any parking?')).toBe('Yes, there is.');
    expect(saidAs('no', 'Is there a lift?')).toBe('No, sorry, there isn’t one.');
    expect(saidAs('no', 'Could we move in on the 1st?')).toBe('No, sorry.');
  });
});

describe('Whose answer it is', () => {
  it('is everyone’s when it’s about the home, and theirs alone when it’s about them', () => {
    expect(isAboutTheHome('What’s the heating?')).toBe(true);
    expect(isAboutTheHome('Is there somewhere to keep my bike?')).toBe(true);
    expect(isAboutTheHome('Could we move in on the 1st?')).toBe(false);
    expect(isAboutTheHome('I’m starting work in March, is that ok?')).toBe(false);
  });
});

describe('What a first message asks', () => {
  it('leaves out what the first email says itself', () => {
    expect(askedInFirstMessage('Hi, is this still available? We could move in January.')).toEqual(
      [],
    );
    expect(
      askedInFirstMessage('Is it available? When can I view it? Are there viewings this week?'),
    ).toEqual([]);
    expect(askedInFirstMessage('Is it available from the 1st of March?')).toEqual([
      'Is it available from the 1st of March?',
    ]);
  });

  it('keeps the rest, each once', () => {
    expect(
      askedInFirstMessage(
        'Hi, is the apartment still available? Is there parking? Does it have a parking space? What’s the heating?',
      ),
    ).toEqual(['Is there parking?', 'What’s the heating?']);
  });
});

describe('What goes straight to a person', () => {
  it('knows when someone needs something changed', () => {
    expect(asksForAnAdjustment('I use a wheelchair. Is there a lift?')).toBe(true);
    expect(asksForAnAdjustment('My mother is blind, could her guide dog come?')).toBe(true);
    expect(asksForAnAdjustment('Is there a lift?')).toBe(false);
    expect(asksForAnAdjustment('Is there parking?')).toBe(false);
  });
});

describe('What the home’s own record answers', () => {
  const home = { monthlyRentCents: 215_000, berRating: 'B2' };
  it('says its rent and its BER', () => {
    expect(answerFromHome('How much is the rent?', home)).toBe('It’s €2,150 a month.');
    expect(answerFromHome('What’s the monthly rent?', home)).toBe('It’s €2,150 a month.');
    expect(answerFromHome('What is the BER rating?', home)).toBe('The BER is B2.');
  });
  it('says nothing it doesn’t know, or wasn’t asked', () => {
    expect(answerFromHome('How much is the deposit?', home)).toBeNull();
    expect(answerFromHome('How much is the rent if I take parking?', home)).toBeNull();
    expect(
      answerFromHome('How much is the rent?', { monthlyRentCents: null, berRating: null }),
    ).toBeNull();
  });
});

describe('A reply by email', () => {
  it('can ask to view', () => {
    expect(asksToView('Yes please!')).toBe(true);
    expect(asksToView('Hi Aoife, we’d love to see it. Thanks')).toBe(true);
    expect(
      asksToView('No thanks, I’d like to see something bigger but this isn’t it, I don’t want it'),
    ).toBe(false);
    expect(asksToView('Yesterday I found a place')).toBe(false);
    expect(asksToView('Is there parking?')).toBe(false);
  });
  it('tells whether the home is available from whether something in it is', () => {
    const home = { monthlyRentCents: null, berRating: null };
    expect(answerFromHome('Is it still available?', home)).toBe('Yes, it’s still available.');
    expect(answerFromHome('Is the apartment available?', home)).toBe('Yes, it’s still available.');
    expect(answerFromHome('Is the parking available?', home)).toBeNull();
    expect(askedInFirstMessage('Is the parking available?')).toEqual(['Is the parking available?']);
    expect(askedInFirstMessage('Is the apartment available?')).toEqual([]);
  });
  it('can need nothing', () => {
    expect(saysNothingMore('Thanks a million!\nPriya', 'Priya Nair')).toBe(true);
    expect(saysNothingMore('Great, thank you')).toBe(true);
    expect(saysNothingMore('Not interested', 'Priya Nair')).toBe(false);
    expect(saysNothingMore('No', 'Priya Nair')).toBe(false);
    expect(saysNothingMore('We’ve found somewhere else, thanks')).toBe(false);
  });
});
