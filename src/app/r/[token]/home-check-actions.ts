'use server';

import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { renterChecksCopy } from '@/copy/home-checks';
import { formValues, invalid, type FormState } from '@/lib/forms';
import { cookieOptions } from '@/server/auth/cookies';
import { checksOpen, checksPerson } from '@/server/home-checks/gate';
import {
  finishPaper,
  paperStands,
  removePaper,
  sendPapers,
  startPaper,
  typeInPaper,
} from '@/server/home-checks/papers';
import { sendLinkAgain } from '@/server/home-checks/reminders';
import {
  bothNamesAreMine,
  keepId,
  leavePayToOthers,
  nameReferee,
  settleScan,
  showInPerson,
  startScan,
  useKeptId as takeKeptId,
} from '@/server/home-checks/renter';
import { CHECK_RETURN_COOKIE, CHECK_RETURN_MINUTES } from '@/server/renter/check-return';
import { toRenterPage } from './back';

/**
 * What a chosen renter does about their checks on the new letting side. Nothing here works from
 * a link alone: the code from their own inbox, or being signed in with it, opens it first.
 */
async function onlyOpen(token: string): Promise<void> {
  if (!(await checksOpen(token))) toRenterPage(token);
}

const copy = renterChecksCopy;

export async function scanAction(token: string): Promise<void> {
  await onlyOpen(token);
  // A result the ID service already has is read first, so a finished one isn't started again.
  await settleScan(token);
  const url = await startScan(token);
  if (!url) toRenterPage(token);
  // The ID service is never given this page's link: this browser remembers the way back.
  (await cookies()).set(CHECK_RETURN_COOKIE, token, cookieOptions(CHECK_RETURN_MINUTES * 60));
  redirect(url);
}

export async function inPersonAction(token: string): Promise<void> {
  await onlyOpen(token);
  await showInPerson(token);
  toRenterPage(token);
}

export async function bothNamesAction(token: string): Promise<void> {
  await onlyOpen(token);
  await bothNamesAreMine(token);
  toRenterPage(token);
}

export async function keptIdAction(token: string): Promise<void> {
  await onlyOpen(token);
  const userId = await checksPerson(token);
  if (userId) await takeKeptId(token, userId);
  toRenterPage(token);
}

export async function keepIdAction(token: string): Promise<void> {
  await onlyOpen(token);
  const userId = await checksPerson(token);
  if (userId) await keepId(token, userId);
  toRenterPage(token);
}

export type PaperStart = Awaited<ReturnType<typeof startPaper>>;

export async function startPaperAction(
  token: string,
  file: { contentType: string; bytes: number },
): Promise<PaperStart> {
  if (!(await checksOpen(token))) return { via: 'none', problem: 'link' };
  return startPaper(token, {
    contentType: String(file.contentType).slice(0, 100),
    bytes: Number(file.bytes),
  });
}

export async function finishPaperAction(
  token: string,
  uploadId: string,
  way: string,
): Promise<string | null> {
  if (!(await checksOpen(token))) return 'link';
  return finishPaper(token, { uploadId, way });
}

export async function removePaperAction(token: string, paperId: string): Promise<void> {
  await onlyOpen(token);
  await removePaper(token, paperId);
  toRenterPage(token);
}

export async function paperStandsAction(token: string, paperId: string): Promise<void> {
  await onlyOpen(token);
  await paperStands(token, paperId);
  toRenterPage(token);
}

export async function typeInAction(
  token: string,
  paperId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await onlyOpen(token);
  const values = formValues(formData);
  const { amount, period } = await typeInPaper(token, paperId, {
    amount: values.amount || '-',
    period: values.period,
  });
  const problems = copy.pay.typeProblems;
  const errors = {
    ...(amount ? { amount: problems.amount } : {}),
    ...(period ? { period: problems.period } : {}),
  };
  if (Object.keys(errors).length > 0) return invalid(errors, values);
  toRenterPage(token);
}

export async function othersPayAction(token: string): Promise<void> {
  await onlyOpen(token);
  await leavePayToOthers(token);
  toRenterPage(token);
}

export async function sendPapersAction(token: string): Promise<void> {
  await onlyOpen(token);
  await sendPapers(token);
  toRenterPage(token);
}

export async function nameRefereeAction(
  token: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await onlyOpen(token);
  const values = formValues(formData);
  const errors = await nameReferee(token, {
    is: values.is ?? '',
    name: values.name ?? '',
    email: values.email ?? '',
  });
  if (Object.keys(errors).length > 0) return invalid(errors, values);
  toRenterPage(token);
}

export async function sendLinkAction(
  token: string,
  memberId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  await onlyOpen(token);
  const values = formValues(formData);
  const problem = await sendLinkAgain(token, memberId, values.email ?? '');
  return problem ? invalid({ email: problem }, values) : { values: { sent: 'yes' } };
}
