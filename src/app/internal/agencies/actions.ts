'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { formValues, invalid, type FormState } from '@/lib/forms';
import { confirmAgency, createPilotAgency } from '@/server/accounts/staff';
import { requireStaff } from '@/server/auth/staff';
import { UserFacingError } from '@/server/errors';
import { switchOffNewLetting, switchOnNewLetting } from '@/server/home-cards/staff';

/**
 * UX-AG-4 (Q32): "Confirm", for Gaff's own team only. Anyone else gets "not found", signed in
 * or not: `requireStaff()` is asked here, in the action itself, not only by the page.
 */
export async function confirmAgencyAction(
  organisationId: string,
  formData?: FormData,
): Promise<void> {
  const staff = await requireStaff();
  // Pressed on the internal page itself, or on Agencies: back to the same one.
  const back = formData?.get('back') === 'internal' ? '/internal' : '/internal/agencies';
  try {
    await confirmAgency(staff, organisationId);
  } catch (error) {
    if (!(error instanceof UserFacingError)) throw error;
    redirect(`${back}?problem=confirm`);
  }
  revalidatePath('/', 'layout');
  redirect(`${back}?done=confirmed`);
}

/** UX-AG-5 (Q32): a founder sets a pilot agency up, confirmed, and invites its first admin. */
export async function createPilotAgencyAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const staff = await requireStaff();
  const values = formValues(formData);
  const result = await createPilotAgency(staff, {
    licenceNumber: values.licenceNumber ?? '',
    adminEmail: values.adminEmail ?? '',
  });
  if (!result.ok) return invalid(result.errors, values);
  revalidatePath('/internal/agencies');
  redirect('/internal/agencies?done=invited');
}

/** The new letting side, switched on for one person's organisations. */
export async function switchOnNewLettingAction(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const staff = await requireStaff();
  const values = formValues(formData);
  try {
    await switchOnNewLetting(staff, values.email ?? '');
  } catch (error) {
    if (!(error instanceof UserFacingError)) throw error;
    return invalid({ email: error.message }, values);
  }
  revalidatePath('/', 'layout');
  redirect('/internal/agencies#new-letting');
}

export async function switchOffNewLettingAction(organisationId: string): Promise<void> {
  const staff = await requireStaff();
  await switchOffNewLetting(staff, organisationId);
  revalidatePath('/', 'layout');
  redirect('/internal/agencies#new-letting');
}
