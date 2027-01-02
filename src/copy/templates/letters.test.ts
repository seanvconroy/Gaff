import { describe, expect, it } from 'vitest';
import { letterText } from '@/domain/messages/letter';
import { firstLetter, questionAnswered, type LetterFrom, type LetterHome } from './letters';

const agency: LetterFrom = {
  name: 'Larkfield Lettings',
  logo: null,
  licence: '000000',
  phone: '020 910 0142',
  person: 'Aoife',
  owner: false,
  privacyUrl: 'https://gaff.test/privacy/larkfield',
};
const owner: LetterFrom = {
  ...agency,
  name: 'Niall Byrne',
  licence: null,
  phone: '020 910 0163',
  person: 'Niall',
  owner: true,
};
const home: LetterHome = {
  address: 'Apartment 14, Linden Mill',
  monthlyRentCents: 215_000,
  berRating: 'B2',
  papers: [],
  photo: null,
};
const first = {
  renterName: 'Priya Nair',
  from: agency,
  home,
  source: 'daft' as const,
  answers: [],
  passedOn: [],
  pageUrl: 'https://gaff.test/r/abc',
};

describe('The first email', () => {
  it('says it’s available, that it’s an AI, and who it answers for, then asks one thing', () => {
    const { subject, letter } = firstLetter({
      ...first,
      passedOn: [{ kind: 'question', topic: 'parking' }],
    });
    expect(subject).toBe('Yes, it’s still available: Apartment 14, Linden Mill');
    expect(letterText(letter)).toBe(
      [
        'Yes, it’s still available',
        '',
        'Hi Priya,',
        '',
        'I’m Gaff, an AI assistant answering for Aoife. I’ve asked Aoife about parking, and I’ll come back to you.',
        '',
        'Would you like to see it?',
        '',
        'Apartment 14, Linden Mill',
        '€2,150 a month · BER B2',
        '',
        'Ask to view: https://gaff.test/r/abc?view=1',
        '',
        'Ask a question: https://gaff.test/r/abc?ask=1',
        '',
        'Larkfield Lettings',
        'PSRA 000000, 020 910 0142. Daft passed on your details, and we use them only for this home.',
        '',
        'How we use your details: https://gaff.test/privacy/larkfield',
      ].join('\n'),
    );
  });

  it('comes from the owner where they let their own home, with no licence', () => {
    const { letter } = firstLetter({ ...first, from: owner });
    expect(letter.lines).toEqual(['I’m Gaff, an AI assistant answering for Niall, the owner.']);
    expect(letter.small).toMatch(/^020 910 0163\. Daft/);
  });

  it('answers what it knows, and passes the rest on', () => {
    const { letter } = firstLetter({
      ...first,
      answers: [{ question: 'Is there a lift?', answer: 'Yes, there is.' }],
      passedOn: [{ kind: 'question', topic: null }],
    });
    expect(letter.answers).toHaveLength(1);
    expect(letter.lines[0]).toContain('I’ve passed your question on to Aoife');
  });

  it('always gives a way to a person', () => {
    const { letter } = firstLetter({ ...first, from: { ...agency, phone: null } });
    expect(letter.small).toMatch(/^PSRA 000000\. Reply to this email to reach a person\./);
  });

  it('needs no rent, no BER and no name it can’t read', () => {
    const { letter } = firstLetter({
      ...first,
      renterName: 'j',
      home: { ...home, monthlyRentCents: null, berRating: null },
    });
    expect(letter.greeting).toBe('Hi,');
    expect(letter.home!.line).toBeNull();
  });
});

describe('A question answered later', () => {
  const later = {
    ...first,
    askedToView: false,
    byAi: false,
    answers: [{ question: 'Is there parking?', answer: 'Yes, there is.' }],
  };
  it('says the question and its answer, and asks again if they’d like to see it', () => {
    const { letter } = questionAnswered(later);
    expect(letterText(letter)).toContain('Is there parking?\nYes, there is.');
    expect(letter.button.label).toBe('Ask to view');
  });
  it('only opens their page once they’ve asked to view', () => {
    const { letter } = questionAnswered({ ...later, askedToView: true });
    expect(letter.ask).toBeNull();
    expect(letter.button.label).toBe('Open your page');
  });
});
