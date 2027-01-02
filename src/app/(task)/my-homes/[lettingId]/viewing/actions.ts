'use server';

import { redirect } from 'next/navigation';
import { readTimes } from '@/domain/viewings/times';
import { formValues, invalid, type FormState } from '@/lib/forms';
import { requireMember } from '@/server/auth/member';
import { UserFacingError } from '@/server/errors';
import { changeViewing, inviteToView } from '@/server/home-viewings/arrange';

async function thenHome(
  values: Record<string, string>,
  work: () => Promise<void>,
): Promise<FormState> {
  try {
    await work();
  } catch (error) {
    if (!(error instanceof UserFacingError)) throw error;
    return invalid({ form: error.message }, values);
  }
  redirect('/my-homes');
}

const list = (formData: FormData, name: string) => formData.getAll(name).map(String);

/** "Invite 12 people": a day, a time and who may come. */
export async function invite(
  lettingId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const member = await requireMember();
  const values = formValues(formData);
  const read = readTimes(values, new Date());
  if (!read.ok) return invalid({ [read.problem.field]: read.problem.message }, values);
  return thenHome(values, () =>
    inviteToView(member, lettingId, {
      shown: list(formData, 'shown'),
      mayView: list(formData, 'who'),
      times: read.times,
    }),
  );
}

/** People who asked since, invited to the times there are. */
export async function inviteMore(
  lettingId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const member = await requireMember();
  return thenHome(formValues(formData), () =>
    inviteToView(member, lettingId, {
      shown: list(formData, 'shown'),
      mayView: list(formData, 'who'),
      times: null,
    }),
  );
}

/** "Move it", or "Call it off". */
export async function move(
  lettingId: string,
  sessionId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const member = await requireMember();
  const values = formValues(formData);
  const isOff = formData.get('intent') === 'off';
  const read = readTimes(values, new Date());
  if (!isOff && !read.ok) return invalid({ [read.problem.field]: read.problem.message }, values);
  return thenHome(values, () =>
    changeViewing(member, lettingId, sessionId, !isOff && read.ok ? read.times : null),
  );
}
