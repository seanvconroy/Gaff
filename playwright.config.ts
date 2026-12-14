import { availableParallelism } from 'node:os';
import { defineConfig, devices } from '@playwright/test';

const firstPort = Number(process.env.E2E_PORT ?? 3100);
const firstDatabaseUrl =
  process.env.E2E_DATABASE_URL ?? 'postgres://gaff:gaff@localhost:5432/gaff_e2e';

/**
 * How many journeys run side by side on this machine: E2E_WORKERS, or three where there are four
 * processors or more, and one where there are fewer. Each has a lane of its own: its own
 * database and its own server, so no journey sees another's homes, mail or sign-in limits. Set
 * the number here and not with Playwright's `--workers`, which can't start the servers.
 */
export const e2eWorkers = Math.max(
  1,
  Math.floor(Number(process.env.E2E_WORKERS ?? (availableParallelism() >= 4 ? 3 : 1))) || 1,
);

/** The address and database of one lane. The first is `gaff_e2e` on 3100, as it always was. */
function laneAt(index: number): { port: number; appUrl: string; databaseUrl: string } {
  const databaseUrl = new URL(firstDatabaseUrl);
  if (index > 0) databaseUrl.pathname = `${databaseUrl.pathname}_${index + 1}`;
  const port = firstPort + index;
  return { port, appUrl: `http://localhost:${port}`, databaseUrl: databaseUrl.toString() };
}

/**
 * This process's lane. Playwright gives each of its workers a number from 0 (and gives a worker
 * that takes over from a failed one the same number), and loads this file in each of them. The
 * process that starts the run has none, and is in the first lane.
 */
const laneIndex = Number(process.env.TEST_PARALLEL_INDEX ?? 0);
if (laneIndex >= e2eWorkers) {
  throw new Error(
    `There are ${e2eWorkers} servers and this is worker ${laneIndex + 1}: set E2E_WORKERS, not --workers.`,
  );
}
const lane = laneAt(laneIndex);
export const E2E_DATABASE_URL = lane.databaseUrl;

/**
 * E2E_JOBS=vercel runs the journeys the way Vercel runs jobs (ADR-0014): no worker; jobs run
 * straight after the request that queued them, and a frequent call to the tick stands in for
 * the minute tick. Otherwise the real worker runs, as locally.
 */
export const vercelJobs = process.env.E2E_JOBS === 'vercel';
export const E2E_CRON_SECRET = 'e2e-cron-secret-at-least-16-characters';

/** UX-TS-5: the one made-up address on Gaff's own team in end-to-end runs. */
export const E2E_STAFF_EMAIL = 'founder@staff.gaff.test';
/** BA-9 (M98): a second, so someone other than the person who decided can decide an appeal. */
export const E2E_SECOND_STAFF_EMAIL = 'second@staff.gaff.test';

/** Environment for the web server and the worker in end-to-end runs (GAFF_ENV=test). */
const envOf = ({ appUrl, databaseUrl }: ReturnType<typeof laneAt>) => ({
  GAFF_ENV: 'test',
  DATABASE_URL: databaseUrl,
  APP_URL: appUrl,
  AUTH_SECRET: 'e2e-secret-that-is-at-least-32-characters',
  EMAIL_PROVIDER: 'dev',
  SMS_PROVIDER: 'fake',
  AI_PROVIDER: 'fake',
  INBOUND_DOMAIN: 'in.gaff.test',
  MAIL_FROM_DOMAIN: 'mail.gaff.test',
  DEV_TOOLS: '1',
  NEXT_TELEMETRY_DISABLED: '1',
  CRON_SECRET: E2E_CRON_SECRET,
  RUN_JOBS_AFTER_REQUESTS: vercelJobs ? '1' : '0',
  STAFF_EMAILS: `${E2E_STAFF_EMAIL},${E2E_SECOND_STAFF_EMAIL}`,
});
export const e2eEnv = envOf(lane);

/** Every lane of this run, for the set-up that makes their databases (tests/e2e/global-setup.ts). */
export const e2eLanes = Array.from({ length: e2eWorkers }, (_, index) => {
  const at = laneAt(index);
  return { ...at, env: envOf(at) };
});

/**
 * End-to-end tests run against a production build (`pnpm build` first). Global setup gives
 * each lane a fresh database and starts the real worker; each lane's web server is `next start`
 * on a port of its own. The tests in one file still run in order, in one lane.
 */
export default defineConfig({
  testDir: 'tests/e2e',
  outputDir: 'test-results',
  fullyParallel: false,
  workers: e2eWorkers,
  // Journeys that share a machine take longer, each of them: up to twice as long with three at
  // a time on four processors. The time a test is allowed grows with them, so that a slow
  // machine isn't read as a broken screen. What a test must find on the page is unchanged.
  timeout: e2eWorkers > 1 ? 60_000 : 30_000,
  retries: process.env.CI ? 1 : 0,
  // In CI the JSON report says how long each file took: every part's summary shows it, and it
  // is what keeps the parts the same length (scripts/ci/e2e-timings.ts).
  reporter: process.env.CI
    ? [
        ['github'],
        ['html', { open: 'never' }],
        ['json', { outputFile: 'test-results/results.json' }],
      ]
    : 'list',
  globalSetup: './tests/e2e/global-setup.ts',
  use: {
    baseURL: lane.appUrl,
    locale: 'en-IE',
    timezoneId: 'Europe/Dublin',
    trace: 'retain-on-failure',
  },
  projects: [{ name: 'chromium', use: { ...devices['Desktop Chrome'] } }],
  webServer: e2eLanes.map(({ port, appUrl, env }) => ({
    command: `pnpm start --port ${port}`,
    url: `${appUrl}/api/health/live`,
    reuseExistingServer: false,
    timeout: 120_000,
    env,
  })),
});
