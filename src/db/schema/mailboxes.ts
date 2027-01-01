import { sql } from 'drizzle-orm';
import { index, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { mailboxProviders, mailboxStatuses } from '@/domain/mailboxes/mailboxes';
import { users } from './auth';
import { createdAt, tenantPolicy } from './columns';
import { organisations } from './organisations';

/**
 * An inbox someone connected so its enquiries reach Gaff by themselves. Gaff can only read it,
 * and opens only what the portals and the agency's own website send.
 */
export const mailboxes = pgTable(
  'mailboxes',
  {
    id: uuid().primaryKey().defaultRandom(),
    organisationId: uuid()
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    /** Who connected it, and who signs in again if it closes. */
    connectedBy: text()
      .notNull()
      .references(() => users.id, { onDelete: 'cascade' }),
    provider: text({ enum: mailboxProviders }).notNull(),
    status: text({ enum: mailboxStatuses }).notNull(),
    /** The account they signed in with. */
    account: text(),
    /** The inbox read: theirs, or one they share ("lettings@…"). */
    address: text(),
    /** The key to it, sealed on its own (`sealJson`). Destroyed when they disconnect. */
    key: text(),
    connectedAt: timestamp({ withTimezone: true }),
    /** Everything that arrived before this has been looked at. Kept while it's closed. */
    readTo: timestamp({ withTimezone: true }),
    closedAt: timestamp({ withTimezone: true }),
    disconnectedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    // Two people who connect one inbox share one row, so each enquiry is read once.
    uniqueIndex('mailboxes_address_idx')
      .on(t.organisationId, t.provider, t.address)
      .where(sql`disconnected_at is null and address is not null`),
    index('mailboxes_status_idx').on(t.status),
    tenantPolicy(),
  ],
).enableRLS();
