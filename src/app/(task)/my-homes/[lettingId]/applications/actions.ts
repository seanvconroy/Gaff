'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { makeChoice } from '@/app/_choosing/choice';
import { formValues, invalid, type FormState } from '@/lib/forms';
import { sendToLandlord } from '@/server/applying/landlord';
import { takeBackOffer } from '@/server/applying/offer';
import { requireMember } from '@/server/auth/member';
import { UserFacingError } from '@/server/errors';
import { goOnWithoutReference, sawId } from '@/server/home-checks/team';
import { startPersonCheck } from '@/server/identity/person-checks';
import { settlePersonIdentity } from '@/server/identity/provider-results';

export async function choose(
  lettingId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const problem = await makeChoice({ member: await requireMember() }, lettingId, formData);
  return problem ?? redirect('/my-homes');
}

/** "Send to Declan", with who that is where it's asked. */
export async function send(
  lettingId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const member = await requireMember();
  const values = formValues(formData);
  const typed = formData.has('name')
    ? [
        { name: values.name ?? '', email: values.email ?? '' },
        ...(formData.has('name2')
          ? [{ name: values.name2 ?? '', email: values.email2 ?? '' }]
          : []),
      ]
    : null;
  try {
    await sendToLandlord(member, lettingId, typed);
  } catch (error) {
    if (!(error instanceof UserFacingError)) throw error;
    return invalid({ [error.field ?? 'form']: error.message }, values);
  }
  redirect('/my-homes');
}

export async function takeBack(
  lettingId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const member = await requireMember();
  try {
    await takeBackOffer(member, lettingId);
  } catch (error) {
    if (!(error instanceof UserFacingError)) throw error;
    return invalid({ form: error.message }, formValues(formData));
  }
  redirect('/my-homes');
}

/** They've looked at the ID themselves, and it's whoever applied. */
export async function sawTheirId(
  lettingId: string,
  checkId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const how = formData.get('how') === 'video' ? 'video' : 'in_person';
  return onChecks(lettingId, async () => sawId(await requireMember(), lettingId, checkId, how));
}

export async function goOnWithout(
  lettingId: string,
  checkId: string,
  _state: FormState,
  _formData: FormData,
): Promise<FormState> {
  return onChecks(lettingId, async () =>
    goOnWithoutReference(await requireMember(), lettingId, checkId),
  );
}

async function onChecks(lettingId: string, act: () => Promise<void>): Promise<FormState> {
  try {
    await act();
  } catch (error) {
    if (!(error instanceof UserFacingError)) throw error;
    return invalid({ form: error.message }, {});
  }
  const here = `/my-homes/${lettingId}/applications`;
  revalidatePath(here);
  redirect(here);
}

/** An owner letting their own home: the same check their renters do, once. */
export async function showWhoYouAre(lettingId: string): Promise<void> {
  const member = await requireMember();
  const back = `/my-homes/${lettingId}/applications`;
  await settlePersonIdentity(member.userId);
  const started = await startPersonCheck(member.userId, 'go_live', back);
  if ('redirectUrl' in started) redirect(started.redirectUrl);
  redirect(started.problem === 'done' ? back : `${back}?id_problem=1`);
}
