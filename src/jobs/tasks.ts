import type { TaskList } from 'graphile-worker';
import { z } from 'zod';
import { sweepProfiles } from '@/server/accounts/delete-profile';
import { sendAccountEmail } from '@/server/accounts/emails';
import { sweepAiCalls } from '@/server/ai/usage';
import { draftAnswersFor } from '@/server/answers/draft';
import {
  dropExpiredWaitingEnquiries,
  dropWaitingEnquiry,
  sendWaitingReply,
} from '@/server/enquiries/ask-to-view';
import { processInboundEmail } from '@/server/enquiries/process';
import { referenceOverdue } from '@/server/home-checks/referee';
import { remindChecks } from '@/server/home-checks/reminders';
import { markReferenceOverdue } from '@/server/checks/checks';
import { sendMessage } from '@/server/messages/outbox';
import { checkMailbox, queueMailboxChecks } from '@/server/mailboxes/check';
import { expireHomeOffer } from '@/server/offers/offer';
import { sendRtbReminder } from '@/server/tenancy/rtb';
import { handOverKeys, remindRegister } from '@/server/leases/after';
import { closeLease, remindLease, sealLease, settleLease } from '@/server/leases/sign';
import { refreshPriceIndex } from '@/server/rent/price-index';
import { refreshRegister } from '@/server/register/refresh';
import { sweepPersonalData } from '@/server/retention/sweep';
import { sweepDocuments } from '@/server/documents/retention';
import { sweepPlaceMisses } from '@/server/places/places';
import { sweepMapCounts } from '@/server/search/map-counts';
import { sweepPhotoUploads } from '@/server/lettings/photos';
import { sweepFreshness } from '@/server/lettings/freshness';
import { sweepHomeCounts } from '@/server/lettings/home-numbers';
import { endLetHomePages } from '@/server/homes/let-pages';
import { purgeListingCases } from '@/server/homes/report';
import { sendSearchAlerts } from '@/server/saved/alerts';
import { sendSavedSearchEmail } from '@/server/saved/emails';
import { expireOffer, offerFreedPlace } from '@/server/viewings/waitlist';
import { movePlacesAt } from '@/server/home-viewings/places';
import { redactIdentitySessions, redactSession } from '@/server/identity/redact';
import { checkParts } from '@/domain/listings/checks';
import { checkListing } from '@/server/trust/checks';
import { purgeListerPauses } from '@/server/trust/pauses';
import { keepSeededHomes, upkeepRuns } from '@/server/dev/seed-upkeep';
import { env } from '@/lib/env';

const inboundEmailJob = z.object({ organisationId: z.uuid(), inboundEmailId: z.uuid() });
const messageJob = z.object({ organisationId: z.uuid(), messageId: z.uuid() });
const mailboxJob = z.object({ organisationId: z.uuid(), mailboxId: z.uuid() });
const leaseJob = z.object({ organisationId: z.uuid(), leaseId: z.uuid() });
const waitingJob = z.object({ organisationId: z.uuid(), waitingEnquiryId: z.uuid() });

/**
 * R26 (ADR-0005): the retention job, daily at 02:30 UTC. "?fill=2d" runs a missed one when jobs
 * next run, so a quiet night or a deploy never skips it.
 */
export const CRONTAB = [
  '30 2 * * * retention_sweep ?fill=2d',
  // UX-AG-1, UX-AG-6 (Q39): the PSRA register, weekly, early on Monday. A missed week runs when
  // jobs next run. The job key matches the one a first load uses, so two never queue up.
  '15 3 * * 1 psra_register_refresh ?fill=8d&jobKey=psra_register_refresh&max=5',
  // UX-SR-10, M86: the daily alerts for saved searches, at 8am Irish time: 07:00 UTC in summer,
  // 08:00 in winter, so both run and the job waits for 8 in Ireland. A missed one runs when jobs
  // next run; the job sends at most one email a day to anyone, however often it runs.
  '0 7,8 * * * saved_search_alerts ?fill=1d&jobKey=saved_search_alerts',
  // M49: the sweep that keeps live homes fresh, each morning. Running it twice asks nobody twice.
  '0 9 * * * listing_freshness ?fill=1d&jobKey=listing_freshness',
  // The Consumer Price Index, after the month's figures come out. Each day, so none is missed.
  '20 4 * * * price_index_refresh ?fill=1d&jobKey=price_index_refresh',
  // BA-4: the test copy's made-up homes, kept available each day. It does nothing anywhere else.
  '45 2 * * * test_copy_upkeep ?fill=1d&jobKey=test_copy_upkeep',
  // Every connected inbox, each minute. On Vercel the minute tick queues the same.
  '* * * * * check_mailboxes ?jobKey=check_mailboxes&max=1',
].join('\n');

