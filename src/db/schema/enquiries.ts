import { sql } from 'drizzle-orm';
import {
  boolean,
  date,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  timestamp,
  uniqueIndex,
  uuid,
} from 'drizzle-orm/pg-core';
import type { AnyPgColumn } from 'drizzle-orm/pg-core';
import type { RenterAnswers } from '@/domain/criteria/answers';
import { passedOverReasons } from '@/domain/applying/applying';
import type { Letter } from '@/domain/messages/letter';
import { users } from './auth';
import { createdAt, tenantPolicy, updatedAt } from './columns';
import { lettingFacts, lettings, viewingSlots } from './lettings';
import { mailboxes } from './mailboxes';
import { organisations } from './organisations';

const organisationId = () =>
  uuid()
    .notNull()
    .references(() => organisations.id, { onDelete: 'cascade' });

/**
 * R5: every email received at a Gaff address, stored before anything else happens, so an
 * enquiry is never lost (PRD non-functional requirements). Personal data: deleted on schedule.
 */
export const inboundEmails = pgTable(
  'inbound_emails',
  {
    id: uuid().primaryKey().defaultRandom(),
    organisationId: organisationId(),
    provider: text().notNull(),
    providerMessageId: text().notNull(),
    recipient: text().notNull(),
    fromAddress: text().notNull(),
    replyTo: text(),
    subject: text().notNull(),
    text: text().notNull(),
    receivedAt: timestamp({ withTimezone: true }).notNull(),
    /**
     * The address it says it's from is vouched for by that address's own domain, as the service
     * that received it found (`senderProven` in src/ports/inbound-email.ts). Anyone can write
     * "Daft.ie" in an email: one that isn't proven waits for a person.
     */
    senderProven: boolean().notNull().default(false),
    status: text({ enum: ['received', 'processed', 'needs_attention', 'ignored'] })
      .notNull()
      .default('received'),
    /** Why it needs attention, as a code, e.g. "not_an_enquiry" or "no_matching_letting". */
    problem: text(),
    lettingId: uuid().references(() => lettings.id),
    applicationId: uuid().references((): AnyPgColumn => applications.id),
    /** The connected inbox it was read from, and the inbox's own ID for it. */
    mailboxId: uuid().references(() => mailboxes.id, { onDelete: 'set null' }),
    mailboxRef: text(),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('inbound_emails_provider_message_idx').on(
      t.organisationId,
      t.provider,
      t.providerMessageId,
    ),
    index('inbound_emails_status_idx').on(t.organisationId, t.status),
    index('inbound_emails_mailbox_idx').on(t.mailboxId, t.receivedAt),
    tenantPolicy(),
  ],
).enableRLS();

/** What a private link opens (ADR-0013): a renter's page, a landlord's, a referee's form. */
export const linkPurposes = [
  'renter',
  'landlord',
  'referee',
  'landlord_approval',
  /**
   * A landlord's own page to choose who is offered the home: their press is their decision. Its
   * subject is their row in `home_landlords`, so each of two owners has a link of their own.
   */
  'landlord_choice',
  /** Someone moving in with whoever enquired: their row in `household_members`. */
  'household_member',
] as const;
export type LinkPurpose = (typeof linkPurposes)[number];

export const applicationStatus = pgEnum('application_status', [
  'enquired',
  'invited',
  'waitlisted',
  'not_invited',
  'booked',
  'attended',
  'no_show',
  'withdrawn',
  /** Stage 5 (R16): applied after viewing. */
  'applied',
  /** R17: chosen by a person as the preferred applicant, or the backup. */
  'preferred',
  'backup',
  /** R20: offered the home; accepted or declined it (an offer that runs out counts as declined). */
  'offered',
  'accepted',
  'declined',
  /** R21: told the home went to someone else. */
  'not_chosen',
]);

export type { RenterAnswers };

/**
 * A renter's application to one letting, from their first enquiry (PRD data model). The
 * operator controls this data; Gaff never links renters across operators (open question Q5).
 */
