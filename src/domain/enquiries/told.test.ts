import { describe, expect, it } from 'vitest';
import { choicesFor, chosenFor, readTold, stillToAsk, toldByEnquiry, toldLine } from './told';

const today = '2027-01-02';

describe('A renter is asked only what their enquiry didn’t say', () => {
  it('carries over what the portal’s email said, and asks the rest', () => {
    const daft = toldByEnquiry({ adults: 2, hasPets: false, moveInDate: null });
    expect(daft).toEqual({ occupants: 2, hasPets: false });
    expect(stillToAsk(daft)).toEqual(['stayMonths', 'moveInDate']);
    expect(
      stillToAsk(toldByEnquiry({ adults: 1, hasPets: true, moveInDate: '2027-03-01' })),
    ).toEqual(['stayMonths']);
    expect(stillToAsk(null)).toEqual(['stayMonths', 'moveInDate', 'occupants', 'hasPets']);
    expect(stillToAsk({ stayMonths: 12, moveInDate: today, occupants: 1, hasPets: false })).toEqual(
      [],
    );
  });

  it('says it back in a line', () => {
    const told = { occupants: 2, moveInDate: '2027-03-01', stayMonths: 24, hasPets: true };
    expect(toldLine(told, today)).toBe('2 people · 1 March · two years · a pet');
    expect(toldLine({ occupants: 1, hasPets: false }, today)).toBe('1 person');
    expect(toldLine({ occupants: 1, hasPets: false }, today, { sayNoPets: true })).toBe(
      '1 person · no pets',
    );
    expect(toldLine({ moveInDate: today, stayMonths: 9 }, '2027-01-20')).toBe(
      'as soon as possible · less than a year',
    );
    // Kept by someone’s profile before these choices, or by the old side.
    expect(toldLine({ stayMonths: 6 }, today)).toBe('less than a year');
    expect(toldLine({ occupants: 8, stayMonths: 36 }, today)).toBe(
      '6 or more people · three years or more',
    );
    expect(toldLine({}, today)).toBeNull();
    expect(toldLine(null, today)).toBeNull();
  });

  it('offers a tap for each answer, and reads only those back', () => {
    expect(choicesFor('moveInDate', '2026-12-30').map((choice) => choice.label)).toEqual([
      'As soon as possible',
      '1 January',
      '1 February',
      '1 March',
    ]);
    for (const question of ['stayMonths', 'moveInDate', 'occupants', 'hasPets'] as const) {
      for (const { value } of choicesFor(question, today)) {
        const read = readTold(question, value, today);
        expect(read, `${question} ${value}`).not.toBeNull();
        expect(chosenFor(question, read!.answers, today)).toBe(value);
      }
    }
    expect(readTold('moveInDate', '2027-02-14', today)?.answers).toEqual({
      moveInDate: '2027-02-14',
    });
    expect(readTold('moveInDate', '2026-12-01', today)?.answers).toEqual({ moveInDate: today });
    for (const [question, value] of [
      ['moveInDate', '2029-01-01'],
      ['moveInDate', '2027-99-99'],
      ['moveInDate', 'soon'],
      ['occupants', '40'],
      ['hasPets', 'maybe'],
      ['stayMonths', '7'],
      ['income', '5000'],
    ]) {
      expect(readTold(question!, value!, today), `${question} ${value}`).toBeNull();
    }
  });
});
