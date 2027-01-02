import { irishInstant, irishToday } from '@/lib/format';
import { slotLengths } from './viewing-session';

/**
 * "When suits you?": a day and a time of day, each one tap, with a day or a time of their own a
 * tap further. Everyone gets twenty minutes, two at a time, unless they say otherwise.
 */
export const windows = [
  { value: 'morning', label: 'Morning', start: '10:00', end: '12:00' },
  { value: 'afternoon', label: 'Afternoon', start: '13:00', end: '15:00' },
  { value: 'evening', label: 'Evening', start: '17:00', end: '19:00' },
] as const;

export const DEFAULT_MINUTES = 20;
export const DEFAULT_AT_A_TIME = 2;
/** As many as can sensibly be shown round together. */
export const MOST_AT_A_TIME = 10;
export { slotLengths };

const DAYS_OFFERED = 7;
const DAY = 86_400_000;

/** The next seven days, from tomorrow: a renter needs time to answer. */
export function daysOffered(now: Date): string[] {
  const noon = Date.parse(`${irishToday(now)}T12:00:00Z`);
  return Array.from({ length: DAYS_OFFERED }, (_, i) =>
    new Date(noon + (i + 1) * DAY).toISOString().slice(0, 10),
  );
}

const weekday = (date: string) => new Date(`${date}T12:00:00Z`).getUTCDay();

/** The next Saturday that leaves people two days to answer, in the morning. */
export function suggestedTime(now: Date): { date: string; window: string } {
  const days = daysOffered(now);
  return { date: days.slice(1).find((day) => weekday(day) === 6) ?? days[1]!, window: 'morning' };
}

export type TimesProblem = { field: 'date' | 'start' | 'end'; message: string };

export interface ViewingTimes {
  startsAt: Date;
  endsAt: Date;
  slotMinutes: number;
  atATime: number;
}

const CLOCK = /^([01]\d|2[0-3]):[0-5]\d$/;
const LONGEST_HOURS = 6;

/** What was chosen, as times people can book, or what needs another look. */
export function readTimes(
  values: {
    date?: string;
    window?: string;
    start?: string;
    end?: string;
    minutes?: string;
    atATime?: string;
  },
  now: Date,
): { ok: true; times: ViewingTimes } | { ok: false; problem: TimesProblem } {
  const no = (field: TimesProblem['field'], message: string) => ({
    ok: false as const,
    problem: { field, message },
  });
  const { date = '' } = values;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) {
    return no('date', 'Choose a day');
  }
  if (date < irishToday(now)) return no('date', 'Choose a day that hasn’t passed');
  if (Date.parse(date) - now.getTime() > 120 * DAY) return no('date', 'Choose a day sooner');
  const window = windows.find((each) => each.value === values.window);
  const start = window?.start ?? values.start ?? '';
  const end = window?.end ?? values.end ?? '';
  if (!CLOCK.test(start)) return no('start', 'Choose when it starts');
  if (!CLOCK.test(end)) return no('end', 'Choose when it ends');
  const startsAt = irishInstant(date, start);
  const endsAt = irishInstant(date, end);
  const slotMinutes =
    slotLengths.find((each) => String(each) === values.minutes) ?? DEFAULT_MINUTES;
  const atATime = Number(values.atATime);
  if (startsAt <= now) return no('start', 'That time has passed');
  const minutes = (endsAt.getTime() - startsAt.getTime()) / 60_000;
  if (minutes < slotMinutes) return no('end', `Leave at least ${slotMinutes} minutes`);
  if (minutes > LONGEST_HOURS * 60) return no('end', `Keep it to ${LONGEST_HOURS} hours`);
  return {
    ok: true,
    times: {
      startsAt,
      endsAt,
      slotMinutes,
      atATime:
        Number.isInteger(atATime) && atATime >= 1 && atATime <= MOST_AT_A_TIME
          ? atATime
          : DEFAULT_AT_A_TIME,
    },
  };
}

/** The times people can book, one after another. */
export function bookableTimes(times: ViewingTimes): Array<{ startsAt: Date; endsAt: Date }> {
  const step = times.slotMinutes * 60_000;
  const all = [];
  for (let at = times.startsAt.getTime(); at + step <= times.endsAt.getTime(); at += step) {
    all.push({ startsAt: new Date(at), endsAt: new Date(at + step) });
  }
  return all;
}

export const placesIn = (times: ViewingTimes) => bookableTimes(times).length * times.atATime;
