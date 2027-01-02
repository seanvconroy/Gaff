import { and, eq, inArray, isNotNull, isNull, lt, lte, ne, or, sql } from 'drizzle-orm';
import { type Tx, withSystem } from '@/db/client';
import {
  accessLinks,
  activityMinutes,
  applications,
  checks,
  householdMembers,
  tenancySignatures,
  decisions,
  events,
  inboundEmails,
  messages,
  inventoryItems,
  leaseFiles,
  leases,
  leaseSigners,
  lettingFacts,
  operatorQuestions,
  renterEnquiries,
  tenancies,
} from '@/db/schema';
import { BACKSTOP_DAYS, isDue } from '@/domain/retention/retention';
import { recordCutoff } from '@/domain/tenancy/steps';
import { env } from '@/lib/env';
import { irishToday } from '@/lib/format';
import { purgeExpiredInvites } from '@/server/accounts/invites';
import { purgeProfileEvents } from '@/server/accounts/profile-events';
import { purgeOldCodes } from '@/server/auth/codes';
import { purgeOldConfirmations } from '@/server/auth/confirm';
import { purgeOldLimits } from '@/server/auth/limits';
import { purgeEndedSignIns } from '@/server/auth/housekeeping';
import { clearSharedReadings } from '@/server/documents/retention';
import { dropFiles } from '@/server/documents/files';
import { purgeFunnelEvents } from '@/server/funnels/steps';
import { recordEvent } from '@/server/record/events';

const DELETED = 'Deleted';

/** The leases, who signed them and what's kept with them. Returns the files to delete. */
async function deleteLeasesIn(tx: Tx, ids: string[]): Promise<string[]> {
  const files = await tx
    .select({ storageKey: leaseFiles.storageKey })
    .from(leaseFiles)
    .where(inArray(leaseFiles.leaseId, ids));
  await tx.delete(leases).where(inArray(leases.id, ids));
  return files.map((each) => each.storageKey);
}

/**
 * R26, basic (ADR-0005): the daily retention job. Deletes renters' names, contact details,
 * answers and message text once due, revokes their links, and logs each deletion with IDs
 * only, so "100% deleted on schedule" can be read from the record. Across organisations, so it
 * runs as the system (ADR-0004).
 */
