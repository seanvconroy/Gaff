import { eq } from 'drizzle-orm';
import type { PgColumn, PgTableWithColumns } from 'drizzle-orm/pg-core';
import type { ListingFact } from '@/domain/lettings/home';
import { lettings } from './schema';

type Columns = (typeof lettings)['_']['columns'];
type Known<C> =
  C extends PgColumn<infer Base, infer Runtime, infer Extra>
    ? PgColumn<Omit<Base, 'notNull'> & { notNull: true }, Runtime, Extra>
    : never;

/**
 * The homes someone added, which have everything a listing says. It is the `lettings` table
 * itself, typed as the database holds those homes to it (`lettings_facts_unless_from_enquiry`).
 *
 * The screens, messages and jobs built for added homes read through this. A home an enquiry made
 * never reaches them: `assertMayActOn` and `lettingDetailIn` turn it away, the lists filter on
 * `isAdded`, and it can't be live. Code for both kinds reads `lettings`, whose facts are
 * optional. This goes when the old screens do.
 */
export const addedHomes = lettings as unknown as PgTableWithColumns<{
  name: 'lettings';
  schema: undefined;
  dialect: 'pg';
  columns: { [K in keyof Columns]: K extends ListingFact ? Known<Columns[K]> : Columns[K] };
}>;

/** The condition every list of the old screens carries, so a home from an enquiry never shows. */
export const isAdded = eq(lettings.origin, 'added');
