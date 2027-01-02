import { DrizzleQueryError } from 'drizzle-orm/errors';
import { PgPreparedQuery } from 'drizzle-orm/pg-core';

/**
 * Rule 8: no personal data in the logs. Drizzle writes every value of a query that failed into
 * the error's message, and Postgres adds the row it refused (`detail`). Either could be a
 * renter's name, a private link or an IBAN, and whatever isn't caught is logged. So both are
 * taken out as the error is thrown, and the query, its code and the constraint are kept.
 */
export function withoutValues(error: unknown): unknown {
  if (!(error instanceof DrizzleQueryError)) return error;
  error.message = `Failed query: ${error.query}`;
  error.params = [];
  // The stack begins with the message as it first was.
  const frames = error.stack?.slice(error.stack.search(/\n\s+at /)) ?? '';
  error.stack = `Error: ${error.message}${frames}`;
  const { cause } = error;
  if (cause && typeof cause === 'object') {
    for (const key of ['detail', 'where', 'internalQuery']) {
      if (key in cause) (cause as unknown as Record<string, unknown>)[key] = undefined;
    }
  }
  return error;
}

type Runs = { queryWithCache: (...args: unknown[]) => Promise<unknown> };
const query = PgPreparedQuery.prototype as unknown as Runs & { isQuiet?: true };

/** Every query goes through this one method of Drizzle's, whoever makes it. Done once. */
export function keepValuesOutOfErrors(): void {
  if (query.isQuiet) return;
  const run = query.queryWithCache;
  if (typeof run !== 'function') throw new Error('Drizzle has changed: see src/db/query-errors.ts');
  query.queryWithCache = async function (this: unknown, ...args) {
    try {
      return await run.apply(this, args);
    } catch (error) {
      throw withoutValues(error);
    }
  };
  query.isQuiet = true;
}