export const applications = pgTable(
  'applications',
  {
    id: uuid().primaryKey().defaultRandom(),
    organisationId: organisationId(),
    lettingId: uuid()
      .notNull()
      .references(() => lettings.id),
    /** Short random reference for the reply address: <slug>+<ref>@INBOUND_DOMAIN. */
    ref: text().notNull().unique(),
    fullName: text().notNull(),
    email: text().notNull(),
    emailNormalised: text().notNull(),
    phone: text(),
    phoneE164: text(),
    sources: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    firstEnquiredAt: timestamp({ withTimezone: true }).notNull(),
    lastEnquiredAt: timestamp({ withTimezone: true }).notNull(),
    status: applicationStatus().notNull().default('enquired'),
    /** R13 (Q12): the renter gave a mobile number for text reminders when they booked. */
    smsReminders: boolean().notNull().default(false),
    /**
     * P16 (Q51): before booking a viewing, the renter confirms their mobile with a 6-digit text
     * code, keyed to this application, so a renter from Daft or MyHome needs no account. The
     * number waits in `mobile_pending` until the code matches; the code is kept only as a hash,
     * for 10 minutes and 5 tries, with at most 5 texts a day. Once confirmed, the number is the
     * application's `phone_e164`, and the 2-hour reminder goes to it.
     */
    mobileConfirmedAt: timestamp({ withTimezone: true }),
    mobilePending: text(),
    mobileCodeHash: text(),
    mobileCodeExpiresAt: timestamp({ withTimezone: true }),
    mobileCodeAttempts: integer().notNull().default(0),
    mobileCodesToday: integer().notNull().default(0),
    mobileCodeSentAt: timestamp({ withTimezone: true }),
    /** R16, stage 5 only: how they mainly earn, and household take-home income (cents). */
    earning: text({ enum: ['employed', 'self_employed', 'other'] }),
    monthlyIncomeCents: integer(),
    appliedAt: timestamp({ withTimezone: true }),
    /** R11, R14: place on the waiting list, in ranked order (1 is next). */
    waitlistPosition: integer(),
    answers: jsonb().$type<RenterAnswers>(),
    answersAt: timestamp({ withTimezone: true }),
    /**
     * The new letting side: when they first used their own page, or wrote back. From then on
     * what Gaff holds is what they gave it themselves, whoever passed their details on first.
     */
    confirmedAt: timestamp({ withTimezone: true }),
    /** When they asked to view: their place in the order for viewings. */
    askedToViewAt: timestamp({ withTimezone: true }),
    /**
     * The new letting side: invited to pick a time, they keep a place until `viewing_held_until`
     * while they think about it, and are reminded once at `viewing_remind_at` (then cleared).
     * Booked, `viewing_remind_at` is when they're asked if they came, if nobody has said.
     */
    viewingHeldUntil: timestamp({ withTimezone: true }),
    viewingRemindAt: timestamp({ withTimezone: true }),
    /** They said none of the times set by then suit. Times set later are offered to them. */
    cantMakeViewingsAt: timestamp({ withTimezone: true }),
    /** The new letting side: a few words with their application, if they like. */
    words: text(),
    /** When the home was offered to them. */
    offeredAt: timestamp({ withTimezone: true }),
    /** Told no, and why; and when they asked to stay on the list in case that changes. */
    passedOver: text({ enum: passedOverReasons }),
    staysOnListAt: timestamp({ withTimezone: true }),
    deleteAfter: date({ mode: 'string' }),
    personalDataDeletedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    uniqueIndex('applications_letting_email_idx').on(t.lettingId, t.emailNormalised),
    index('applications_letting_idx').on(t.organisationId, t.lettingId, t.firstEnquiredAt),
    tenantPolicy(),
  ],
).enableRLS();

/**
 * The other adults in a household. The person who enquired is the application itself; each adult
 * moving in with them is a row here, so each has their own checks and their own signature.
 * Renting one home is the household's together. Cleared with the application (rule 9).
 */
export const householdMembers = pgTable(
  'household_members',
  {
    id: uuid().primaryKey().defaultRandom(),
    organisationId: organisationId(),
    applicationId: uuid()
      .notNull()
      .references(() => applications.id),
    /** Given by whoever enquired, or by the person themselves. Empty once deleted. */
    fullName: text().notNull(),
    email: text().notNull(),
    emailNormalised: text().notNull(),
    phone: text(),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
    /** They had asked about the home themselves, and said yes: they're moving in together. */
    joinedAt: timestamp({ withTimezone: true }),
    /** They're no longer moving in. Kept as a date, so the record still makes sense. */
    removedAt: timestamp({ withTimezone: true }),
    personalDataDeletedAt: timestamp({ withTimezone: true }),
  },
  (t) => [
    // One person once in a household. Someone who also enquired themselves is still welcome in it.
    uniqueIndex('household_members_application_email_idx')
      .on(t.applicationId, t.emailNormalised)
      .where(sql`${t.removedAt} is null`),
    tenantPolicy(),
  ],
).enableRLS();

