import {
  customType,
  date,
  index,
  integer,
  jsonb,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import { users } from './auth';
import { createdAt, tenantPolicy, updatedAt } from './columns';
import { applications, householdMembers } from './enquiries';
import { lettings } from './lettings';
import { offers } from './offers';
import { organisations } from './organisations';

const bytea = customType<{ data: Buffer; driverData: Buffer }>({
  dataType() {
    return 'bytea';
  },
});

/**
 * Stages 8 and 9 (R22 to R26): one tenancy per let home. The agreement and both signatures,
 * the payment request (to the operator's own account; Gaff never holds money), the optional
 * PPSN for RTB registration (sealed, deleted once registered), move-in, and closing.
 */
export const tenancies = pgTable(
  'tenancies',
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
    offerId: uuid()
      .notNull()
      .references(() => offers.id),
    startDate: date({ mode: 'string' }).notNull(),
    rentCents: integer().notNull(),
    depositCents: integer().notNull(),
    agreementStatus: text({
      enum: ['draft', 'with_tenant', 'tenant_signed', 'signed', 'signed_on_paper'],
    })
      .notNull()
      .default('draft'),
    agreementTemplate: text(),
    agreementHash: text(),
    agreementSentAt: timestamp({ withTimezone: true }),
    tenantSignedAt: timestamp({ withTimezone: true }),
    tenantSignedName: text(),
    operatorSignedAt: timestamp({ withTimezone: true }),
    operatorSignedBy: text().references(() => users.id),
    signedDecisionId: uuid(),
    paymentRequestedAt: timestamp({ withTimezone: true }),
    paymentDueDate: date({ mode: 'string' }),
    paymentReference: text(),
    paymentReceivedAt: timestamp({ withTimezone: true }),
    paymentConfirmedBy: text().references(() => users.id),
    ppsnSealed: text(),
    ppsnGivenAt: timestamp({ withTimezone: true }),
    /** UX-RN-24: the tenant chose "Skip", so the question isn't put to them again. */
    ppsnSkippedAt: timestamp({ withTimezone: true }),
    rtbRegisteredAt: timestamp({ withTimezone: true }),
    rtbRegisteredBy: text().references(() => users.id),
    rtbReference: text(),
    moveInChecklist: jsonb().$type<Record<string, string>>(),
    moveInCompletedAt: timestamp({ withTimezone: true }),
    inventorySharedAt: timestamp({ withTimezone: true }),
    inventoryConfirmedAt: timestamp({ withTimezone: true }),
    closedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [uniqueIndex('tenancies_letting_idx').on(t.lettingId), tenantPolicy()],
).enableRLS();

/**
 * Each other adult's signature on the agreement. Whoever enquired signs on the tenancy itself,
 * as they always have; `tenancies.tenant_signed_name` is theirs.
 */
export const tenancySignatures = pgTable(
  'tenancy_signatures',
  {
    id: uuid().primaryKey().defaultRandom(),
    organisationId: uuid()
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    tenancyId: uuid()
      .notNull()
      .references(() => tenancies.id, { onDelete: 'cascade' }),
    memberId: uuid()
      .notNull()
      .references(() => householdMembers.id),
    /** Null once their details are deleted: the date stays. */
    signedName: text(),
    signedAt: timestamp({ withTimezone: true }).notNull(),
  },
  (t) => [
    uniqueIndex('tenancy_signatures_one_each_idx').on(t.tenancyId, t.memberId),
    tenantPolicy(),
  ],
).enableRLS();

/** R25: the move-in inventory, room by room, with a photo where it helps. */
export const inventoryItems = pgTable(
  'inventory_items',
  {
    id: uuid().primaryKey().defaultRandom(),
    organisationId: uuid()
      .notNull()
      .references(() => organisations.id, { onDelete: 'cascade' }),
    tenancyId: uuid()
      .notNull()
      .references(() => tenancies.id, { onDelete: 'cascade' }),
    room: text().notNull(),
    item: text().notNull(),
    // UX-TN-4: good, fair or poor from now on; the older words stay for items recorded before.
    condition: text({ enum: ['good', 'fair', 'poor', 'new', 'worn', 'damaged'] }).notNull(),
    note: text(),
    /**
     * UX-RN-25: "Something's not right": the tenant's short note to the lister about this item.
     * Their own words, so it goes with the tenant's other personal details (R26).
     */
    tenantNote: text(),
    tenantNotedAt: timestamp({ withTimezone: true }),
    photo: bytea(),
    photoType: text(),
    createdAt: createdAt(),
  },
  (t) => [index('inventory_items_tenancy_idx').on(t.organisationId, t.tenancyId), tenantPolicy()],
).enableRLS();
