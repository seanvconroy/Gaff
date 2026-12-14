/**
 * How long the journeys took, from Playwright's JSON report (in CI, test-results/results.json).
 *   tsx scripts/ci/e2e-timings.ts summary <report.json>      Markdown for a CI job's summary
 *   tsx scripts/ci/e2e-timings.ts write <report.json>...     update tests/e2e/timings.json
 *
 * To bring the timings up to date from a CI run (worth doing when the parts drift apart):
 *   gh run download <run id> --pattern 'e2e-timings-*' --dir /tmp/timings
 *   pnpm exec tsx scripts/ci/e2e-timings.ts write $(find /tmp/timings -name results.json)
 */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { fileSeconds, flakyTests, mergeTimings, type Report, type Timings } from './shards';

const TIMINGS = 'tests/e2e/timings.json';
const [command, ...paths] = process.argv.slice(2);
const read = (path: string) => JSON.parse(readFileSync(path, 'utf8')) as Report;
const committed = () => JSON.parse(readFileSync(TIMINGS, 'utf8')) as Timings;

if (command === 'summary' && paths.length === 1) {
  const report = read(paths[0]!);
  const took = fileSeconds(report);
  const expected = committed();
  const flaky = flakyTests(report);
  const total = Object.values(took).reduce((sum, seconds) => sum + seconds, 0);
  const lines = [
    `**${total}s of journeys in ${Object.keys(took).length} files.**`,
    '',
    '| File | Took | Expected |',
    '| --- | ---: | ---: |',
    ...Object.entries(took)
      .sort(([, a], [, b]) => b - a)
      .map(([file, seconds]) => {
        const before = expected[file];
        return `| ${file} | ${seconds}s | ${before === undefined ? 'not timed yet' : `${before}s`} |`;
      }),
    '',
    flaky.length > 0
      ? `Passed only on a second try: ${flaky.join('; ')}.`
      : 'Nothing needed a second try.',
  ];
  console.log(lines.join('\n'));
} else if (command === 'write' && paths.length > 0) {
  const fresh: Timings = Object.assign({}, ...paths.map((path) => fileSeconds(read(path))));
  const files = readdirSync('tests/e2e').filter((name) => name.endsWith('.spec.ts'));
  const merged = mergeTimings(committed(), fresh, files);
  writeFileSync(TIMINGS, `${JSON.stringify(merged, null, 2)}\n`);
  console.log(`Wrote ${TIMINGS}: ${Object.keys(fresh).length} files timed afresh.`);
} else {
  console.error('Usage: e2e-timings.ts summary <report.json> | write <report.json>...');
  process.exit(1);
}
