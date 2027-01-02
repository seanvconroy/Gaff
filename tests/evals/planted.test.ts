import { describe, expect, it } from 'vitest';
import { fakeAi } from '@/adapters/ai/fake';
import { gradeSubmission, howMany, readerFor, submissions, summarisePlanted } from './planted';

const read = readerFor((request) => fakeAi.readDocument(request));

describe('made-up documents with something planted in them', () => {
  it('catches what was planted, and says nothing about the ones that are right', async () => {
    const graded = [];
    for (const each of submissions) graded.push(await gradeSubmission(each, read));
    expect(howMany).toBe(53);
    expect(graded.filter((each) => each.missed.length + each.falseAlarms.length > 0)).toEqual([]);
    expect(summarisePlanted(graded)).toMatchObject({ missed: 0, falseAlarms: 0, passed: true });
  });

  it('fails a reader that misses, and one that cries wolf', () => {
    const graded = { what: '', caught: ['1: edited'], missed: [], falseAlarms: [] };
    expect(summarisePlanted([graded]).passed).toBe(true);
    expect(summarisePlanted([{ ...graded, missed: ['2: edited'] }]).passed).toBe(false);
    expect(summarisePlanted([{ ...graded, falseAlarms: ['2: a', '3: b'] }]).passed).toBe(false);
  });
});
