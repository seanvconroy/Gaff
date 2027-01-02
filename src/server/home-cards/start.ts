import { and, asc, eq, inArray, sql } from 'drizzle-orm';
import type { Tx } from '@/db/client';
import { inboundEmails, lettings, mailboxes, memberships, organisations } from '@/db/schema';
import { advertIdFromUrl, type ParsedEnquiry } from '@/domain/enquiries/parse';
import { berIn, homeFromEnquiry } from '@/domain/lettings/from-enquiry';
import { recordEvent } from '@/server/record/events';

/**
 * Whether an enquiry about a home Gaff doesn't know makes that home for this organisation: only
 * on the new letting side. It holds the organisation's enquiries one at a time until the
 * transaction ends, so two about the same new home make one home.
 */
export async function startsHomesIn(tx: Tx, organisationId: string): Promise<boolean> {
  const [organisation] = await tx
    .select({ since: organisations.newLettingSince })
    .from(organisations)
    .where(eq(organisations.id, organisationId));
  if (!organisation?.since) return false;
  await tx.execute(sql`select pg_advisory_xact_lock(hashtextextended(${organisationId}, 59))`);
  return true;
}

/**
 * An enquiry alone is enough to make a home: its address, its rent and its advert's link, as
 * the portal wrote them. Everything else stays empty until a step needs it. The home isn't
 * public and can't be (the database refuses it), and Gaff says nothing to anyone about it until
 * someone switches it on. Null where the email gives no address to call it by, or where its
 * advert is that of a home already let: those wait for a person.
 */
export async function startHomeIn(
  tx: Tx,
  input: {
    organisationId: string;
    inboundEmailId: string;
    emailText: string;
    enquiry: ParsedEnquiry;
  },
): Promise<string | null> {
  const { organisationId, enquiry } = input;
  const { answers } = homeFromEnquiry(enquiry, input.emailText);
  if (!answers.addressLine1) return null;

  if (enquiry.advertId) {
    const closed = await tx
      .select({ daftUrl: lettings.daftUrl, myhomeUrl: lettings.myhomeUrl })
      .from(lettings)
      .where(inArray(lettings.status, ['let', 'withdrawn']));
    const advertOf = enquiry.portal === 'daft' ? 'daftUrl' : 'myhomeUrl';
    if (closed.some((home) => advertIdFromUrl(home[advertOf] ?? '') === enquiry.advertId)) {
      return null;
    }
  }

  const [organisation] = await tx
    .select({ answersNewHomesSince: organisations.answersNewHomesSince })
    .from(organisations)
    .where(eq(organisations.id, organisationId));

  // It's led by the organisation's first admin until someone changes that.
  const [lead] = await tx
    .select({ userId: memberships.userId })
    .from(memberships)
    .where(and(eq(memberships.organisationId, organisationId), eq(memberships.role, 'admin')))
    .orderBy(asc(memberships.createdAt))
    .limit(1);
  if (!lead) return null;
  // Or, once their inbox is connected, whoever's inbox it arrived in.
  const [owner] = await tx
    .select({ userId: memberships.userId })
    .from(inboundEmails)
    .innerJoin(mailboxes, eq(mailboxes.id, inboundEmails.mailboxId))
    .innerJoin(
      memberships,
      and(
        eq(memberships.userId, mailboxes.connectedBy),
        eq(memberships.organisationId, organisationId),
      ),
    )
    .where(eq(inboundEmails.id, input.inboundEmailId));

  const advertUrl = (portal: ParsedEnquiry['portal'], found: string | undefined) =>
    enquiry.portal === portal ? (enquiry.advertUrl ?? found ?? null) : null;
  const [home] = await tx
    .insert(lettings)
    .values({
      organisationId,
      origin: 'enquiry',
      // They've asked Gaff to answer for every new home: nothing is asked about this one.
      answering: organisation?.answersNewHomesSince ? 'on' : 'waiting',
      answeringChangedAt: organisation?.answersNewHomesSince ? new Date() : null,
      addressLine1: answers.addressLine1,
      area: answers.area ?? null,
      county: answers.county ?? null,
      eircode: answers.eircode ?? null,
      monthlyRentCents: enquiry.rentCents,
      berRating: berIn(input.emailText),
      daftUrl: advertUrl('daft', answers.daftUrl),
      myhomeUrl: advertUrl('myhome', answers.myhomeUrl),
      onGaff: false,
      createdBy: (owner ?? lead).userId,
      leadUserId: (owner ?? lead).userId,
    })
    .returning({ id: lettings.id });
  await recordEvent(tx, {
    organisationId,
    lettingId: home!.id,
    actor: { type: 'system' },
    type: 'letting.started_from_enquiry',
    subject: { type: 'letting', id: home!.id },
    data: {
      inboundEmailId: input.inboundEmailId,
      portal: enquiry.portal,
      withRent: enquiry.rentCents !== null,
    },
  });
  return home!.id;
}
