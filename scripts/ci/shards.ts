/**
 * How CI splits the end-to-end journeys into parts that run side by side
 * (.github/workflows/ci.yml). Playwright's own `--shard` splits by the number of tests, and the
 * journeys differ a great deal in length, so one part took three minutes and another twelve.
 * Here each file goes to a part by how long it took last time (tests/e2e/timings.json), and by
 * how many journeys run at a time in a part (E2E_WORKERS, playwright.config.ts).
 *
 * Pure rules: no I/O. `e2e-shard.ts` and `e2e-timings.ts` are the commands.
 */

/** Seconds each journey file took, by file name: `{ "slice3.spec.ts": 136 }`. */
export type Timings = Record<string, number>;

/** What an untimed file counts as when nothing at all has been timed. */
const FALLBACK_SECONDS = 30;

/**
 * The seconds to expect of each file. A file with no timing yet (a new one) counts as a typical
 * file: the median of those that have one.
 */
export function secondsFor(files: readonly string[], timings: Timings): Map<string, number> {
  const known = files
    .map((file) => timings[file])
    .filter((seconds): seconds is number => typeof seconds === 'number' && seconds > 0)
    .sort((a, b) => a - b);
  const typical = known.length > 0 ? known[Math.floor((known.length - 1) / 2)]! : FALLBACK_SECONDS;
  return new Map(
    files.map((file) => {
      const seconds = timings[file];
      return [file, typeof seconds === 'number' && seconds > 0 ? seconds : typical];
    }),
  );
}

/**
 * How long a part takes with `workers` journeys at a time. Playwright starts a part's files in
 * order of name, each on the worker that is free first, so a long file late in the alphabet
 * starts late: this follows that order, where a plain sum divided by the workers would not.
 */
export function partSeconds(
  files: readonly string[],
  seconds: ReadonlyMap<string, number>,
  workers: number,
): number {
  const busyUntil = Array.from({ length: workers }, () => 0);
  for (const file of [...files].sort()) {
    const next = busyUntil.indexOf(Math.min(...busyUntil));
    busyUntil[next]! += seconds.get(file)!;
  }
  return Math.max(...busyUntil);
}

/**
 * Splits the files into `count` parts that take about the same time, with `workers` journeys at
 * a time in each: the longest file first, each to the part that would finish soonest with it.
 * Every file lands in exactly one part, and the answer depends only on the names, the timings
 * and the two numbers, so every runner works out the same split.
 */
export function assignShards(
  files: readonly string[],
  timings: Timings,
  count: number,
  workers = 1,
): string[][] {
  for (const [what, n] of [
    ['parts', count],
    ['workers', workers],
  ] as const) {
    if (!Number.isInteger(n) || n < 1) {
      throw new Error(`The number of ${what} must be a whole number above zero, not ${n}`);
    }
  }
  const names = [...new Set(files)].sort();
  const seconds = secondsFor(names, timings);
  const longestFirst = [...names].sort(
    (a, b) => seconds.get(b)! - seconds.get(a)! || a.localeCompare(b),
  );
  const parts = Array.from({ length: count }, () => ({ total: 0, files: [] as string[] }));
  for (const file of longestFirst) {
    // The part that would finish soonest with this file in it; of two alike, the one with less
    // to do in all; of two still alike, the earlier.
    let best = parts[0]!;
    let bestEnd = Infinity;
    for (const part of parts) {
      const end = partSeconds([...part.files, file], seconds, workers);
      if (end < bestEnd || (end === bestEnd && part.total < best.total)) {
        best = part;
        bestEnd = end;
      }
    }
    best.files.push(file);
    best.total += seconds.get(file)!;
  }
  return parts.map((part) => part.files.sort());
}

/** The parts of Playwright's JSON report that are read here. */
export interface Report {
  suites?: ReportSuite[];
}
interface ReportSuite {
  file?: string;
  specs?: { title: string; tests: { results: { duration: number; status?: string }[] }[] }[];
  suites?: ReportSuite[];
}

interface TimedTest {
  file: string;
  title: string;
  /** Milliseconds of the last try: the one that counted. */
  duration: number;
  tries: number;
  passed: boolean;
}

function testsIn(report: Report): TimedTest[] {
  const found: TimedTest[] = [];
  const walk = (suite: ReportSuite, file: string) => {
    for (const spec of suite.specs ?? []) {
      for (const test of spec.tests) {
        const last = test.results.at(-1);
        if (!last) continue;
        found.push({
          file,
          title: spec.title,
          duration: last.duration,
          tries: test.results.length,
          passed: last.status === 'passed',
        });
      }
    }
    for (const child of suite.suites ?? []) walk(child, file);
  };
  for (const suite of report.suites ?? []) {
    if (suite.file) walk(suite, suite.file.split('/').at(-1)!);
  }
  return found;
}

/**
 * Seconds per file in a report: the sum of its tests, each by its last try, so a try that failed
 * and was run again doesn't make a file look longer than it is.
 */
export function fileSeconds(report: Report): Timings {
  const milliseconds = new Map<string, number>();
  for (const test of testsIn(report)) {
    milliseconds.set(test.file, (milliseconds.get(test.file) ?? 0) + test.duration);
  }
  return Object.fromEntries(
    [...milliseconds]
      .sort(([a], [b]) => a.localeCompare(b))
      .map(([file, ms]) => [file, Math.max(1, Math.round(ms / 1000))]),
  );
}

/** Tests that failed and then passed when tried again, as "file: title". */
export function flakyTests(report: Report): string[] {
  return testsIn(report)
    .filter((test) => test.tries > 1 && test.passed)
    .map((test) => `${test.file}: ${test.title}`);
}

/**
 * The timings to keep: the new ones over the old, for the files that exist today, in order of
 * name.
 */
export function mergeTimings(old: Timings, fresh: Timings, files: readonly string[]): Timings {
  const merged: Timings = {};
  for (const file of [...files].sort()) {
    const seconds = fresh[file] ?? old[file];
    if (typeof seconds === 'number') merged[file] = seconds;
  }
  return merged;
}
