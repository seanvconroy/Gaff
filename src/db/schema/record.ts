import { sql } from 'drizzle-orm';
import {
  type AnyPgColumn,
  bigint,
  check,
  index,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth';
import { createdAt, tenantPolicy } from './columns';
import { landlords } from './lettings';
import { organisations } from './organisations';

/** `staff` is one of Gaff's own team, who can confirm an agency and nothing else (Q13, Q32). */
export const actorType = pgEnum('actor_type', [
  'person',
  'ai',
  'system',
  'renter',
  'landlord',
  'staff',
]);

/**
 * The append-only log behind each letting's record (R27, ADR-0006). A trigger blocks
 * updates and deletes. Payloads never hold personal data: only IDs, codes, counts and dates.
 */
export const events = pgTable(
  'events',
  {
    id: bigint({ mode: 'number' }).primaryKey().generatedAlwaysAsIdentity(),
    organisationId: uuid()
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    lettingId: uuid(),
    occurredAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    actorType: actorType().notNull(),
    actorId: text(),
    type: text().notNull(),
    subjectType: text(),
    subjectId: text(),
    data: jsonb().$type<Record<string, unknown>>().notNull().default({}),
  },
  (t) => [
    index('events_letting_idx').on(t.organisationId, t.lettingId, t.occurredAt),
    tenantPolicy(),
  ],
).enableRLS();

/**
 * Who decided what, when, and on what basis (ADR-0007). Only a person decides:
 * a signed-in member, or the home’s landlord on their own link.
 */
export const decisions = pgTable(
  'decisions',
  {
    id: uuid().primaryKey().defaultRandom(),
    organisationId: uuid()
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    lettingId: uuid(),
    kind: text().notNull(),
    /** The signed-in member who decided, or null when the home's landlord did. */
    decidedBy: text().references(() => users.id),
    /** The landlord who decided, on their own private link. Theirs is recorded as theirs. */
    decidedByLandlordId: uuid().references((): AnyPgColumn => landlords.id),
    decidedAt: createdAt(),
    /** Snapshot of what the person saw: criteria, ranking positions and reason codes (IDs only). */
    basis: jsonb().$type<Record<string, unknown>>().notNull().default({}),
  },
  (t) => [
    index('decisions_letting_idx').on(t.organisationId, t.lettingId),
    check('decisions_one_decider', sql`num_nonnulls(${t.decidedBy}, ${t.decidedByLandlordId}) = 1`),
    tenantPolicy(),
  ],
).enableRLS();
