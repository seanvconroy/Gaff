import { attachDatabasePool } from '@vercel/functions';
import { sql } from 'drizzle-orm';
import { drizzle, type NodePgDatabase } from 'drizzle-orm/node-postgres';
import pg from 'pg';
import { env } from '@/lib/env';
import { coldMark } from '@/server/ops/cold';
import { poolConfig } from './connection';
import { keepValuesOutOfErrors } from './query-errors';
import * as schema from './schema';

export type Db = NodePgDatabase<typeof schema>;
export type Tx = Parameters<Parameters<Db['transaction']>[0]>[0];

keepValuesOutOfErrors();

// One pool per process, kept across hot reloads in development.
const cache = globalThis as unknown as { gaffPool?: pg.Pool; gaffDb?: Db };

// On Vercel each function instance has its own pool. Connections go through Supabase's
// transaction pooler (ADR-0014), which shares a few database connections among many clients;
// idle ones are still let go quickly.
//
// Vercel suspends an instance between requests, and a suspended instance's timers don't run: an
// idle connection would be left open, and could be dead by the time the instance is woken, for
// the next request to wait on. Vercel's own helper keeps the instance up for the few seconds it
// takes the pool to close its idle connections (ADR-0036). It does nothing anywhere else.
const onVercel = process.env.VERCEL === '1';

export function pool(): pg.Pool {
  if (!cache.gaffPool) {
    coldMark('db_asked');
    const config = env();
    cache.gaffPool = new pg.Pool({
      ...poolConfig(config.DATABASE_URL, config.DATABASE_CA_CERT),
      max: onVercel ? 8 : 10,
      idleTimeoutMillis: onVercel ? 5_000 : 10_000,
    });
    if (onVercel) attachDatabasePool(cache.gaffPool);
    // An idle client can lose its connection; log it rather than crash the process.
    cache.gaffPool.on('error', (error) => console.error('Postgres pool error', error));
    cache.gaffPool.on('connect', (client) => {
      coldMark('db_connected');
      client.on('error', (error) => console.error('Postgres client error', error));
    });
  }
  return cache.gaffPool;
}

export function db(): Db {
  cache.gaffDb ??= drizzle(pool(), { schema, casing: 'snake_case' });
  return cache.gaffDb;
}

/**
 * Runs fn in a transaction scoped to one organisation. Row-level security hides every
 * other organisation's rows (ADR-0004). All tenant data access goes through here.
 */
export function withOrg<T>(organisationId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db().transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.org_id', ${organisationId}, true)`);
    return fn(tx);
  });
}

/**
 * Runs fn in a transaction that may see every organisation. Only for jobs that must work
 * across organisations (the outbox dispatcher, retention). Keep its use rare and obvious.
 */
export function withSystem<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db().transaction(async (tx) => {
    await tx.execute(sql`select set_config('app.rls_bypass', 'on', true)`);
    return fn(tx);
  });
}

/**
 * Runs fn in a transaction scoped to one person: the only way to what is theirs alone, such as
 * their profile (UX-AC-5, ADR-0016). Call it with the signed-in person's own ID and nobody
 * else's. An operator's path, withOrg(), never sets a person, so it can't read these rows.
 */
export function withPerson<T>(userId: string, fn: (tx: Tx) => Promise<T>): Promise<T> {
  return db().transaction(async (tx) => {
    await scopeToPerson(tx, userId);
    return fn(tx);
  });
}

/**
 * BA-16 (P33, P40): opens a chosen renter's own documents for one application to an open
 * transaction, in the renter's own request from their private link (src/server/documents/
 * renter.ts, and nowhere else: a compliance test holds it). withOrg() never sets this, so no
 * operator's path can read a renter's documents before they share them, and a statement of
 * other income never at all.
 */
export async function scopeToApplicant(tx: Tx, applicationId: string): Promise<void> {
  await tx.execute(sql`select set_config('app.applicant_id', ${applicationId}, true)`);
}

/**
 * Switches an open transaction to a person. Beside scopeToOrg(), it is only for a use case the
 * person starts themselves that also creates or joins an organisation (src/server/accounts).
 */
export async function scopeToPerson(tx: Tx, userId: string): Promise<void> {
  await tx.execute(sql`select set_config('app.person_id', ${userId}, true)`);
}

/** Switches an open transaction to an organisation, e.g. straight after creating it. */
export async function scopeToOrg(tx: Tx, organisationId: string): Promise<void> {
  await tx.execute(sql`select set_config('app.org_id', ${organisationId}, true)`);
}