/**
 * UX-AV-6: an enquiry made on Gaff from a typed email, waiting for its renter to open the link in
 * their first email, which proves the address is theirs. Until then nothing reaches the letting:
 * no application, no message and no event about the letting. Opening the link turns it into an
 * application (or adds Gaff to the one this person already has, UX-AV-9), whose place in the
 * order is `sentAt`, and deletes this row. Unconfirmed, it's deleted 24 hours after `sentAt`
 * by a job (rule 9).
 *
 * The first reply is written when Send is pressed, so it is the same fixed message a Daft
 * enquiry gets (UX-AV-7), and kept here until it becomes the application's first message.
 */
export const waitingEnquiries = pgTable(
  'waiting_enquiries',
  {
    id: uuid().primaryKey().defaultRandom(),
    organisationId: organisationId(),
    lettingId: uuid()
      .notNull()
      .references(() => lettings.id, { onDelete: 'cascade' }),
    /** The application's reference once confirmed, so a reply to the first email threads. */
    ref: text().notNull().unique(),
    fullName: text().notNull(),
    email: text().notNull(),
    emailNormalised: text().notNull(),
    answers: jsonb().$type<RenterAnswers>().notNull(),
    /** The one question about the home, as typed: untrusted text, like any enquiry's. */
    question: text(),
    /** When Send was pressed: the enquiry's place in the order. */
    sentAt: timestamp({ withTimezone: true }).notNull(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    /** The private link's hash (ADR-0013). The link becomes the renter's own once confirmed. */
    tokenHash: text().notNull().unique(),
    replySubject: text().notNull(),
    replyBody: text().notNull(),
    /** The new letting side's: the same words as `replyBody`, in parts, to lay out. */
    replyLetter: jsonb().$type<Letter>(),
    replySentAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('waiting_enquiries_letting_email_idx').on(t.lettingId, t.emailNormalised),
    index('waiting_enquiries_expires_idx').on(t.expiresAt),
    tenantPolicy(),
  ],
).enableRLS();

/**
 * Every inbound and outbound message, with its channel, who wrote it (renter, fixed
 * template, AI or a person) and where it is in the outbox (PRD data model, ADR-0010).
 */
export const messages = pgTable(
  'messages',
  {
    id: uuid().primaryKey().defaultRandom(),
    organisationId: organisationId(),
    lettingId: uuid()
      .notNull()
      .references(() => lettings.id),
    applicationId: uuid().references(() => applications.id),
    direction: text({ enum: ['inbound', 'outbound'] }).notNull(),
    /** `page` is something typed on a renter's own page: nothing was sent. */
    channel: text({ enum: ['email', 'sms', 'page'] }).notNull(),
    kind: text().notNull(),
    templateKey: text(),
    author: text({ enum: ['renter', 'template', 'ai', 'person'] }).notNull(),
    authorUserId: text().references(() => users.id),
    /** The email address or phone number it was sent to or came from. */
    toAddress: text(),
    subject: text(),
    body: text().notNull(),
    /** The new letting side's emails: the same words as `body`, in parts, to lay out. */
    letter: jsonb().$type<Letter>(),
    status: text({
      enum: [
        'received',
        'awaiting_approval',
        'scheduled',
        'sending',
        'sent',
        'failed',
        'cancelled',
        'discarded',
      ],
    }).notNull(),
    sendAt: timestamp({ withTimezone: true }),
    sentAt: timestamp({ withTimezone: true }),
    providerMessageId: text(),
    inReplyToId: uuid(),
    /** R13: the booking a confirmation or reminder belongs to (cancelled with it). */
    bookingId: uuid(),
    /** R18: the check a reference request or reminder belongs to (cancelled when answered). */
    checkId: uuid(),
    inboundEmailId: uuid().references(() => inboundEmails.id),
    approvedBy: text().references(() => users.id),
    approvedAt: timestamp({ withTimezone: true }),
    failure: text(),
    flaggedWrongFactAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
    updatedAt: updatedAt(),
  },
  (t) => [
    index('messages_letting_idx').on(t.organisationId, t.lettingId, t.createdAt),
    index('messages_outbox_idx').on(t.status, t.sendAt),
    tenantPolicy(),
  ],
).enableRLS();

/**
 * Private links for renters and landlords, who never have accounts (ADR-0013). Only a hash of
 * the 256-bit token is stored. Each link is scoped to one application or one letting.
 */
export const accessLinks = pgTable(
  'access_links',
  {
    id: uuid().primaryKey().defaultRandom(),
    organisationId: organisationId(),
    purpose: text({ enum: linkPurposes }).notNull(),
    subjectId: uuid().notNull(),
    tokenHash: text().notNull().unique(),
    expiresAt: timestamp({ withTimezone: true }).notNull(),
    revokedAt: timestamp({ withTimezone: true }),
    lastUsedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index('access_links_subject_idx').on(t.organisationId, t.subjectId), tenantPolicy()],
).enableRLS();

/**
 * R8: a renter's question the AI couldn't answer from the facts, or a request for a person.
 * The operator answers once; with "remember", the answer becomes a fact Gaff reuses.
 */
export const operatorQuestions = pgTable(
  'operator_questions',
  {
    id: uuid().primaryKey().defaultRandom(),
    organisationId: organisationId(),
    lettingId: uuid()
      .notNull()
      .references(() => lettings.id),
    applicationId: uuid()
      .notNull()
      .references(() => applications.id),
    sourceMessageId: uuid()
      .notNull()
      .references(() => messages.id),
    question: text().notNull(),
    reason: text().notNull(),
    status: text({ enum: ['open', 'answered', 'closed'] })
      .notNull()
      .default('open'),
    answerFactId: uuid().references(() => lettingFacts.id),
    /**
     * The new letting side, where this is everything a renter has asked: the plain topic it is
     * about, if it has one (`src/domain/questions`), and what they were told. Answered with
     * nobody in `answeredBy`, Gaff knew it already.
     */
    topic: text(),
    answer: text(),
    /** Whether the answer may be told to anyone else who asks. */
    shared: boolean().notNull().default(false),
    answeredBy: text().references(() => users.id),
    answeredAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [index('operator_questions_status_idx').on(t.organisationId, t.status), tenantPolicy()],
).enableRLS();

/** R8: what the AI was given and gave back, for every draft (PRD: every message logged). */
export const aiDrafts = pgTable(
  'ai_drafts',
  {
    id: uuid().primaryKey().defaultRandom(),
    organisationId: organisationId(),
    sourceMessageId: uuid()
      .notNull()
      .unique()
      .references(() => messages.id),
    draftMessageId: uuid().references(() => messages.id),
    model: text().notNull(),
    promptVersion: text().notNull(),
    factIds: text()
      .array()
      .notNull()
      .default(sql`'{}'::text[]`),
    answered: integer().notNull(),
    toOperator: integer().notNull(),
    refused: boolean().notNull().default(false),
    createdAt: createdAt(),
  },
  () => [tenantPolicy()],
).enableRLS();

/** R12: a renter's booking of a viewing slot. At most one active booking per renter. */
export const bookings = pgTable(
  'bookings',
  {
    id: uuid().primaryKey().defaultRandom(),
    organisationId: organisationId(),
    lettingId: uuid()
      .notNull()
      .references(() => lettings.id),
    slotId: uuid()
      .notNull()
      .references(() => viewingSlots.id),
    applicationId: uuid()
      .notNull()
      .references(() => applications.id),
    status: text({ enum: ['booked', 'cancelled', 'attended', 'no_show'] })
      .notNull()
      .default('booked'),
    bookedAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    cancelledAt: timestamp({ withTimezone: true }),
    attendanceMarkedBy: text().references(() => users.id),
    attendanceMarkedAt: timestamp({ withTimezone: true }),
    createdAt: createdAt(),
  },
  (t) => [
    uniqueIndex('bookings_one_active_idx')
      .on(t.applicationId)
      .where(sql`status = 'booked'`),
    index('bookings_slot_idx').on(t.slotId, t.status),
    tenantPolicy(),
  ],
).enableRLS();

/** R14: a freed place offered to someone on the approved waiting list. */
export const waitlistOffers = pgTable(
  'waitlist_offers',
  {
    id: uuid().primaryKey().defaultRandom(),
    organisationId: organisationId(),
    lettingId: uuid()
      .notNull()
      .references(() => lettings.id),
    slotId: uuid()
      .notNull()
      .references(() => viewingSlots.id),
    applicationId: uuid()
      .notNull()
      .references(() => applications.id),
    mode: text({ enum: ['one_at_a_time', 'everyone'] }).notNull(),
    status: text({ enum: ['open', 'taken', 'expired', 'closed'] })
      .notNull()
      .default('open'),
    offeredAt: timestamp({ withTimezone: true }).notNull().defaultNow(),
    expiresAt: timestamp({ withTimezone: true }),
  },
  (t) => [index('waitlist_offers_slot_idx').on(t.slotId, t.status), tenantPolicy()],
).enableRLS();
