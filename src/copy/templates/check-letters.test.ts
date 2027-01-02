import { describe, expect, it } from 'vitest';
import { letterText } from '@/domain/messages/letter';
import { checksReminderLetter, referenceLetter, referenceMissingLetter } from './check-letters';
import type { LetterFrom, LetterHome } from './letters';

const from: LetterFrom = {
  name: 'Larkfield Lettings',
  logo: null,
  licence: '000000',
  phone: '020 910 0142',
  person: 'Aoife',
  owner: false,
  privacyUrl: 'https://gaff.test/privacy/larkfield',
};
const home: LetterHome = {
  address: 'Apartment 14, Linden Mill',
  monthlyRentCents: 215_000,
  berRating: 'B2',
  papers: [],
  photo: null,
};
const to = {
  renterName: 'Ana Silva',
  from,
  home,
  source: 'daft' as const,
  pageUrl: 'https://gaff.test/r/abc',
};

describe('Emails about the checks', () => {
  it('a referee learns who asks and why, and nothing of the home', () => {
    const ask = (isReminder: boolean) =>
      letterText(
        referenceLetter({
          refereeName: 'Orla Brennan',
          renterName: 'Ana Silva',
          is: 'landlord',
          from,
          home,
          isReminder,
          pageUrl: 'https://gaff.test/reference/abc',
        }).letter,
      );
    expect(ask(false)).toContain('gave us your name as their last landlord.');
    expect(ask(false)).not.toMatch(/Linden|2,150|still waiting/);
    expect(ask(true)).toContain('Ana is still waiting for this one.');
  });

  it('a renter hears what happened to a reference, with no blame, and what to do', () => {
    const letter = (why: 'cant_give' | 'undelivered' | 'no_answer') =>
      letterText(referenceMissingLetter(to, 'Orla Brennan', why).letter);
    expect(letter('undelivered')).toContain('Check their email address');
    expect(letter('no_answer')).toContain('Orla Brennan hasn’t answered');
    expect(letter('cant_give')).toContain('Ask someone else: https://gaff.test/r/abc');
  });

  it('a reminder names what’s left, and puts no date on it', () => {
    const text = letterText(checksReminderLetter(to, ['show who you are']).letter);
    expect(text).toContain('Still to do: show who you are.');
    expect(text).not.toMatch(/\b(by|before) (Monday|Friday|\d)/);
  });
});
