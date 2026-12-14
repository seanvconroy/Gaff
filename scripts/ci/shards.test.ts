import { readdirSync, readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import {
  assignShards,
  fileSeconds,
  flakyTests,
  mergeTimings,
  secondsFor,
  type Report,
} from './shards';

const total = (files: string[], timings: Record<string, number>) =>
  files.reduce((sum, file) => sum + (timings[file] ?? 0), 0);

describe('CI: the journeys are split into parts by how long each file takes', () => {
  it('CI: every file is in exactly one part', () => {
    const files = ['a.spec.ts', 'b.spec.ts', 'c.spec.ts', 'd.spec.ts', 'e.spec.ts'];
    const parts = assignShards(files, { 'a.spec.ts': 50, 'b.spec.ts': 10 }, 3);
    expect(parts).toHaveLength(3);
    expect(parts.flat().sort()).toEqual(files);
  });

  it('CI: parts are balanced by seconds, not by how many files they hold', () => {
    const timings = { 'long.spec.ts': 100, 'a.spec.ts': 30, 'b.spec.ts': 30, 'c.spec.ts': 40 };
    const parts = assignShards(Object.keys(timings), timings, 2);
    expect(parts).toEqual([['long.spec.ts'], ['a.spec.ts', 'b.spec.ts', 'c.spec.ts']]);
    expect(parts.map((part) => total(part, timings))).toEqual([100, 100]);
  });

  it('CI: the split is the same whatever order the files are listed in', () => {
    const timings = { 'a.spec.ts': 20, 'b.spec.ts': 20, 'c.spec.ts': 20, 'd.spec.ts': 5 };
    const files = Object.keys(timings);
    expect(assignShards([...files].reverse(), timings, 3)).toEqual(assignShards(files, timings, 3));
  });

  it('CI: a file nobody has timed yet counts as a typical one', () => {
    const timings = { 'a.spec.ts': 10, 'b.spec.ts': 20, 'c.spec.ts': 90 };
    expect(secondsFor(['a.spec.ts', 'b.spec.ts', 'c.spec.ts', 'new.spec.ts'], timings)).toEqual(
      new Map([
        ['a.spec.ts', 10],
        ['b.spec.ts', 20],
        ['c.spec.ts', 90],
        ['new.spec.ts', 20],
      ]),
    );
    // With no timings at all, every file counts the same and the parts hold the same number.
    const parts = assignShards(['a.spec.ts', 'b.spec.ts', 'c.spec.ts', 'd.spec.ts'], {}, 2);
    expect(parts.map((part) => part.length)).toEqual([2, 2]);
  });

  it('CI: a number of parts that is not a whole number above zero is refused', () => {
    expect(() => assignShards(['a.spec.ts'], {}, 0)).toThrow();
    expect(() => assignShards(['a.spec.ts'], {}, 1.5)).toThrow();
  });

  it("CI: the committed timings split today's journeys into eight parts within 15% of even", () => {
    const files = readdirSync('tests/e2e').filter((name) => name.endsWith('.spec.ts'));
    const timings = JSON.parse(readFileSync('tests/e2e/timings.json', 'utf8')) as Record<
      string,
      number
    >;
    const seconds = secondsFor(files, timings);
    const parts = assignShards(files, timings, 8);
    expect(parts.flat().sort()).toEqual([...files].sort());
    const totals = parts.map((part) => part.reduce((sum, file) => sum + seconds.get(file)!, 0));
    const even = totals.reduce((sum, n) => sum + n, 0) / 8;
    expect(Math.max(...totals)).toBeLessThanOrEqual(even * 1.15);
  });
});

const report: Report = {
  suites: [
    {
      file: 'slice2.spec.ts',
      specs: [
        { title: 'R18: checks', tests: [{ results: [{ duration: 31_400, status: 'passed' }] }] },
      ],
      suites: [
        {
          file: 'slice2.spec.ts',
          specs: [
            {
              title: 'R20: the offer',
              tests: [
                {
                  results: [
                    { duration: 60_000, status: 'timedOut' },
                    { duration: 26_100, status: 'passed' },
                  ],
                },
              ],
            },
          ],
        },
      ],
    },
    {
      file: 'tests/e2e/onboarding.spec.ts',
      specs: [{ title: 'UX-AC-1', tests: [{ results: [{ duration: 300, status: 'passed' }] }] }],
    },
  ],
};

describe("CI: timings are read from Playwright's own report", () => {
  it('CI: a file takes the sum of its tests, each by its last try, in whole seconds', () => {
    expect(fileSeconds(report)).toEqual({ 'slice2.spec.ts': 58, 'onboarding.spec.ts': 1 });
  });

  it('CI: a test that passed only on a second try is named as flaky', () => {
    expect(flakyTests(report)).toEqual(['slice2.spec.ts: R20: the offer']);
  });

  it('CI: new timings replace old ones, and a file that is gone is forgotten', () => {
    expect(
      mergeTimings(
        { 'a.spec.ts': 10, 'gone.spec.ts': 40, 'kept.spec.ts': 7 },
        { 'a.spec.ts': 14, 'b.spec.ts': 3 },
        ['kept.spec.ts', 'b.spec.ts', 'a.spec.ts'],
      ),
    ).toEqual({ 'a.spec.ts': 14, 'b.spec.ts': 3, 'kept.spec.ts': 7 });
  });
});
