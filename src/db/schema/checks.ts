import { sql } from 'drizzle-orm';
import { index, integer, pgTable, text, timestamp, uniqueIndex, uuid } from 'drizzle-orm/pg-core';
import { checkKinds, checkStatuses } from '@/domain/checks/checks';
import { refereeIs } from '@/domain/home-checks/references';
import { createdAt, tenantPolicy, updatedAt } from './columns';
import { applications, householdMembers } from './enquiries';
import { lettings } from './lettings';
import { organisations } from './organisations';

/**
 * R18, stage 6: identity, income and reference checks, for the preferred applicant and the
 * backup only. No document images, ever: only the result, encrypted in the application
 * (ADR-0005), and the referee's name and email for references. Cleared by the retention job.
 */
export const checks = pgTable(
  'checks',
  {
    id: uuid().primaryKey().defaultRandom(),
    organisationId: uuid()
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    lettingId: uuid()
      .notNull()
      .references(() => lettings.id),
    applicationId: uuid()
      .notNull()
      .references(() => applications.id),
    /** Whose check it is: another adult in the household, or null for whoever enquired. */
    memberId: uuid().references(() => householdMembers.id),
    kind: text({ enum: checkKinds }).notNull(),
    status: text({ enum: checkStatuses }).notNull().default('to_do'),
    provider: text(),
    providerRef: text(),
    refereeName: text(),
    refereeEmail: text(),
    /** The new letting side: how the referee knows them. Its kind is always `landlord_reference`. */
    refereeIs: text({ enum: refereeIs }),
    /** They would rather show their ID to whoever lets the home than scan it. */
    inPersonAt: timestamp({ withTimezone: true }),
    /** The result, sealed with AES-256-GCM (src/lib/crypto.ts). */
    resultSealed: text(),
    /** Why it didn't pass, as a code, e.g. "face_mismatch" or "no_regular_income". */
    reason: text(),
    remindersSent: integer().notNull().default(0),
    /**
     * The ID check's provider bookkeeping (P18, P25, P26; ADR-0020): tries started with the
     * provider (one session reused across them), the version of the words shown before the
     * latest, and by when the provider must have deleted the document and selfie it holds.
     */
    attempts: integer().notNull().default(0),
    consentVersion: text(),
    redactAfter: timestamp({ withTimezone: true }),
    providerRedactedAt: timestamp({ withTimezone: true }),
    requestedAt: timestamp({ withTimezone: true }),
    completedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('checks_application_kind_idx')
      .on(t.applicationId, t.kind)
      .where(sql`${t.memberId} is null`),
    uniqueIndex('checks_member_kind_idx')
      .on(t.memberId, t.kind)
      .where(sql`${t.memberId} is not null`),
    index('checks_letting_idx').on(t.organisationId, t.lettingId),
    tenantPolicy(),
  ],
).enableRLS();
