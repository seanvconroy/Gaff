import { spawn } from 'node:child_process';
import type { FullConfig } from '@playwright/test';
import pg from 'pg';
import { E2E_CRON_SECRET, e2eLanes, vercelJobs } from '../../playwright.config';
import { runMigrations } from '../../src/db/migrate';

type Lane = (typeof e2eLanes)[number];

/**
 * A fresh, migrated database for each lane of the run (one for each worker: playwright.config.ts),
 * and the real background worker for each; or, with E2E_JOBS=vercel, no worker and a tick every
 * few seconds, as on Vercel (ADR-0014).
 *
 * The first lane's database is built whole: every migration and the place index. The others are
 * copies of it, made before anything has connected to it, which takes a second or two each
 * where loading the index again takes most of twenty.
 */
export default async function globalSetup(config?: FullConfig): Promise<() => Promise<void>> {
  const wanted = config?.workers ?? 1;
  if (wanted > e2eLanes.length) {
    throw new Error(
      `${wanted} workers were asked for and there are ${e2eLanes.length} servers: set E2E_WORKERS, not --workers.`,
    );
  }
  const lanes = e2eLanes.slice(0, wanted);
  const [first, ...others] = lanes as [Lane, ...Lane[]];
  const nameOf = (lane: Lane) => new URL(lane.databaseUrl).pathname.slice(1);

  const admin = new pg.Client({
    connectionString: Object.assign(new URL(first.databaseUrl), {
      pathname: '/postgres',
    }).toString(),
  });
  await admin.connect();
  try {
    for (const lane of lanes) await dropDatabase(admin, nameOf(lane));
    await admin.query(`create database "${nameOf(first)}"`);
    await runMigrations(first.databaseUrl);
    // M56 (ADR-0018): the whole place index, loaded as a production deployment loads it.
    await loadThePlaceIndex(first);
    for (const lane of others) {
      await admin.query(`create database "${nameOf(lane)}" template "${nameOf(first)}"`);
    }
  } finally {
    await admin.end();
  }

  // UX-AG-1: the weekly job loads Gaff's copy of the PSRA register (the made-up sample here). It
  // is run now, on the empty databases, so every journey finds the same register from the start.
  await Promise.all(lanes.map(loadTheRegister));

  if (vercelJobs) {
    const tick = (lane: Lane) =>
      fetch(`${lane.appUrl}/api/cron/tick`, {
        headers: { authorization: `Bearer ${E2E_CRON_SECRET}` },
      }).catch(() => undefined);
    const timer = setInterval(() => lanes.forEach((lane) => void tick(lane)), 5_000);
    return async () => clearInterval(timer);
  }

  const workers = await Promise.all(lanes.map(startTheWorker));
  return async () => {
    for (const worker of workers) worker.kill('SIGTERM');
  };
}

/**
 * Drops a database left by the run before, whoever is still connected to it. Straight after a
 * run, Postgres's own autovacuum can be at work in it, and the journeys' role may not stop
 * that: the plain drop asks it to step aside, and a moment later it has.
 */
async function dropDatabase(admin: pg.Client, name: string): Promise<void> {
  for (let tries = 0; ; tries++) {
    try {
      await admin.query(`drop database if exists "${name}" with (force)`);
      return;
    } catch (error) {
      const notAllowed = (error as { code?: string }).code === '42501';
      if (!notAllowed || tries >= 20) throw error;
    }
    try {
      await admin.query(`drop database if exists "${name}"`);
      return;
    } catch {
      await new Promise((resolve) => setTimeout(resolve, 500));
    }
  }
}

/** `pnpm worker` for one lane: resolves once it says it has started. */
async function startTheWorker(lane: Lane): Promise<ReturnType<typeof spawn>> {
  const worker = spawn('pnpm', ['worker'], {
    env: { ...process.env, ...lane.env },
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  worker.stderr!.on('data', (chunk: Buffer) => process.stderr.write(`[worker] ${chunk}`));
  await new Promise<void>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('The worker did not start')), 30_000);
    worker.stdout!.on('data', (chunk: Buffer) => {
      if (chunk.toString().includes('Gaff worker started')) {
        clearTimeout(timer);
        resolve();
      }
    });
    worker.on('exit', (code) => reject(new Error(`The worker exited early (${code})`)));
  });
  return worker;
}

/** `pnpm places:load` against a lane's database: every place in Ireland the index knows. */
async function loadThePlaceIndex(lane: Lane): Promise<void> {
  const loader = spawn('pnpm', ['places:load'], {
    env: { ...process.env, ...lane.env },
    stdio: ['ignore', 'inherit', 'inherit'],
  });
  await new Promise<void>((resolve, reject) => {
    loader.on('exit', (code) =>
      code === 0 ? resolve() : reject(new Error(`The place index didn't load (${code})`)),
    );
  });
}

/**
 * Asks the app to run its daily jobs, as the daily cron does: that queues the refresh of the
 * register, which has never run on this database, and runs it. Then waits for the copy.
 */
async function loadTheRegister(lane: Lane): Promise<void> {
  const client = new pg.Client({ connectionString: lane.databaseUrl });
  await client.connect();
  try {
    for (let tries = 0; tries < 60; tries++) {
      const daily = await fetch(`${lane.appUrl}/api/cron/daily`, {
        headers: { authorization: `Bearer ${E2E_CRON_SECRET}` },
      }).catch(() => null);
      const { rows } = await client.query<{ n: number }>(
        'select count(*)::int as n from psra_register',
      );
      if (daily?.ok && rows[0]!.n > 0) return;
      await new Promise((resolve) => setTimeout(resolve, 1000));
    }
  } finally {
    await client.end();
  }
  throw new Error('The PSRA register was not loaded');
}
