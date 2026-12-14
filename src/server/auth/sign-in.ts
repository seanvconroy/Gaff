import { randomBytes } from 'node:crypto';
import { cookies, headers } from 'next/headers';
import { signInCodeEmail, type CodeAdds } from '@/copy/sign-in';
import type { Joined, Joining } from '@/domain/auth/joining';
import type { SignInMethod } from '@/domain/auth/methods';
import { safeNextPath } from '@/domain/auth/next-path';
import { OFFER_WAITING, passkeyMemoryFrom, shouldOfferPasskey } from '@/domain/auth/passkey-offer';
import { auth } from './auth';
import {
  browserKeyFrom,
  noteWhereNext,
  sendCode,
  SIGN_IN_LINK_PATH,
  waitingCode,
  type SendCodeResult,
  type WaitingCode,
} from './codes';
import { startRentingIfArriving } from '@/server/accounts/contexts';
import { acceptInvitesFor } from '@/server/accounts/invites';
import { cookieLifetimes, cookieNames, cookieOptions, readableCookieOptions } from './cookies';
import { CONFIRM_BY_CODE } from './identity';
import { limitFromAddress, refusal, type Limited } from './limits';
import {
  googlePromptNonce,
  noteSignInMethodChosen,
  noteSignedIn,
  readSignInAttempt,
} from './sign-in-steps';

/**
 * UX-SI-2: the email path of sign-in, for the screens. These read and set the cookie that ties a
 * code to the browser that asked for it; the store itself is ./codes.
 */

/**
 * The last step of every way of signing in, once the person is signed in: a code, the email's
 * button, Google, Apple or a passkey. It records the end of the sign-in funnel for that try
 * (UX-ME-1), remembers the method on this device (UX-SI-6), notes that the passkey offer is
 * waiting if this device should see it (UX-SI-4), and says where to go next: `next` if it's a
 * path on this site, else `/` (UX-SI-8). `/` sends a person who hasn't set up yet to first run.
 */
export async function finishSignIn(input: {
  userId: string;
  method: SignInMethod;
  /** The try's ID, already checked: from a code's row, or a signed ID the browser carried. */
  attemptId: string | null;
  nextPath: string | null;
  /**
   * UX-SI-15: Google or Apple was joined to an account that was already there. One screen says
   * so, "We've found your account", before going on.
   */
  found?: Joined | null;
}): Promise<string> {
  // A passkey is chosen and used in one step, on the email field.
  if (input.method === 'passkey') await noteSignInMethodChosen(input.attemptId, input.method);
  await noteSignedIn(input.attemptId, { id: input.userId }, input.method);
  // UX-AG-5: someone a founder invited joins their agency here, with no questions.
  await acceptInvitesFor(input.userId);
  // UX-AC-6: someone on their way to Saved or Enquiries is renting: they aren't asked.
  await startRentingIfArriving(input.userId, safeNextPath(input.nextPath));
  const jar = await cookies();
  jar.set(cookieNames.lastMethod, input.method, cookieOptions(cookieLifetimes.lastMethod));
  jar.delete(cookieNames.signInCode);
  // UX-SI-4 (Q65): the passkey offer has no screen of its own. If it's due, the device is told
  // it is waiting, and the sheet opens over the page the person lands on.
  const offer = shouldOfferPasskey({
    method: input.method,
    deviceCan: jar.get(cookieNames.passkeyDevice)?.value === '1',
    remembered: passkeyMemoryFrom(jar.get(cookieNames.passkey)?.value),
  });
  if (offer) {
    jar.set(
      cookieNames.passkeyOffer,
      OFFER_WAITING,
      readableCookieOptions(cookieLifetimes.passkeyOffer),
    );
  } else {
    jar.delete(cookieNames.passkeyOffer);
  }
  if (input.found) return foundPath(input.found, input.nextPath);
  return afterSignIn(input.nextPath);
}

/** "We've found your account": what was joined, and where they were going. */
export function foundPath(found: Joined, nextPath: string | null): string {
  const query = new URLSearchParams({ joined: found });
  const next = safeNextPath(nextPath);
  if (next) query.set('next', next);
  return `/sign-in/found?${query.toString()}`;
}

/** Where a signed-in person goes on to: where they were going, if it's a path on this site. */
export function afterSignIn(nextPath: string | null): string {
  return safeNextPath(nextPath) ?? '/';
}

export { SIGN_IN_LINK_PATH };

/** AU12: too many codes asked for from this network address: when to try again. */
export type SlowDown = { sent: false; reason: 'slow_down' } & Pick<Limited, 'retryAfterSeconds'>;

/**
 * UX-SI-15: gives this browser the random key a sign-in code is tied to, if it has none, before
 * it leaves for Google or Apple. A code sent as the provider comes back then works here only.
 */
export async function keepBrowserKey(): Promise<string> {
  const jar = await cookies();
  const key =
    browserKeyFrom(jar.get(cookieNames.signInCode)?.value) ?? randomBytes(32).toString('base64url');
  jar.set(cookieNames.signInCode, key, cookieOptions(cookieLifetimes.code));
  return key;
}

