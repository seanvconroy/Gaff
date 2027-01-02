import { eq } from 'drizzle-orm';
import { withOrg } from '@/db/client';
import { applications, lettings, organisations, tenancies } from '@/db/schema';
import {
  PAYMENT_RECEIVED_TEMPLATE,
  PAYMENT_REQUEST_TEMPLATE,
  paymentReceivedEmail,
  paymentRequestEmail,
} from '@/copy/templates/tenancy';
import { paymentAccountSchema, paymentAmounts } from '@/domain/tenancy/payment';
import { env } from '@/lib/env';
import { formatDate, formatEuro, irishToday } from '@/lib/format';
import { createAccessLink } from '@/server/access/links';
import { ConfirmationNeeded, spendConfirmation, type Confirmation } from '@/server/auth/confirm';
import type { Member } from '@/server/auth/member';
import { UserFacingError } from '@/server/errors';
import { accountChangedIn } from '@/server/leases/money';
import { assertMayActOn, requirePermission } from '@/server/team/permissions';
import { queueMessage } from '@/server/messages/outbox';
import { recordEvent } from '@/server/record/events';

/**
 * R23: where tenants pay: the operator's own account (rule 5). Only an admin can change it, and
 * every change is logged (without the IBAN), since payment details are what fraudsters target.
 *
 * UX-SI-10: changing it asks the admin to confirm it's them again, whatever the age of their
 * session. The change is saved only by spending a `Confirmation` in the same transaction.
 * Without one, valid details come back as `confirm: true` and nothing is saved.
 */
export async function setPaymentAccount(
  member: Member,
  values: Record<string, string>,
  confirmation: Confirmation | null,
): Promise<
  { ok: true } | { ok: false; errors: Record<string, string> } | { ok: false; confirm: true }
> {
  // The permissions table: an admin, once they've confirmed it's them (below); never an agent.
  await requirePermission(member, 'change_payment_account');
  const parsed = paymentAccountSchema.safeParse(values);
  if (!parsed.success) {
    const errors: Record<string, string> = {};
    for (const issue of parsed.error.issues) errors[String(issue.path[0])] ??= issue.message;
    return { ok: false, errors };
  }
  if (!confirmation) return { ok: false, confirm: true };
  try {
    await withOrg(member.organisationId, async (tx) => {
      const confirmedBy = await spendConfirmation(
        tx,
        confirmation,
        'change_payment_account',
        member.userId,
      );
      const [before] = await tx
        .select({ iban: organisations.paymentIban })
        .from(organisations)
        .where(eq(organisations.id, member.organisationId));
      await tx
        .update(organisations)
        .set({
          paymentAccountName: parsed.data.accountName,
          paymentIban: parsed.data.iban,
          paymentAccountChangedAt: new Date(),
        })
        .where(eq(organisations.id, member.organisationId));
      if (before?.iban && before.iban !== parsed.data.iban && member.newLettingSince) {
        await accountChangedIn(tx, member);
      }
      await recordEvent(tx, {
        organisationId: member.organisationId,
        actor: { type: 'person', userId: member.userId },
        type: 'settings.payment_account',
        data: { changed: true, confirmedBy },
      });
    });
  } catch (error) {
    // Expired, or spent already: ask again. Nothing was saved.
    if (error instanceof ConfirmationNeeded) return { ok: false, confirm: true };
    throw error;
  }
  return { ok: true };
}

async function loadForPayment(member: Member, lettingId: string) {
  return withOrg(member.organisationId, async (tx) => {
    await assertMayActOn(tx, member, lettingId);
    const [row] = await tx
      .select({
        tenancy: tenancies,
        tenant: applications,
        letting: lettings,
        organisation: organisations,
      })
      .from(tenancies)
      .innerJoin(applications, eq(applications.id, tenancies.applicationId))
      .innerJoin(lettings, eq(lettings.id, tenancies.lettingId))
      .innerJoin(organisations, eq(organisations.id, tenancies.organisationId))
      .where(eq(tenancies.lettingId, lettingId));
    return row ?? null;
  });
}

/**
 * R23: once the agreement is signed, the tenant is asked for the deposit and the first month's
 * rent, by a date, with a reference so the operator can match the transfer.
 */
