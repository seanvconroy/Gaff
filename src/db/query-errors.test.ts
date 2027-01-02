import { DrizzleQueryError } from 'drizzle-orm/errors';
import { describe, expect, it } from 'vitest';
import { withoutValues } from './query-errors';

describe('Rule 8: a query that fails', () => {
  it('says which query, and none of the values in it', () => {
    const cause = Object.assign(new Error('duplicate key value violates "people_email"'), {
      code: '23505',
      constraint: 'people_email',
      detail: 'Key (email)=(priya@example.ie) already exists.',
    });
    const made = new DrizzleQueryError(
      'insert into people values ($1, $2)',
      ['priya@example.ie', 'https://gaff.test/r/secret'],
      cause,
    );
    const error = withoutValues(made) as DrizzleQueryError;
    const logged = [error.message, error.stack, JSON.stringify(error), JSON.stringify(cause)];
    expect(logged.join()).not.toMatch(/priya|secret/);
    expect(error.message).toBe('Failed query: insert into people values ($1, $2)');
    expect(error.cause).toMatchObject({ code: '23505', constraint: 'people_email' });
  });

  it('is left alone if it isn’t a query’s', () => {
    const error = new Error('Priya');
    expect(withoutValues(error)).toBe(error);
  });
});
