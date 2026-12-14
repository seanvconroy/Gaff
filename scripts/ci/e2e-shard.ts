/**
 * Prints the journey files of one part of the end-to-end run, for CI:
 *   tsx scripts/ci/e2e-shard.ts 3/8     the files of part 3 of 8, on one line
 *   tsx scripts/ci/e2e-shard.ts 8       every part, with the seconds each is expected to take
 * The split is by how long each file took last time (tests/e2e/timings.json; see shards.ts) and
 * by how many journeys run at a time in a part (E2E_WORKERS; one if it isn't set).
 */
import { readdirSync, readFileSync } from 'node:fs';
import { assignShards, partSeconds, secondsFor, type Timings } from './shards';

const DIRECTORY = 'tests/e2e';
const files = readdirSync(DIRECTORY).filter((name) => name.endsWith('.spec.ts'));
const timings = JSON.parse(readFileSync(`${DIRECTORY}/timings.json`, 'utf8')) as Timings;

const [first, second] = (process.argv[2] ?? '').split('/').map(Number);
const count = second ?? first;
const part = second === undefined ? undefined : first;
if (
  !count ||
  !Number.isInteger(count) ||
  (part !== undefined && !(Number.isInteger(part) && part >= 1 && part <= count))
) {
  console.error('Say which part of how many, "3/8", or how many parts, "8".');
  process.exit(1);
}

// How many journeys run at a time in a part: the same number Playwright is given.
const workers = Math.max(1, Math.floor(Number(process.env.E2E_WORKERS ?? 1)) || 1);
const parts = assignShards(files, timings, count, workers);
if (part === undefined) {
  const seconds = secondsFor(files, timings);
  parts.forEach((names, index) => {
    const takes = partSeconds(names, seconds, workers);
    console.log(
      `${index + 1} of ${count}: about ${takes}s with ${workers} at a time, ${names.join(' ')}`,
    );
  });
} else {
  const names = parts[part - 1]!;
  if (names.length === 0) {
    // With no file named, Playwright would run every journey.
    console.error(`Part ${part} of ${count} has no journeys: there are fewer files than parts.`);
    process.exit(1);
  }
  console.log(names.map((name) => `${DIRECTORY}/${name}`).join(' '));
}
