'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { isMailboxProvider } from '@/domain/mailboxes/mailboxes';
import { formValues, invalid, type FormState } from '@/lib/forms';
import { requireMember } from '@/server/auth/member';
import { UserFacingError } from '@/server/errors';
import { setAnswersNewHomes } from '@/server/home-cards/cards';
import {
  askForApproval,
  chooseInbox,
  disconnectInbox,
  setWebsiteSender,
  signInTo,
  startAgain,
} from '@/server/mailboxes/connect';

/** "Connect Outlook": off to sign in there. An inbox they share is named again, to reconnect it. */
export async function connect(shared: string | null, formData: FormData): Promise<void> {
  const member = await requireMember();
  const provider = formData.get('provider');
  if (!isMailboxProvider(provider)) redirect('/connect');
  redirect(signInTo(member, provider, shared));
}

export async function needsIt(): Promise<void> {
  await askForApproval(await requireMember(), 'outlook');
  redirect('/connect');
}

export async function again(): Promise<void> {
  await startAgain(await requireMember());
  redirect('/connect');
}

export async function choose(_state: FormState, formData: FormData): Promise<FormState> {
  const member = await requireMember();
  const values = formValues(formData);
  let to: string;
  try {
    to = await chooseInbox(member, values.address ?? '');
  } catch (error) {
    if (!(error instanceof UserFacingError)) throw error;
    return invalid({ address: error.message }, values);
  }
  redirect(to);
}

export async function disconnect(mailboxId: string): Promise<void> {
  const member = await requireMember();
  try {
    await disconnectInbox(member, mailboxId);
  } catch (error) {
    if (!(error instanceof UserFacingError)) throw error;
  }
  revalidatePath('/connect');
  redirect('/connect');
}

export async function newHomes(formData: FormData): Promise<void> {
  const member = await requireMember();
  try {
    await setAnswersNewHomes(member, formData.get('every') === 'yes');
  } catch (error) {
    // No longer an admin: the page, read again, shows that.
    if (!(error instanceof UserFacingError)) throw error;
  }
  revalidatePath('/connect');
}

export async function website(_state: FormState, formData: FormData): Promise<FormState> {
  const member = await requireMember();
  const values = formValues(formData);
  try {
    await setWebsiteSender(member, values.sender ?? '');
  } catch (error) {
    if (!(error instanceof UserFacingError)) throw error;
    return invalid({ sender: error.message }, values);
  }
  revalidatePath('/connect');
  return {};
}
