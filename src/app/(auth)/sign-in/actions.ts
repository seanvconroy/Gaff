'use server';

import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { z } from 'zod';
import { signInCopy } from '@/copy/sign-in';
import { CODE_LENGTH, secondsUntilResend } from '@/domain/auth/codes';
import { GOOGLE_CREDENTIAL_MAX } from '@/domain/auth/google-prompt';
import {
  signInProviderSchema,
  type SignInMethod,
  type SignInProvider,
} from '@/domain/auth/methods';
import { safeNextPath } from '@/domain/auth/next-path';
import { env } from '@/lib/env';
import { invalid, type FormState } from '@/lib/forms';
import { auth, signInProviderModes } from '@/server/auth/auth';
import { refusal } from '@/server/auth/limits';
import { currentUser } from '@/server/auth/member';
import {
  finishSignIn,
  keepBrowserKey,
  requestSignInCode,
  resendSignInCode,
  signInWithGooglePrompt,
} from '@/server/auth/sign-in';
import {
  noteSignInMethodChosen,
  noteSignInScreenOpened,
  readSignInAttempt,
  signedSignInAttempt,
} from '@/server/auth/sign-in-steps';

const emailSchema = z.object({ email: z.email(signInCopy.errors.emailInvalid).max(254) });

/**
 * Where Google and Apple come back to once the person is signed in: /sign-in/return finishes
 * the job. The try's ID travels signed, so the route can trust it.
 */
function returnPath(
  method: SignInMethod,
  attemptId: string | null,
  nextPath: string | null,
): string {
  const query = new URLSearchParams({ method });
  if (attemptId) query.set('attempt', signedSignInAttempt(attemptId));
  const next = safeNextPath(nextPath);
  if (next) query.set('next', next);
  return `/sign-in/return?${query.toString()}`;
}

/** UX-ME-1: the sign-in screen was opened. Counted once for each try the server made. */
export async function signInScreenOpened(attempt: string): Promise<void> {
  await noteSignInScreenOpened(readSignInAttempt(attempt));
}

/** UX-SI-2: "Continue" with an email address sends a six-digit code and moves to the code screen. */
export async function continueWithEmail(_state: FormState, formData: FormData): Promise<FormState> {
  const typed = String(formData.get('email') ?? '');
  const parsed = emailSchema.safeParse({ email: typed.trim() });
  if (!parsed.success) return invalid({ email: parsed.error.issues[0]!.message }, { email: typed });

  const attemptId = readSignInAttempt(formData.get('attempt'));
  await noteSignInMethodChosen(attemptId, 'email_code');
  const result = await requestSignInCode({
    email: parsed.data.email,
    attemptId,
    nextPath: safeNextPath(formData.get('next')),
  });
  // A code that went to this browser a moment ago still stands: on to the code screen.
  if (result.sent || result.reason === 'wait') redirect('/sign-in/code');
  return invalid(
    {
      email:
        result.reason === 'slow_down'
          ? signInCopy.errors.slowDown(result.retryAfterSeconds)
          : result.reason === 'too_many'
            ? signInCopy.errors.tooMany
            : signInCopy.errors.notSent,
    },
    { email: typed },
  );
}

/** UX-SI-1: "Continue with Google" or "Continue with Apple": off to the provider, or its stand-in. */
export async function continueWithProvider(
  _state: FormState,
  formData: FormData,
): Promise<FormState> {
  const provider = signInProviderSchema.safeParse(formData.get('provider'));
  if (!provider.success || signInProviderModes()[provider.data] === 'off') redirect('/sign-in');
  const attemptId = readSignInAttempt(formData.get('attempt'));
  const next = safeNextPath(formData.get('next'));
  await noteSignInMethodChosen(attemptId, provider.data);
  // UX-SI-15: if the provider can't vouch for the address, a code goes to it as the provider
  // comes back, tied to this browser. So the browser has its key before it leaves.
  await keepBrowserKey();

  const back = new URLSearchParams({ from: provider.data });
  if (attemptId) back.set('attempt', signedSignInAttempt(attemptId));
  if (next) back.set('next', next);
  let started: { url?: string | undefined };
  try {
    started = await auth().api.signInSocial({
      body: {
        provider: provider.data,
        callbackURL: returnPath(provider.data, attemptId, next),
        errorCallbackURL: `/sign-in/back?${back.toString()}`,
        disableRedirect: true,
      },
      headers: await headers(),
    });
  } catch (error) {
    // AU12: too many tries from here: said plainly, with when to try again.
    const limited = refusal(error);
    if (!limited) throw error;
    return invalid({ [provider.data]: signInCopy.errors.slowDown(limited.retryAfterSeconds) }, {});
  }
  if (!started.url) return providerFailed(provider.data);
  redirect(started.url);
}