/** Every background task. Tasks are thin: they call use cases in src/server. */
export const taskList: TaskList = {
  process_inbound_email: async (payload) => {
    await processInboundEmail(inboundEmailJob.parse(payload));
  },
  check_mailboxes: async () => {
    await queueMailboxChecks();
  },
  check_mailbox: async (payload) => {
    await checkMailbox(mailboxJob.parse(payload));
  },
  check_listing: async (payload) => {
    const job = z
      .object({
        organisationId: z.uuid(),
        lettingId: z.uuid(),
        part: z.enum(checkParts),
        photoIds: z.array(z.uuid()).optional(),
      })
      .parse(payload);
    await checkListing(job);
  },
  redact_identity_session: async (payload) => {
    await redactSession(z.object({ providerRef: z.string().min(1) }).parse(payload).providerRef);
  },
  offer_place: async (payload) => {
    const job = z.object({ organisationId: z.uuid(), slotId: z.uuid() }).parse(payload);
    await offerFreedPlace(job.organisationId, job.slotId);
  },
  move_places: async (payload) => {
    await movePlacesAt(z.object({ organisationId: z.uuid(), lettingId: z.uuid() }).parse(payload));
  },
  expire_offer: async (payload) => {
    await expireOffer(z.object({ organisationId: z.uuid(), offerId: z.uuid() }).parse(payload));
  },
  retention_sweep: async () => {
    const swept = await sweepPersonalData();
    // Counts only: never personal data in logs.
    console.log(
      `Retention: ${swept.applications} applications, ${swept.inboundEmails} emails and ${swept.references} references cleared; ${swept.recordEvents} record events and ${swept.recordDecisions} decisions past their period deleted.`,
    );
    // BA-16 (P41, rule 9): chosen renters' documents, each copy on its own date. Counts only.
    const documents = await sweepDocuments();
    console.log(
      `Documents: ${documents.renterCopies} renters' copies and ${documents.letterCopies} letting agents' copies deleted.`,
    );
    // UX-PF-7 (rule 9): renters' own profiles, unused for two years. Counts only.
    const profiles = await sweepProfiles();
    console.log(
      `Retention: ${profiles.deleted} unused profiles deleted; ${profiles.notices} told theirs will be in 30 days.`,
    );
    // UX-LS-10: a let home's page on gaff.ie, 30 days after it was let. Counts only.
    const pages = await endLetHomePages();
    console.log(`Homes on Gaff: ${pages.removed} let homes' pages removed.`);
    // M124 (rule 9): counts of places nobody found, after 30 days. Counts only.
    const misses = await sweepPlaceMisses();
    console.log(`Place search: ${misses.deleted} counts of places not found deleted.`);
    // M133 (rule 9): the search map's daily counts, after 13 months. Numbers only.
    const mapCounts = await sweepMapCounts();
    console.log(`Map: ${mapCounts.deleted} daily counts over 13 months old deleted.`);
    // M92 (rule 9): a home's daily counts of page opens and saves, after 13 months. Numbers only.
    const homeCounts = await sweepHomeCounts();
    console.log(`Homes: ${homeCounts.deleted} daily counts over 13 months old deleted.`);
    // M43: photos sent straight to the store and never finished, after a day. Counts only.
    const uploads = await sweepPhotoUploads();
    console.log(`Photos: ${uploads} unfinished uploads deleted.`);
    // UX-TS-3, BA-9 (rule 9): cases about listings, with their reports, six months after a
    // person decided them.
    const cases = await purgeListingCases();
    console.log(`Reports: ${cases} cases about listings deleted, with their reports.`);
    // BA-10 (M107, rule 9): a lister's ended pause, six months after it ended. Counts only.
    const pauses = await purgeListerPauses();
    console.log(`Pauses: ${pauses} ended pauses of listers' listings deleted.`);
    // UX-AV-6: any enquiry still waiting past its 24 hours, should its own job have missed it.
    const waiting = await dropExpiredWaitingEnquiries();
    console.log(`Asking to view: ${waiting} unconfirmed enquiries dropped.`);
    // P26 (rule 9): Stripe deletes the ID and selfie of each check 30 days after its result.
    const redaction = await redactIdentitySessions();
    console.log(
      `ID checks: ${redaction.redacted} redacted at the provider; ${redaction.failed} to try again.`,
    );
    // P3 (rule 9): the log of AI calls, after 12 months. It holds usage only, never text.
    console.log(`AI: ${await sweepAiCalls()} usage rows over 12 months old deleted.`);
  },
  saved_search_alerts: async () => {
    const sent = await sendSearchAlerts('daily');
    // Counts only: never who was told, or about which home.
    console.log(`Saved searches: ${sent.emails} daily alerts queued, ${sent.homes} homes in them.`);
    // UX-SR-46: the week's email, on a Monday. On any other day the job does nothing.
    const weekly = await sendSearchAlerts('weekly');
    console.log(
      `Saved searches: ${weekly.emails} weekly alerts queued, ${weekly.homes} homes in them.`,
    );
    // UX-SR-44: and the searches that hear as soon as a home is listed, in case a home became
    // public some way that queued no run of its own. Nothing waits past the next morning.
    const late = await sendSearchAlerts('instant');
    console.log(`Saved searches: ${late.emails} alerts queued, ${late.homes} homes in them.`);
  },
  // M86, M87: a couple of minutes after a home went public or came down in rent.
  instant_search_alerts: async () => {
    const sent = await sendSearchAlerts('instant');
    console.log(`Saved searches: ${sent.emails} alerts queued, ${sent.homes} homes in them.`);
  },
  // M49: ask about homes unchanged for two weeks; step back those nobody answered for three days.
  listing_freshness: async () => {
    const swept = await sweepFreshness();
    console.log(
      `Freshness: ${swept.asked} listers asked; ${swept.steppedBack} homes stepped back.`,
    );
  },
  // BA-4, M49: on the test copy alone, the made-up listers' homes stay available between deploys:
  // confirmed each day, with viewing times ahead. It makes no home and puts nothing live.
  test_copy_upkeep: async () => {
    if (!upkeepRuns(env().GAFF_ENV)) return;
    const kept = await keepSeededHomes();
    // Counts only.
    console.log(
      `Test copy: ${kept.homes} made-up homes kept available; ${kept.cameBack} came back; ${kept.viewingTimesAdded} viewing times added.`,
    );
  },
  send_saved_search_email: async (payload) => {
    await sendSavedSearchEmail(payload);
  },
  psra_register_refresh: async () => {
    const refreshed = await refreshRegister();
    // Counts only: the register names businesses, and some are one person's.
    console.log(
      `PSRA register: ${refreshed.entries} businesses licensed to let (${refreshed.added} new, ${refreshed.removed} gone); ${refreshed.lapsed} agencies lapsed and ${refreshed.renewed} renewed.`,
    );
  },
  send_account_email: async (payload, helpers) => {
    await sendAccountEmail(payload, String(helpers.job.id));
  },
  reference_overdue: async (payload) => {
    await markReferenceOverdue(
      z.object({ organisationId: z.uuid(), checkId: z.uuid() }).parse(payload),
    );
  },
  home_reference_overdue: async (payload) => {
    await referenceOverdue(
      z.object({ organisationId: z.uuid(), checkId: z.uuid() }).parse(payload),
    );
  },
  remind_checks: async (payload) => {
    await remindChecks(
      z
        .object({
          organisationId: z.uuid(),
          applicationId: z.uuid(),
          round: z.number().int(),
        })
        .parse(payload),
    );
  },
  settle_lease: async (payload) => {
    await settleLease(leaseJob.parse(payload));
  },
  seal_lease: async (payload) => {
    await sealLease(leaseJob.parse(payload));
  },
  close_lease: async (payload) => {
    await closeLease(z.object({ provider: z.string(), ref: z.string() }).parse(payload));
  },
  remind_lease: async (payload) => {
    await remindLease(leaseJob.extend({ round: z.number().int() }).parse(payload));
  },
  hand_over_keys: async (payload) => {
    await handOverKeys(leaseJob.parse(payload));
  },
  remind_register: async (payload) => {
    await remindRegister(leaseJob.parse(payload));
  },
  // The Consumer Price Index, which the cap on a rent is worked out from.
  price_index_refresh: async () => {
    console.log(`Price index: ${await refreshPriceIndex()} months read.`);
  },
  expire_home_offer: async (payload) => {
    await expireHomeOffer(z.object({ organisationId: z.uuid(), offerId: z.uuid() }).parse(payload));
  },
  rtb_reminder: async (payload) => {
    await sendRtbReminder(
      z.object({ organisationId: z.uuid(), tenancyId: z.uuid() }).parse(payload),
    );
  },
  draft_answers: async (payload) => {
    await draftAnswersFor(messageJob.parse(payload));
  },
  send_waiting_reply: async (payload) => {
    await sendWaitingReply(waitingJob.parse(payload));
  },
  drop_waiting_enquiry: async (payload) => {
    await dropWaitingEnquiry(waitingJob.parse(payload));
  },
  send_message: async (payload, helpers) => {
    await sendMessage({
      ...messageJob.parse(payload),
      attempt: helpers.job.attempts,
      maxAttempts: helpers.job.max_attempts,
    });
  },
};
