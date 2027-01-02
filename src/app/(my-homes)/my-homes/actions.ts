'use server';

import { revalidatePath } from 'next/cache';
import { formValues, invalid, type FormState } from '@/lib/forms';
import { answerQuestion, closeQuestion } from '@/server/answering/answer';
import { requireMember } from '@/server/auth/member';
import { UserFacingError } from '@/server/errors';
import { confirmStillAvailable } from '@/server/lettings/freshness';
import { confirmMoney, moneyNotYet, moneyWentBack } from '@/server/leases/money';
import { markWhoCame } from '@/server/home-viewings/arrange';
import { sayWhichHome, setAnswering, setAnswersNewHomes } from '@/server/home-cards/cards';

/**
 * Does one thing on a card. Where the home has gone, or they no longer look after it, the
 * screen, read again, shows that.
 */
async function then(work: () => Promise<void>): Promise<void> {
  try {
    await work();
  } catch (error) {
    if (!(error instanceof UserFacingError)) throw error;
  }
  revalidatePath('/my-homes');
}

/** "Switch on", "Switch off" or "Not now" on a home's card. */
export async function answer(lettingId: string, formData: FormData): Promise<void> {
  const member = await requireMember();
  const to = formData.get('answering') === 'on' ? 'on' : 'off';
  await then(() => setAnswering(member, lettingId, to));
}

/** "Still available", for a home that's on Gaff. */
export async function stillAvailable(lettingId: string): Promise<void> {
  const member = await requireMember();
  await then(async () => {
    await confirmStillAvailable(member, lettingId);
  });
}

/** "Yes" or "No" to a question, which is then told to everyone who asks. */
export async function tap(questionId: string, formData: FormData): Promise<void> {
  const member = await requireMember();
  const said = formData.get('tap') === 'yes' ? 'yes' : 'no';
  await then(() => answerQuestion(member, questionId, { tap: said }));
}

/** A reply in their own words. */
export async function reply(
  questionId: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const member = await requireMember();
  const values = formValues(formData);
  try {
    await answerQuestion(member, questionId, { reply: values.reply ?? '' });
  } catch (error) {
    if (!(error instanceof UserFacingError)) throw error;
    return invalid({ reply: error.message }, values);
  }
  revalidatePath('/my-homes');
  return {};
}

/** "No reply needed", or "Done" once they've rung. */
export async function close(questionId: string): Promise<void> {
  const member = await requireMember();
  await then(() => closeQuestion(member, questionId));
}

/** Which home an enquiry is about: one of theirs, or another. */
export async function which(inboundEmailId: string, formData: FormData): Promise<void> {
  const member = await requireMember();
  const home = String(formData.get('home'));
  await then(() =>
    sayWhichHome(member, inboundEmailId, home === 'another' ? 'another' : { lettingId: home }),
  );
}

/** The offer to answer for every new home. */
export async function everyHome(formData: FormData): Promise<void> {
  const member = await requireMember();
  await then(() => setAnswersNewHomes(member, formData.get('every') === 'yes'));
}

/** Who came to a viewing that's over. */
export async function whoCame(
  lettingId: string,
  sessionId: string,
  formData: FormData,
): Promise<void> {
  const member = await requireMember();
  await then(() => markWhoCame(member, lettingId, sessionId, formData.getAll('came').map(String)));
}

/** "Yes, it's in", which opens the keys, or "Not yet", and we ask again tomorrow. */
export async function money(lettingId: string, leaseId: string, formData: FormData): Promise<void> {
  const member = await requireMember();
  await then(() =>
    formData.get('money') === 'in'
      ? confirmMoney(member, lettingId, leaseId)
      : moneyNotYet(member, lettingId, leaseId, null),
  );
}

/** It came to nothing, and whatever they had paid has gone back. */
export async function sentBack(lettingId: string): Promise<void> {
  const member = await requireMember();
  await then(() => moneyWentBack(member, lettingId));
}