export async function sweepPersonalData(
  now: Date = new Date(),
  /** Limits the sweep to one organisation (for support, and for tests running side by side). */
  onlyOrganisationId?: string,
): Promise<{
  applications: number;
  inboundEmails: number;
  references: number;
  recordEvents: number;
  recordDecisions: number;
}> {
  const today = irishToday(now);
  const backstop = new Date(now.getTime() - BACKSTOP_DAYS * 86_400_000);
  const unplacedBefore = new Date(now.getTime() - env().RETENTION_PERSONAL_DAYS * 86_400_000);
  // BA-16 (P49): document files to delete once the sweep's transaction has committed.
  const documentFiles: Array<string | null> = [];
  const swept = await withSystem(async (tx) => {
    const candidates = await tx
      .select({
        id: applications.id,
        organisationId: applications.organisationId,
        lettingId: applications.lettingId,
        deleteAfter: applications.deleteAfter,
        lastEnquiredAt: applications.lastEnquiredAt,
      })
      .from(applications)
      .where(
        and(
          onlyOrganisationId ? eq(applications.organisationId, onlyOrganisationId) : undefined,
          isNull(applications.personalDataDeletedAt),
          or(
            lte(applications.deleteAfter, today),
            and(isNull(applications.deleteAfter), lt(applications.lastEnquiredAt, backstop)),
          ),
        ),
      );
    const due = candidates.filter((a) => isDue(a, today, now));
    for (const application of due) {
      await tx
        .update(applications)
        .set({
          fullName: DELETED,
          email: `deleted-${application.id}`,
          emailNormalised: `deleted-${application.id}`,
          phone: null,
          phoneE164: null,
          smsReminders: false,
          // P16: a number waiting for its code, and the code's hash, go too.
          mobilePending: null,
          mobileCodeHash: null,
          mobileCodeExpiresAt: null,
          answers: null,
          words: null,
          earning: null,
          monthlyIncomeCents: null,
          personalDataDeletedAt: now,
        })
        .where(eq(applications.id, application.id));
      await tx
        .update(messages)
        .set({ subject: null, body: '', toAddress: null, letter: null })
        .where(eq(messages.applicationId, application.id));
      await tx
        .update(messages)
        .set({ status: 'cancelled' })
        .where(
          and(
            eq(messages.applicationId, application.id),
            inArray(messages.status, ['scheduled', 'awaiting_approval']),
          ),
        );
      await tx
        .update(inboundEmails)
        .set({ fromAddress: '', replyTo: null, subject: '', text: '' })
        .where(eq(inboundEmails.applicationId, application.id));
      // An answer kept for everyone carries the words of whoever asked: those go, and with them
      // the answer, which means nothing alone. One kept under a topic ("Is there a lift?") is in
      // Gaff's words, so it stays for the next person who asks.
      await tx
        .update(lettingFacts)
        .set({ question: null, retiredAt: sql`coalesce(${lettingFacts.retiredAt}, ${now})` })
        .where(
          and(
            isNull(lettingFacts.topic),
            inArray(
              lettingFacts.id,
              tx
                .select({ id: sql<string>`${operatorQuestions.answerFactId}` })
                .from(operatorQuestions)
                .where(
                  and(
                    eq(operatorQuestions.applicationId, application.id),
                    isNotNull(operatorQuestions.answerFactId),
                  ),
                ),
            ),
          ),
        );
      await tx
        .update(operatorQuestions)
        .set({ question: '', answer: null, shared: false })
        .where(eq(operatorQuestions.applicationId, application.id));
      await tx
        .update(accessLinks)
        .set({ revokedAt: now })
        .where(and(eq(accessLinks.subjectId, application.id), isNull(accessLinks.revokedAt)));
      // UX-RH-5: it leaves the renter's own Enquiries too: there is nothing left to open. Their
      // profile is theirs, and stays (Q25).
      await tx.delete(renterEnquiries).where(eq(renterEnquiries.applicationId, application.id));
      // Stage 8: the typed signature and any PPS number go with the rest.
      const theirTenancies = await tx
        .update(tenancies)
        .set({ tenantSignedName: null, ppsnSealed: null })
        .where(eq(tenancies.applicationId, application.id))
        .returning({ id: tenancies.id });
      // UX-RN-25: so do the notes they wrote about the inventory ("Something's not right").
      if (theirTenancies.length > 0) {
        await tx
          .update(inventoryItems)
          .set({ tenantNote: null, tenantNotedAt: null })
          .where(
            inArray(
              inventoryItems.tenancyId,
              theirTenancies.map((t) => t.id),
            ),
          );
      }
      // Everyone moving in with them goes too, with what they signed.
      const theirHousehold = await tx
        .update(householdMembers)
        .set({
          fullName: DELETED,
          email: sql`'deleted-' || ${householdMembers.id}`,
          emailNormalised: sql`'deleted-' || ${householdMembers.id}`,
          phone: null,
          personalDataDeletedAt: now,
        })
        .where(eq(householdMembers.applicationId, application.id))
        .returning({ id: householdMembers.id });
      if (theirHousehold.length > 0) {
        await tx
          .update(accessLinks)
          .set({ revokedAt: now })
          .where(
            and(
              inArray(
                accessLinks.subjectId,
                theirHousehold.map((each) => each.id),
              ),
              isNull(accessLinks.revokedAt),
            ),
          );
        await tx
          .update(tenancySignatures)
          .set({ signedName: null })
          .where(
            inArray(
              tenancySignatures.memberId,
              theirHousehold.map((each) => each.id),
            ),
          );
      }
      // R18: check results and referees' details go too; their links stop working.
      const theirChecks = await tx
        .update(checks)
        .set({ refereeName: null, refereeEmail: null, resultSealed: null })
        .where(eq(checks.applicationId, application.id))
        .returning({ id: checks.id });
      // P26: a session Stripe still holds is redacted tonight (src/server/identity/redact.ts),
      // which lets its reference go; any other provider's reference goes now.
      await tx
        .update(checks)
        .set({ redactAfter: now })
        .where(
          and(
            eq(checks.applicationId, application.id),
            eq(checks.provider, 'stripe'),
            isNotNull(checks.providerRef),
            isNull(checks.providerRedactedAt),
          ),
        );
      await tx
        .update(checks)
        .set({ providerRef: null })
        .where(
          and(
            eq(checks.applicationId, application.id),
            or(
              isNull(checks.provider),
              ne(checks.provider, 'stripe'),
              isNotNull(checks.providerRedactedAt),
            ),
          ),
        );
      if (theirChecks.length > 0) {
        await tx
          .update(accessLinks)
          .set({ revokedAt: now })
          .where(
            and(
              inArray(
                accessLinks.subjectId,
                theirChecks.map((c) => c.id),
              ),
              isNull(accessLinks.revokedAt),
            ),
          );
      }
      // A lease that was replaced or came to nothing goes with them. One that was signed stays
      // with the home as its own record of who signed, and the emails on it go.
      const theirLeases = await tx
        .select({ id: leases.id, status: leases.status })
        .from(leases)
        .where(eq(leases.applicationId, application.id));
      const signed = theirLeases.filter((each) => each.status === 'signed').map((each) => each.id);
      const unused = theirLeases.filter((each) => each.status !== 'signed').map((each) => each.id);
      if (unused.length > 0) documentFiles.push(...(await deleteLeasesIn(tx, unused)));
      if (signed.length > 0) {
        await tx
          .update(leaseSigners)
          .set({ email: '' })
          .where(inArray(leaseSigners.leaseId, signed));
      }
      // P49: the readings of documents shared from it go too, with any file still kept.
      documentFiles.push(...(await clearSharedReadings(tx, application.id, now)));
      await recordEvent(tx, {
        organisationId: application.organisationId,
        lettingId: application.lettingId,
        actor: { type: 'system' },
        type: 'application.personal_data_deleted',
        subject: { type: 'application', id: application.id },
        data: { applicationId: application.id, backstop: application.deleteAfter === null },
      });
    }

    // An agent's signed leases, six years on.
    const oldLeases = await tx
      .select({ id: leases.id })
      .from(leases)
      .where(
        and(
          onlyOrganisationId ? eq(leases.organisationId, onlyOrganisationId) : undefined,
          lte(leases.deleteAfter, today),
        ),
      );
    if (oldLeases.length > 0) {
      const ids = oldLeases.map((each) => each.id);
      documentFiles.push(...(await deleteLeasesIn(tx, ids)));
    }

    // Emails Gaff couldn't place hold someone's details too: cleared after the same time.
    const unplaced = await tx
      .update(inboundEmails)
      .set({ fromAddress: '', replyTo: null, subject: '', text: '' })
      .where(
        and(
          onlyOrganisationId ? eq(inboundEmails.organisationId, onlyOrganisationId) : undefined,
          isNull(inboundEmails.applicationId),
          lt(inboundEmails.receivedAt, unplacedBefore),
          ne(inboundEmails.text, ''),
        ),
      )
      .returning({ id: inboundEmails.id, organisationId: inboundEmails.organisationId });
    for (const email of unplaced) {
      await recordEvent(tx, {
        organisationId: email.organisationId,
        actor: { type: 'system' },
        type: 'inbound_email.content_deleted',
        subject: { type: 'inbound_email', id: email.id },
        data: { inboundEmailId: email.id },
      });
    }
    // UX-LP-5 (BA-14): the reply to an enquiry that came after close holds that person's
    // address and name, and nothing else of theirs is kept: cleared on the same schedule.
    const answered = await tx
      .update(messages)
      .set({ toAddress: '', subject: '', body: '' })
      .where(
        and(
          onlyOrganisationId ? eq(messages.organisationId, onlyOrganisationId) : undefined,
          eq(messages.kind, 'enquiries_closed'),
          isNull(messages.applicationId),
          lt(messages.createdAt, unplacedBefore),
          ne(messages.body, ''),
        ),
      )
      .returning({
        id: messages.id,
        organisationId: messages.organisationId,
        lettingId: messages.lettingId,
      });
    for (const message of answered) {
      await recordEvent(tx, {
        organisationId: message.organisationId,
        lettingId: message.lettingId,
        actor: { type: 'system' },
        type: 'message.content_deleted',
        subject: { type: 'message', id: message.id },
        data: { messageId: message.id },
      });
    }
    // R26: a tenant's references are deleted once the tenancy starts (PRD checks table).
    const started = await tx
      .select({
        id: tenancies.id,
        applicationId: tenancies.applicationId,
        organisationId: tenancies.organisationId,
        lettingId: tenancies.lettingId,
      })
      .from(tenancies)
      .where(
        and(
          onlyOrganisationId ? eq(tenancies.organisationId, onlyOrganisationId) : undefined,
          lte(tenancies.startDate, today),
        ),
      );
    let references = 0;
    for (const tenancy of started) {
      const cleared = await tx
        .update(checks)
        .set({ refereeName: null, refereeEmail: null, resultSealed: null })
        .where(
          and(
            eq(checks.applicationId, tenancy.applicationId),
            inArray(checks.kind, ['landlord_reference', 'employer_reference']),
            or(isNotNull(checks.refereeEmail), isNotNull(checks.resultSealed)),
          ),
        )
        .returning({ id: checks.id });
      if (cleared.length === 0) continue;
      references += cleared.length;
      await tx
        .update(accessLinks)
        .set({ revokedAt: now })
        .where(
          and(
            inArray(
              accessLinks.subjectId,
              cleared.map((c) => c.id),
            ),
            isNull(accessLinks.revokedAt),
          ),
        );
      await recordEvent(tx, {
        organisationId: tenancy.organisationId,
        lettingId: tenancy.lettingId,
        actor: { type: 'system' },
        type: 'tenancy.references_deleted',
        subject: { type: 'tenancy', id: tenancy.id },
        data: { tenancyId: tenancy.id, references: cleared.length },
      });
    }

    // R26 (Q3): the anonymous record (events and decisions), and operators' active minutes,
    // are kept for RETENTION_RECORD_MONTHS, then deleted, through the event log's deliberate
    // purge switch (ADR-0006). Inventory photos go with the record of a closed letting.
    const cutoff = recordCutoff(now, env().RETENTION_RECORD_MONTHS);
    const inOrg = <T extends { organisationId: unknown }>(table: T) =>
      onlyOrganisationId ? eq(table.organisationId as never, onlyOrganisationId) : undefined;
    await tx.execute(sql`select set_config('app.allow_event_purge', 'on', true)`);
    const oldEvents = await tx
      .delete(events)
      .where(and(inOrg(events), lt(events.occurredAt, cutoff)))
      .returning({ id: events.id });
    await tx.execute(sql`select set_config('app.allow_event_purge', 'off', true)`);
    // UX-ME-1: funnel events are part of that anonymous record. They belong to no organisation,
    // so they go when the sweep runs for everyone.
    if (!onlyOrganisationId) await purgeFunnelEvents(tx, cutoff);
    // Rule 8: so is the record of people's own profiles, which belongs to no organisation either.
    if (!onlyOrganisationId) await purgeProfileEvents(tx, cutoff);
    // UX-SI-2, UX-SI-10: one-time codes and confirmations belong to no organisation either.
    // They are deleted a day after they were sent or ran out.
    if (!onlyOrganisationId) {
      await purgeOldCodes(tx, now);
      await purgeOldConfirmations(tx, now);
      // AU14: sessions that have ended, provider sign-ins and passkey challenges that ran out,
      // and the limiter's counters a day after their window began.
      await purgeEndedSignIns(tx, now);
      await purgeOldLimits(tx, now);
      // UX-AG-5: an invite holds an email address. One that has expired unanswered is deleted.
      await purgeExpiredInvites(tx, now);
    }
    const oldDecisions = await tx
      .delete(decisions)
      .where(and(inOrg(decisions), lt(decisions.decidedAt, cutoff)))
      .returning({ id: decisions.id });
    await tx
      .delete(activityMinutes)
      .where(and(inOrg(activityMinutes), lt(activityMinutes.minute, cutoff)));
    const archived = await tx
      .select({ id: tenancies.id })
      .from(tenancies)
      .where(and(inOrg(tenancies), lt(tenancies.closedAt, cutoff)));
    if (archived.length > 0) {
      await tx.delete(inventoryItems).where(
        inArray(
          inventoryItems.tenancyId,
          archived.map((t) => t.id),
        ),
      );
    }

    return {
      applications: due.length,
      inboundEmails: unplaced.length,
      references,
      recordEvents: oldEvents.length,
      recordDecisions: oldDecisions.length,
    };
  });
  await dropFiles(documentFiles);
  return swept;
}
