import { sql } from 'drizzle-orm';
import {
  boolean,
  check,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  real,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type { LeaseDocument } from '@/copy/templates/lease';
import { type LeaseTerms, parties } from '@/domain/leases/lease';
import { lastEndings } from '@/domain/leases/rent';
import { users } from './auth';
import { createdAt, tenantPolicy, updatedAt } from './columns';
import { applications, householdMembers } from './enquiries';
import { landlords, lettings } from './lettings';
import { organisations } from './organisations';

const organisationId = () =>
  uuid()
    .notNull()
    .references(() => organisations.id, { onDelete: 'cascade' });

/**
 * A lease on the new letting side, from "Send the lease" to the keys. A home has one at a time:
 * putting a mistake right ends the one that's out and sends another, which everyone signs.
 */
export const leases = pgTable(
  'leases',
  {
    id: uuid().primaryKey().defaultRandom(),
    organisationId: organisationId(),
    lettingId: uuid()
      .notNull()
      .references(() => lettings.id, { onDelete: 'cascade' }),
    applicationId: uuid()
      .notNull()
      .references(() => applications.id),
    /** `replaced`: a corrected one went out. `ended`: it came to nothing before the keys. */
    status: text({ enum: ['out', 'signed', 'replaced', 'ended'] })
      .notNull()
      .default('out'),
    terms: jsonb().$type<LeaseTerms>().notNull(),
    /** What the last tenants paid, and since when. Null: nobody had rented it for two years. */
    lastRentCents: integer(),
    lastRentSetOn: date({ mode: 'string' }),
    lastEnding: text({ enum: lastEndings }),
    /** The exact words sent to sign, and their fingerprint. Null on the agency's own lease. */
    document: jsonb().$type<LeaseDocument>(),
    documentHash: text(),
    provider: text().notNull(),
    providerRef: text(),
    /** Signed by hand, and the signed copy added by whoever lets the home. */
    onPaper: boolean().notNull().default(false),
    sentBy: text()
      .notNull()
      .references(() => users.id),
    signedAt: timestamp({ withTimezone: true }),
    endedAt: timestamp({ withTimezone: true }),
    /** What the renter puts on the transfer. It names nobody. */
    paymentReference: text().notNull(),
    /** An earlier lease was signed by everyone, so they saw where to pay: when that was. */
    accountShownAt: timestamp({ withTimezone: true }),
    /** They've rung to check an account that changed since they were asked to pay into it. */
    accountCheckedAt: timestamp({ withTimezone: true }),
    saidPaidAt: timestamp({ withTimezone: true }),
    /** What has arrived so far, where it comes in parts. */
    arrivedCents: integer().notNull().default(0),
    /** "Not yet": the day to ask again. */
    askAgainOn: date({ mode: 'string' }),
    receivedAt: timestamp({ withTimezone: true }),
    receivedBy: text().references(() => users.id),
    /** It came to nothing, and what they had paid has gone back in full. */
    refundedAt: timestamp({ withTimezone: true }),
    /** The start pack: what comes with the home, a line each, and how it runs. */
    contents: text(),
    runs: text(),
    /** The last tenancy's number with the RTB, where there was one. The notice and the form ask. */
    lastRegistration: text(),
    noticeAt: timestamp({ withTimezone: true }),
    registeredAt: timestamp({ withTimezone: true }),
    advertDownAt: timestamp({ withTimezone: true }),
    /** The money is in and the day has come. Never before the money (database check). */
    keysAt: timestamp({ withTimezone: true }),
    /** An agent keeps it for six years. Null for an owner, who keeps it as long as they like. */
    deleteAfter: date({ mode: 'string' }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('leases_one_at_a_time')
      .on(t.lettingId)
      .where(sql`${t.status} in ('out', 'signed')`),
    index('leases_application_idx').on(t.applicationId),
    // The order things happen in, held by the database: signed, then paid, then the keys.
    check('leases_paid_once_signed', sql`${t.receivedAt} is null or ${t.signedAt} is not null`),
    check('leases_keys_once_paid', sql`${t.keysAt} is null or ${t.receivedAt} is not null`),
    tenantPolicy(),
  ],
).enableRLS();

/** Everyone who signs a lease: each adult moving in, then whoever signs for the home. */
export const leaseSigners = pgTable(
  'lease_signers',
  {
    id: uuid().primaryKey().defaultRandom(),
    organisationId: organisationId(),
    leaseId: uuid()
      .notNull()
      .references(() => leases.id, { onDelete: 'cascade' }),
    /** `agent`: somebody at the agency, with the landlord's written authority. */
    party: text({ enum: parties }).notNull(),
    /** A renter who was added by another. Null for whoever asked about the home. */
    memberId: uuid().references(() => householdMembers.id),
    landlordId: uuid().references(() => landlords.id),
    /** An owner letting their own home, or an agent signing for a landlord. */
    userId: text().references(() => users.id),
    /** As it's written on the lease. Kept with it, after the rest of their details have gone. */
    name: text().notNull(),
    email: text().notNull(),
    position: integer().notNull(),
    /** The signing service's own references, and where its form opens. */
    providerRef: text(),
    form: text(),
    signedAt: timestamp({ withTimezone: true }),
    /** The decision to let it, for whoever signs for the home (rule 1). */
    decisionId: uuid(),
  },
  (t) => [uniqueIndex('lease_signers_position').on(t.leaseId, t.position), tenantPolicy()],
).enableRLS();

export const leaseFileKinds = ['signed', 'calculator', 'comparables', 'form'] as const;
/** What a rent notice rests on, each saved from the RTB's own site by a person. */
export type PrintOut = Exclude<(typeof leaseFileKinds)[number], 'signed'>;
export type LeaseFileKind = (typeof leaseFileKinds)[number];

/** Kept with a lease: the sealed or scanned copy, and the two print-outs its rent notice rests on. */
export const leaseFiles = pgTable(
  'lease_files',
  {
    id: uuid().primaryKey().defaultRandom(),
    organisationId: organisationId(),
    leaseId: uuid()
      .notNull()
      .references(() => leases.id, { onDelete: 'cascade' }),
    kind: text({ enum: leaseFileKinds }).notNull(),
    storageKey: text().notNull(),
    contentType: text().notNull(),
    createdAt: createdAt(),
  },
  (t) => [uniqueIndex('lease_files_once').on(t.leaseId, t.kind), tenantPolicy()],
).enableRLS();

/** An agency's own lease: uploaded once, its blanks placed once, and used for every home since. */
export const ownLeases = pgTable(
  'own_leases',
  {
    organisationId: uuid()
      .primaryKey()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    storageKey: text().notNull(),
    contentType: text().notNull(),
    provider: text().notNull(),
    providerRef: text(),
    /** The blanks are placed, so it's the one that's sent. */
    readyAt: timestamp({ withTimezone: true }),
    createdBy: text()
      .notNull()
      .references(() => users.id),
    createdAt: createdAt(),
  },
  () => [tenantPolicy()],
).enableRLS();

/**
 * The Consumer Price Index for each month published since Gaff was built
 * (src/domain/leases/price-index.ts). Public, and about nobody.
 */
export const priceIndexMonths = pgTable('price_index_months', {
  month: text().primaryKey(),
  value: real().notNull(),
  readAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
});
