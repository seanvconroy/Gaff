import { describe, expect, it } from 'vitest';
import { bookableTimes, daysOffered, placesIn, readTimes, suggestedTime } from './times';

const now = new Date('2027-02-08T09:42:00Z'); // A Monday.

describe('“When suits you?”', () => {
  it('offers the next seven days, and suggests Saturday morning', () => {
    expect(daysOffered(now)).toEqual([
      '2027-02-09',
      '2027-02-10',
      '2027-02-11',
      '2027-02-12',
      '2027-02-13',
      '2027-02-14',
      '2027-02-15',
    ]);
    expect(suggestedTime(now)).toEqual({ date: '2027-02-13', window: 'morning' });
    // On a Friday, tomorrow is too soon: nobody would have time to answer.
    expect(suggestedTime(new Date('2027-02-12T09:00:00Z')).date).toBe('2027-02-14');
  });

  it('two hours are six times of twenty minutes, two people at each', () => {
    const read = readTimes({ date: '2027-02-13', window: 'morning' }, now);
    if (!read.ok) throw new Error(read.problem.message);
    expect(read.times).toMatchObject({
      startsAt: new Date('2027-02-13T10:00:00Z'),
      endsAt: new Date('2027-02-13T12:00:00Z'),
      slotMinutes: 20,
      atATime: 2,
    });
    expect(bookableTimes(read.times)).toHaveLength(6);
    expect(placesIn(read.times)).toBe(12);
  });

  it('takes a time of their own, in Irish time all year round', () => {
    const read = readTimes(
      { date: '2027-04-03', start: '17:30', end: '18:30', minutes: '15', atATime: '1' },
      now,
    );
    if (!read.ok) throw new Error(read.problem.message);
    expect(read.times.startsAt).toEqual(new Date('2027-04-03T16:30:00Z'));
    expect(placesIn(read.times)).toBe(4);
  });

  it('says what needs another look, at its field', () => {
    const problem = (values: Parameters<typeof readTimes>[0]) => {
      const read = readTimes(values, now);
      return read.ok ? null : `${read.problem.field}: ${read.problem.message}`;
    };
    expect(problem({})).toBe('date: Choose a day');
    expect(problem({ date: '2027-02-01', window: 'morning' })).toBe(
      'date: Choose a day that hasn’t passed',
    );
    expect(problem({ date: '2028-02-01', window: 'morning' })).toBe('date: Choose a day sooner');
    expect(problem({ date: '2027-02-08', start: '08:00', end: '09:00' })).toBe(
      'start: That time has passed',
    );
    expect(problem({ date: '2027-02-13' })).toBe('start: Choose when it starts');
    expect(problem({ date: '2027-02-13', start: '10:00' })).toBe('end: Choose when it ends');
    expect(problem({ date: '2027-02-13', start: '10:00', end: '10:10' })).toBe(
      'end: Leave at least 20 minutes',
    );
    expect(problem({ date: '2027-02-13', start: '08:00', end: '20:00' })).toBe(
      'end: Keep it to 6 hours',
    );
  });
});