const promptSchema = z.object({
  credential: z.string().min(1).max(GOOGLE_CREDENTIAL_MAX),
  attempt: z.string().max(200),
  next: z.string().max(2000).nullable(),
});

/**
 * UX-SI-18: "Continue as …" was pressed on Google's own prompt, and the browser handed the
 * sign-in screen Google's credential. Whatever it comes to, the answer is somewhere to go:
 * on, signed in; to the code screen, if Google can't vouch for the address (UX-SI-15); or back
 * to the sign-in screen, which says what went wrong in the words it uses for the button.
 */
export async function continueWithGooglePrompt(input: {
  credential: string;
  attempt: string;
  next: string | null;
}): Promise<never> {
  const parsed = promptSchema.safeParse(input);
  const offered = signInProviderModes().google !== 'off' && env().GOOGLE_SIGN_IN_PROMPT === 'on';
  if (!parsed.success || !offered) redirect('/sign-in');
  const next = safeNextPath(parsed.data.next);
  // The prompt signs people in. Someone already signed in connects Google from "How you sign
  // in", where they confirm it's them first (UX-SI-10).
  if (await currentUser()) redirect(next ?? '/');
  const outcome = await signInWithGooglePrompt({
    credential: parsed.data.credential,
    attempt: parsed.data.attempt,
    nextPath: next,
  });
  if (outcome.result === 'signed_in') redirect(outcome.path);
  if (outcome.result === 'code_sent') redirect('/sign-in/code');
  const back = new URLSearchParams();
  if (outcome.result === 'refused') {
    back.set('from', 'google');
    back.set('error', outcome.error.slice(0, 64));
    if (outcome.wait) back.set('wait', String(outcome.wait));
  }
  if (next) back.set('next', next);
  const query = back.toString();
  redirect(query ? `/sign-in?${query}` : '/sign-in');
}

function providerFailed(provider: SignInProvider): FormState {
  return invalid({ [provider]: signInCopy.errors.provider(provider) }, {});
}

/** Gaff's own code endpoint, with the limiter's refusal turned into an answer of its own. */
async function tryTheCode(code: string) {
  try {
    return await auth().api.signInWithCode({ body: { code }, headers: await headers() });
  } catch (error) {
    const limited = refusal(error);
    if (!limited) throw error;
    return { result: 'slow_down' as const, wait: limited.retryAfterSeconds };
  }
}

/** What the code screen knows after a try, or after asking for a new code. */
export interface CodeState {
  status: 'waiting' | 'wrong' | 'expired' | 'resent' | 'not_sent' | 'too_many' | 'slow_down';
  /** AU12: with `slow_down`, the seconds until they may try again. */
  wait?: number;
  /** Seconds until "Send a new code" unlocks, counted from when this state was made. */
  resendIn: number;
  /** Changes with every answer, so the screen can clear the input and restart its countdown. */
  stamp: number;
}

/** UX-SI-2: one try at the code. The right one signs the person in and goes on. */
export async function checkSignInCode(state: CodeState, formData: FormData): Promise<CodeState> {
  const code = String(formData.get('code') ?? '').replace(/\D/g, '');
  // A stray Enter on a half-typed code isn't a try: nothing is counted against the code.
  if (code.length !== CODE_LENGTH) return state;
  const result = await tryTheCode(code);
  const waited = Math.ceil((Date.now() - state.stamp) / 1000);
  if (result.result === 'slow_down') {
    return {
      status: 'slow_down',
      wait: result.wait,
      resendIn: Math.max(0, state.resendIn - waited),
      stamp: Date.now(),
    };
  }
  if (result.result === 'correct') {
    redirect(
      await finishSignIn({
        userId: result.userId,
        method: result.method,
        attemptId: result.attemptId,
        nextPath: result.nextPath,
        found: result.found,
      }),
    );
  }
  return {
    status: result.result === 'wrong' ? 'wrong' : 'expired',
    resendIn: Math.max(0, state.resendIn - waited),
    stamp: Date.now(),
  };
}

/** UX-SI-2: "Send a new code", once 30 seconds have passed since the last one. */
export async function sendNewSignInCode(state: CodeState): Promise<CodeState> {
  const now = new Date();
  const result = await resendSignInCode();
  if (!result.sent && result.reason === 'nothing') redirect('/sign-in');
  if (result.sent) return { status: 'resent', resendIn: secondsUntilResend(now, now), stamp: +now };
  if (result.reason === 'wait') {
    return { ...state, resendIn: secondsUntilResend(result.sentAt, now), stamp: +now };
  }
  if (result.reason === 'slow_down') {
    return { status: 'slow_down', wait: result.retryAfterSeconds, resendIn: 0, stamp: +now };
  }
  return { status: result.reason, resendIn: 0, stamp: +now };
}
