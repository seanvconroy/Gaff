'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { type Signed } from '@/app/_lease/SignLease';
import { signedOr } from '@/app/_lease/signed';
import { uploaded } from '@/app/_lease/upload';
import { leaseCopy } from '@/copy/lease';
import type { PrintOut } from '@/db/schema/leases';
import { amountTyped } from '@/domain/leases/form';
import { formValues, invalid, needsConfirming, type FormState } from '@/lib/forms';
import { ConfirmationNeeded } from '@/server/auth/confirm';
import { confirmationFor } from '@/server/auth/confirm-request';
import { requireMember } from '@/server/auth/member';
import { UserFacingError } from '@/server/errors';
import { addPrintOut, jobIsDone, savePack, setLastRegistration } from '@/server/leases/after';
import { moneyNotYet } from '@/server/leases/money';
import { addAuthority, removeAuthority } from '@/server/leases/own';
import { sendLease } from '@/server/leases/send';
import { addSignedCopy, settleLease, signForHome } from '@/server/leases/sign';

const leasePage = (lettingId: string) => `/my-homes/${lettingId}/lease`;

/** Runs a step, and says at the button why one can't be done now. */
async function trying(
  formData: FormData,
  work: () => Promise<Record<string, string> | null | void>,
): Promise<FormState | null> {
  try {
    const errors = await work();
    return errors ? invalid(errors, formValues(formData)) : null;
  } catch (error) {
    if (!(error instanceof UserFacingError)) throw error;
    return invalid({ [error.field ?? 'form']: error.message }, formValues(formData));
  }
}

export async function sendLeaseAction(
  lettingId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const member = await requireMember();
  const confirmation = await confirmationFor(member.userId, 'change_payment_account');
  try {
    const problem = await trying(formData, () =>
      sendLease(member, lettingId, formValues(formData), confirmation),
    );
    if (problem) return problem;
  } catch (error) {
    if (!(error instanceof ConfirmationNeeded)) throw error;
    return needsConfirming(error.action, formValues(formData));
  }
  revalidatePath('/my-homes');
  redirect(formData.get('how') === 'paper' ? leasePage(lettingId) : '/my-homes');
}

export async function addAuthorityAction(
  lettingId: string,
  landlordId: string,
  data: FormData,
): Promise<string | null> {
  const member = await requireMember();
  const problem = await uploaded(data, (bytes) =>
    addAuthority(member, lettingId, landlordId, bytes),
  );
  revalidatePath(leasePage(lettingId));
  return problem;
}

export async function removeAuthorityAction(lettingId: string, landlordId: string): Promise<void> {
  await removeAuthority(await requireMember(), lettingId, landlordId);
  revalidatePath(leasePage(lettingId));
}

export async function signAction(lettingId: string, leaseId: string): Promise<Signed> {
  const member = await requireMember();
  return signedOr(() => signForHome({ member, lettingId }, leaseId));
}

export async function settleAction(leaseId: string): Promise<void> {
  const member = await requireMember();
  await settleLease({ organisationId: member.organisationId, leaseId });
}

/** The copy everyone signed by hand. */
export async function addSignedAction(lettingId: string, data: FormData): Promise<string | null> {
  const member = await requireMember();
  try {
    return await uploaded(data, (bytes) => addSignedCopy(member, lettingId, bytes));
  } catch (error) {
    if (!(error instanceof UserFacingError)) throw error;
    return error.message;
  } finally {
    revalidatePath(leasePage(lettingId));
    revalidatePath('/my-homes');
  }
}

/** How much of it has arrived, where it's coming in parts. */
export async function partAction(
  lettingId: string,
  leaseId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const member = await requireMember();
  const cents = amountTyped(String(formData.get('arrived') ?? ''));
  if (cents === null) {
    return invalid({ arrived: leaseCopy.team.partError }, formValues(formData));
  }
  const problem = await trying(formData, () => moneyNotYet(member, lettingId, leaseId, cents));
  if (problem) return problem;
  revalidatePath('/my-homes');
  redirect('/my-homes');
}

export async function printOutAction(
  lettingId: string,
  kind: PrintOut,
  data: FormData,
): Promise<string | null> {
  const member = await requireMember();
  const problem = await uploaded(data, (bytes) => addPrintOut(member, lettingId, kind, bytes));
  revalidatePath(`${leasePage(lettingId)}/notice`);
  return problem;
}

export async function noticeAction(lettingId: string, formData: FormData): Promise<void> {
  const member = await requireMember();
  await setLastRegistration(member, lettingId, String(formData.get('lastNumber') ?? ''));
  revalidatePath('/my-homes');
  redirect('/my-homes');
}

export async function packAction(
  lettingId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const member = await requireMember();
  const { contents = '', runs = '' } = formValues(formData);
  const problem = await trying(formData, () => savePack(member, lettingId, { contents, runs }));
  if (problem) return problem;
  revalidatePath('/my-homes');
  redirect('/my-homes');
}

export async function jobDoneAction(lettingId: string, job: 'register' | 'advert'): Promise<void> {
  const member = await requireMember();
  try {
    await jobIsDone(member, lettingId, job);
  } catch (error) {
    if (!(error instanceof UserFacingError)) throw error;
  }
  revalidatePath('/my-homes');
  redirect('/my-homes');
}