export async function requestPayment(
  member: Member,
  lettingId: string,
  values: { dueDate: string },
): Promise<void> {
  const row = await loadForPayment(member, lettingId);
  if (!row) throw new UserFacingError('There’s no tenancy for this home yet.');
  if (!['signed', 'signed_on_paper'].includes(row.tenancy.agreementStatus)) {
    throw new UserFacingError('Ask for payment once the agreement is signed.');
  }
  // UX-TN-2: where tenants pay is asked at this step of the first tenancy, then remembered.
  if (!row.organisation.paymentIban || !row.organisation.paymentAccountName) {
    throw new UserFacingError('Add the account tenants pay into first.');
  }
  // UX-RN-23, UX-TS-6 (rule 5): the tenant is always shown a number to ring to check the account.
  if (!row.organisation.phone) {
    throw new UserFacingError('Add a number the tenant can ring to check the account first.');
  }
  if (!/^\d{4}-\d{2}-\d{2}$/.test(values.dueDate) || values.dueDate < irishToday()) {
    throw new UserFacingError('Choose a date from today on.');
  }
  const amounts = paymentAmounts(row.tenancy);
  await withOrg(member.organisationId, async (tx) => {
    const reference = `GAFF-${row.tenant.ref.toUpperCase()}`;
    await tx
      .update(tenancies)
      .set({
        paymentRequestedAt: new Date(),
        paymentDueDate: values.dueDate,
        paymentReference: reference,
      })
      .where(eq(tenancies.id, row.tenancy.id));
    const token = await createAccessLink(tx, {
      organisationId: member.organisationId,
      purpose: 'renter',
      subjectId: row.tenant.id,
    });
    await queueMessage(tx, {
      organisationId: member.organisationId,
      lettingId,
      applicationId: row.tenant.id,
      kind: 'payment_request',
      author: 'template',
      templateKey: PAYMENT_REQUEST_TEMPLATE,
      toAddress: row.tenant.email,
      ...paymentRequestEmail({
        tenantName: row.tenant.fullName,
        operatorName: row.organisation.name,
        address: row.letting.addressLine1,
        deposit: formatEuro(amounts.depositCents),
        firstRent: formatEuro(amounts.firstRentCents),
        total: formatEuro(amounts.totalCents),
        dueDate: formatDate(values.dueDate),
        pageUrl: `${env().APP_URL}/r/${token}`,
      }),
    });
    await recordEvent(tx, {
      organisationId: member.organisationId,
      lettingId,
      actor: { type: 'person', userId: member.userId },
      type: 'payment.requested',
      subject: { type: 'tenancy', id: row.tenancy.id },
      data: { tenancyId: row.tenancy.id, totalCents: amounts.totalCents, dueDate: values.dueDate },
    });
  });
}

/** R23: the operator confirms the money arrived in their account. */
export async function confirmPayment(member: Member, lettingId: string): Promise<void> {
  const row = await loadForPayment(member, lettingId);
  if (!row?.tenancy.paymentRequestedAt) throw new UserFacingError('Ask for the payment first.');
  if (row.tenancy.paymentReceivedAt) return;
  const amounts = paymentAmounts(row.tenancy);
  await withOrg(member.organisationId, async (tx) => {
    await tx
      .update(tenancies)
      .set({ paymentReceivedAt: new Date(), paymentConfirmedBy: member.userId })
      .where(eq(tenancies.id, row.tenancy.id));
    await queueMessage(tx, {
      organisationId: member.organisationId,
      lettingId,
      applicationId: row.tenant.id,
      kind: 'payment_received',
      author: 'template',
      templateKey: PAYMENT_RECEIVED_TEMPLATE,
      toAddress: row.tenant.email,
      ...paymentReceivedEmail({
        tenantName: row.tenant.fullName,
        operatorName: row.organisation.name,
        address: row.letting.addressLine1,
        total: formatEuro(amounts.totalCents),
        startDate: formatDate(row.tenancy.startDate),
      }),
    });
    await recordEvent(tx, {
      organisationId: member.organisationId,
      lettingId,
      actor: { type: 'person', userId: member.userId },
      type: 'payment.received',
      subject: { type: 'tenancy', id: row.tenancy.id },
      data: { tenancyId: row.tenancy.id },
    });
  });
}
