'use server';

import { revalidatePath } from 'next/cache';
import { redirect } from 'next/navigation';
import { enquiryPageCopy as copy } from '@/copy/enquiry-page';
import type { RenterAnswers } from '@/domain/criteria/answers';
import { readTold, stillToAsk, toldQuestions } from '@/domain/enquiries/told';
import { invalid, type FormState } from '@/lib/forms';
import { irishToday } from '@/lib/format';
import { askFromPage, askToView, homePageFor, type PageAnswer } from '@/server/answering/page';
import { tellFromPage } from '@/server/answering/told';
import {
  askForAnotherTime,
  bookTime,
  canMakeItAfterAll,
  cantMakeIt,
  sayIfTheyCame,
} from '@/server/home-viewings/renter';
import { requestSignInCode } from '@/server/auth/sign-in';
import { currentUser } from '@/server/auth/member';
import { rememberKeepIntent } from '@/server/renter/person';
import { continueWithProvider } from '@/app/(auth)/sign-in/actions';
import { keepFromEnquiry, offerOnEnquiry, personOnEnquiry } from '@/server/renter/person-enquiry';
import { toRenterPage } from './back';

/**
 * The renter has said all there is to say: what they told us is kept for a signed-in person who
 * keeps their details, and anyone else is offered a profile, once.
 */
async function afterTelling(token: string): Promise<never> {
  const page = await homePageFor(token);
  if (page?.viewing?.standing.at !== 'asked') toRenterPage(token);
  const person = await personOnEnquiry(token, page);
  if (person) await keepFromEnquiry(person, page);
  const offers = stillToAsk(page.application.answers).length === 0 && !(await currentUser());
  toRenterPage(token, offers ? '?next=profile' : '');
}

/** Asked twice, the first stands. What their own profile holds fills what the enquiry left out. */
async function asksToView(token: string): Promise<void> {
  const page = await homePageFor(String(token));
  const person = page ? await personOnEnquiry(token, page) : null;
  await askToView(token, person && page ? offerOnEnquiry(person, page, irishToday()) : {});
}

/** "Ask to view", on their page. */
export async function askToViewAction(token: string): Promise<void> {
  await asksToView(token);
  await afterTelling(token);
}

/** "Ask to view", pressed in an email: the first thing it left out, answered, is the asking. */
export async function viewAndTellAction(
  token: string,
  question: string,
  formData: FormData,
): Promise<void> {
  await asksToView(token);
  await tellAction(token, question, formData);
}

/** A question answered in one tap. */
export async function tellAction(
  token: string,
  question: string,
  formData: FormData,
): Promise<void> {
  const told = readTold(question, String(formData.get('answer') ?? ''), irishToday());
  if (told) await tellFromPage(token, told.answers);
  await afterTelling(token);
}

/** "Your move", changed. */
export async function changeToldAction(
  token: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const told: RenterAnswers = {};
  for (const question of toldQuestions) {
    const read = readTold(question, String(formData.get(question) ?? ''), irishToday());
    if (read) Object.assign(told, read.answers);
  }
  await tellFromPage(token, told);
  revalidatePath(`/r/${token}`);
  return { attempt: Date.now() };
}

/** "Book 10:20am", or "Move to 11am". */
export async function bookAction(
  token: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  if (await bookTime(token, String(formData.get('time') ?? ''))) toRenterPage(token);
  revalidatePath(`/r/${token}`);
  return invalid({ form: copy.pick.gone }, {});
}

export async function cantMakeItAction(token: string): Promise<void> {
  await cantMakeIt(token);
  toRenterPage(token);
}

export async function canMakeItAction(token: string): Promise<void> {
  await canMakeItAfterAll(token);
  toRenterPage(token);
}

export async function saidCameAction(token: string, formData: FormData): Promise<void> {
  const came = formData.get('came');
  if (came === 'yes' || came === 'no') await sayIfTheyCame(token, came === 'yes');
  toRenterPage(token);
}

export async function anotherTimeAction(token: string): Promise<void> {
  await askForAnotherTime(token);
  toRenterPage(token);
}

/**
 * "Skip the questions next time?": a profile in one tap, with Google, Apple or the address they
 * enquired with. What they've told us is kept as they come back (`keep/route.ts`).
 */
export async function keepWithAction(
  token: string,
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const page = await homePageFor(token);
  if (!page) toRenterPage(token);
  await rememberKeepIntent(token);
  const next = `/r/${token}/keep`;
  const how = formData.get('provider');
  if (how !== 'email') {
    const to = new FormData();
    to.set('provider', String(how));
    to.set('next', next);
    const state = await continueWithProvider({}, to);
    return invalid({ form: Object.values(state.errors ?? {})[0] ?? copy.changeFailed }, {});
  }
  const sent = await requestSignInCode({
    email: page.application.email,
    attemptId: null,
    nextPath: next,
  });
  if (sent.sent || sent.reason === 'wait') redirect('/sign-in/code');
  return invalid({ form: copy.changeFailed }, {});
}

/** A question typed on a renter's own page, answered there and then or passed on. */
export async function askAction(token: string, question: string): Promise<PageAnswer> {
  const answer = await askFromPage(String(token), String(question));
  revalidatePath(`/r/${token}`);
  return answer;
}