/** What pressing "Continue as …" on Google's prompt came to, for the sign-in screen. */
export type GooglePromptOutcome =
  /** Signed in: where to go on to. */
  | { result: 'signed_in'; path: string }
  /** UX-SI-15: Google can't vouch for the address. A code is on its way to it. */
  | { result: 'code_sent' }
  /** Not signed in, with the code the sign-in screen puts into words. */
  | { result: 'refused'; error: string; wait?: number }
  /** The try isn't one the server signed: open the screen again. */
  | { result: 'start_again' };

/**
 * UX-SI-18 (ADR-0034): the person pressed "Continue as …" on Google's prompt, and the browser
 * handed the sign-in screen Google's credential. It is read for this try's nonce, and whoever
 * it names is signed in as "Continue with Google" would sign them in: the same joining rule,
 * the same limits, the same funnel steps and the same last step.
 *
 * UX-SI-15: if Google can't vouch for the address, the code goes to it as it does when Google's
 * own page comes back, tied to this browser. The browser gets its key here, in the one request,
 * so the sign-in library is shown it alongside the cookies the browser sent.
 */
export async function signInWithGooglePrompt(input: {
  credential: string;
  /** The try's signed ID, as the sign-in screen carried it. */
  attempt: unknown;
  nextPath: string | null;
}): Promise<GooglePromptOutcome> {
  // A try that has run out isn't counted in the funnel; its screen can still sign someone in.
  const attemptId = readSignInAttempt(input.attempt);
  const nonce = googlePromptNonce(input.attempt);
  if (!nonce) return { result: 'start_again' };
  await noteSignInMethodChosen(attemptId, 'google');

  const browserKey = await keepBrowserKey();
  const sent = new Headers(await headers());
  const cookie = `${cookieNames.signInCode}=${browserKey}`;
  if (!sent.get('cookie')?.includes(cookie)) {
    sent.set('cookie', [sent.get('cookie'), cookie].filter(Boolean).join('; '));
  }

  let outcome: Awaited<ReturnType<ReturnType<typeof auth>['api']['signInWithGooglePrompt']>>;
  try {
    outcome = await auth().api.signInWithGooglePrompt({
      body: { credential: input.credential, nonce },
      headers: sent,
    });
  } catch (error) {
    // AU12: too many tries from here: said plainly, with when to try again.
    const limited = refusal(error);
    if (!limited) throw error;
    return { result: 'refused', error: 'slow_down', wait: limited.retryAfterSeconds };
  }
  if (outcome.result === 'signed_in') {
    const path = await finishSignIn({
      userId: outcome.userId,
      method: 'google',
      attemptId,
      nextPath: input.nextPath,
    });
    return { result: 'signed_in', path };
  }
  if (outcome.error !== CONFIRM_BY_CODE) return { result: 'refused', error: outcome.error };
  // The code was sent before where they were going was known to it.
  await noteWhereNext(browserKey, { attemptId, nextPath: safeNextPath(input.nextPath) });
  return { result: 'code_sent' };
}

/** What the email says the code adds to the account, if it adds anything. */
function addsOf(joining: Joining | null): CodeAdds | null {
  return joining ? { provider: joining.provider.id } : null;
}

async function send(input: {
  email: string;
  attemptId: string | null;
  nextPath: string | null;
  joining?: Joining | null;
}): Promise<SendCodeResult | SlowDown> {
  // AU12: counted by network address, before the code store's own limits for the address.
  const limited = await limitFromAddress('send_code', await headers());
  if (limited) {
    return { sent: false, reason: 'slow_down', retryAfterSeconds: limited.retryAfterSeconds };
  }
  const jar = await cookies();
  const result = await sendCode({
    purpose: 'sign_in',
    subject: input.email,
    to: input.email,
    browserKey: jar.get(cookieNames.signInCode)?.value ?? null,
    compose: (code, link) => signInCodeEmail(code, link, addsOf(input.joining ?? null)),
    linkPath: SIGN_IN_LINK_PATH,
    joining: input.joining ?? null,
    attemptId: input.attemptId,
    nextPath: input.nextPath,
  });
  if ('browserKey' in result) {
    jar.set(cookieNames.signInCode, result.browserKey, cookieOptions(cookieLifetimes.code));
  }
  return result;
}

/** Sends a sign-in code to this address, and ties it to this browser. */
export function requestSignInCode(input: {
  email: string;
  attemptId: string | null;
  nextPath: string | null;
}): Promise<SendCodeResult | SlowDown> {
  return send({ ...input, email: input.email.trim().toLowerCase() });
}

/** The code this browser is waiting on, for the screen that takes it. */
export async function currentSignInCode(): Promise<WaitingCode | null> {
  const jar = await cookies();
  return waitingCode('sign_in', jar.get(cookieNames.signInCode)?.value ?? null);
}

/** "Send a new code": another code to the same address, for this browser. */
export async function resendSignInCode(): Promise<
  SendCodeResult | SlowDown | { sent: false; reason: 'nothing' }
> {
  const waiting = await currentSignInCode();
  if (!waiting) return { sent: false, reason: 'nothing' };
  return send({
    email: waiting.subject,
    attemptId: waiting.attemptId,
    nextPath: waiting.nextPath,
    joining: waiting.joining,
  });
}
