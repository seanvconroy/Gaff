import { randomUUID } from 'node:crypto';
import { eq } from 'drizzle-orm';
import { describe, expect, it, vi } from 'vitest';
import { googlePromptReader } from '@/adapters/sign-in/google-prompt';
import {
  sealStandInCredential,
  sealStandInPerson,
  standInPerson,
} from '@/adapters/sign-in/stand-in';
import { db } from '@/db/client';
import { accounts, users } from '@/db/schema';
import { auth } from '@/server/auth/auth';
import { waitingCode } from '@/server/auth/codes';
import { cookieNames } from '@/server/auth/cookies';
import {
  googlePromptNonce,
  newSignInAttempt,
  readSignInAttempt,
  signedSignInAttempt,
} from '@/server/auth/sign-in-steps';
import { queuedJobs } from './helpers';
import {
  codeEmailedTo,
  continueAsOnPrompt,
  continueWith,
  enterCode,
  signInByCode,
  whoIs,
} from './sign-in-helpers';

// The stand-in for Google is there only with the development tools on, locally and in tests.
vi.hoisted(() => {
  process.env.DEV_TOOLS = '1';
  process.env.GAFF_ENV = 'test';
});

/**
 * UX-SI-18 (ADR-0034): Google's own prompt on the sign-in screen. The real Better Auth runs
 * against the test database; the credential is the stand-in's, read as Google's would be. The
 * rules are the ones "Continue with Google" has (AU4, UX-SI-15), asked in the same place.
 */
const anEmail = (domain = 'gmail.com') => `${randomUUID()}@${domain}`;
const usersWith = (email: string) => db().select().from(users).where(eq(users.email, email));
const waysOf = (userId: string) => db().select().from(accounts).where(eq(accounts.userId, userId));
const sessionOf = async (cookie: string) =>
  (await auth().api.getSession({ headers: new Headers({ cookie }) }))?.session ?? null;
const accountEmails = async (userId: string, kind: string) =>
  (await queuedJobs('send_account_email')).filter(
    (job) => job.kind === kind && job.userId === userId,
  );
const aBrowser = () =>
  `${cookieNames.signInCode}=${randomUUID().replace(/-/g, '')}${'k'.repeat(11)}`;
const key = (cookie: string) => cookie.split('=')[1]!;

describe('UX-SI-18: “Continue as …” on Google’s prompt signs in as “Continue with Google” does', () => {
  it('makes a new person from an address Google hosts, and keeps nothing of Google’s but who it is', async () => {
    const email = anEmail();
    const person = standInPerson('google', { name: 'Orla Kelly', email });
    const { response, cookie, signedIn } = await continueAsOnPrompt(person);
    expect(signedIn).toBe(true);
    const [made] = await usersWith(email);
    expect(made).toMatchObject({ name: 'Orla Kelly', emailVerified: true });
    expect(response).toEqual({ result: 'signed_in', userId: made!.id });
    expect(await whoIs(cookie)).toMatchObject({ id: made!.id });
    // Q30: sign-in only. The credential itself is not kept, nor anything else Google sends.
    expect(await waysOf(made!.id)).toEqual([
      expect.objectContaining({
        providerId: 'google',
        accountId: person.id,
        accessToken: null,
        refreshToken: null,
        idToken: null,
        scope: null,
      }),
    ]);
    // BA-8: the session knows the way in it began with, as with the button.
    expect(await sessionOf(cookie)).toMatchObject({ signInMethod: 'google' });
    // A new person by a provider is news to nobody.
    expect(await accountEmails(made!.id, 'sign_in_changed')).toEqual([]);
  });

  it('signs in someone Google already signs in, by Google’s own ID for them, whichever way they came', async () => {
    const email = anEmail();
    const person = standInPerson('google', { name: 'Orla Kelly', email });
    // First by the button, through the stand-in's page; then by the prompt; then the button.
    const first = await continueWith(person);
    expect(first.signedIn).toBe(true);
    const [made] = await usersWith(email);
    const byPrompt = await continueAsOnPrompt(person);
    expect(byPrompt.response).toEqual({ result: 'signed_in', userId: made!.id });
    const again = await continueWith(person);
    expect(await whoIs(again.cookie)).toMatchObject({ id: made!.id });
    expect(await usersWith(email)).toHaveLength(1);
    expect(await waysOf(made!.id)).toHaveLength(1);
  });

  it('AU4: joins an address Google hosts to the person who has it, and tells them', async () => {
    const email = anEmail();
    const owner = await signInByCode(email);
    const person = standInPerson('google', { name: 'Orla Kelly', email });
    const { response } = await continueAsOnPrompt(person);
    expect(response).toEqual({ result: 'signed_in', userId: owner.userId });
    expect((await waysOf(owner.userId)).map((way) => way.providerId)).toEqual(['google']);
    expect(await accountEmails(owner.userId, 'sign_in_changed')).toEqual([
      expect.objectContaining({ change: 'added', method: 'google' }),
    ]);
  });

  it('UX-SI-15: for an address Google doesn’t host, asks the mailbox, and joins nobody until it says yes', async () => {
    const email = anEmail('work.test.gaff.ie');
    const owner = await signInByCode(email);
    const browser = aBrowser();
    const person = standInPerson('google', { name: 'Ann Byrne', email, notHosted: true });
    const { response, signedIn } = await continueAsOnPrompt(person, { cookie: browser });
    expect(response).toEqual({ result: 'refused', error: 'confirm_by_code' });
    expect(signedIn).toBe(false);
    expect(await waysOf(owner.userId)).toEqual([]);
    // The code went to the address, tied to this browser, carrying Google's account.
    expect(await waitingCode('sign_in', key(browser))).toMatchObject({
      subject: email,
      open: true,
      joining: { provider: { id: 'google', accountId: person.id, name: 'Ann Byrne' } },
    });
    const { code, text } = await codeEmailedTo(email);
    expect(text).toContain('When you do, Google is connected to your Gaff account');
    // Entering it signs them in as themselves and connects Google, in one step.
    const entered = await enterCode(code, browser);
    expect(entered.response).toMatchObject({
      result: 'correct',
      userId: owner.userId,
      method: 'google',
      found: 'google',
    });
    expect((await waysOf(owner.userId)).map((way) => way.providerId)).toEqual(['google']);
  });

  it('AU4: with no code to send, says to use an email code, and tells whoever has the address', async () => {
    const email = anEmail('work.test.gaff.ie');
    const owner = await signInByCode(email);
    const person = standInPerson('google', { name: 'Ann Byrne', email, notHosted: true });
    // A browser with no key of its own: a call that never came from the sign-in screen.
    const { response, signedIn } = await continueAsOnPrompt(person);
    expect(response).toEqual({ result: 'refused', error: 'account_not_linked' });
    expect(signedIn).toBe(false);
    expect(await waysOf(owner.userId)).toEqual([]);
    expect(await accountEmails(owner.userId, 'sign_in_refused')).toHaveLength(1);
  });

  it('AU4: never makes or joins anyone on an address Google hasn’t checked', async () => {
    const email = anEmail();
    const person = standInPerson('google', { name: 'Ann Byrne', email, unverified: true });
    const { response, signedIn } = await continueAsOnPrompt(person, { cookie: aBrowser() });
    expect(response).toEqual({ result: 'refused', error: 'email_not_verified' });
    expect(signedIn).toBe(false);
    expect(await usersWith(email)).toEqual([]);
  });
});

describe('UX-SI-18: a credential is good for the screen that asked for it, and nothing else', () => {
  const refused = { result: 'refused', error: 'credential_not_read' };

  it('reads as nobody when it was made for another try at signing in', async () => {
    const email = anEmail();
    const person = standInPerson('google', { name: 'Orla Kelly', email });
    const { response, signedIn } = await continueAsOnPrompt(person, {
      credential: sealStandInCredential(person, 'another-try'),
      nonce: 'this-try',
    });
    expect(response).toEqual(refused);
    expect(signedIn).toBe(false);
    expect(await usersWith(email)).toEqual([]);
  });

  it('reads as nobody once it is old, or if it isn’t a prompt’s credential at all', async () => {
    const email = anEmail();
    const person = standInPerson('google', { name: 'Orla Kelly', email });
    const old = sealStandInCredential(person, 'this-try', Date.now() - 6 * 60 * 1000);
    for (const credential of [
      old,
      // What the stand-in's page hands back for the button is not a prompt's credential.
      sealStandInPerson(person),
      'not-a-credential',
      'eyJhbGciOiJub25lIn0.eyJzdWIiOiIxIn0.',
    ]) {
      const { response } = await continueAsOnPrompt(person, { credential, nonce: 'this-try' });
      expect(response).toEqual(refused);
    }
    expect(await usersWith(email)).toEqual([]);
  });

  it('Google’s own reader refuses what Google didn’t sign, without asking anyone', async () => {
    const reader = googlePromptReader('gaff-client-id.apps.googleusercontent.com');
    expect(await reader.read('not-a-credential', 'this-try')).toBeNull();
    // Unsigned ("alg": "none"): never Google's.
    expect(await reader.read('eyJhbGciOiJub25lIn0.eyJzdWIiOiIxIn0.', 'this-try')).toBeNull();
    // A try with no nonce is no try.
    expect(await reader.read('eyJhbGciOiJub25lIn0.eyJzdWIiOiIxIn0.', '')).toBeNull();
  });

  it('makes each try a nonce of its own, which only the server can make', () => {
    const one = newSignInAttempt();
    const other = newSignInAttempt();
    expect(googlePromptNonce(one)).toMatch(/^[\w-]{43}$/);
    expect(googlePromptNonce(one)).toBe(googlePromptNonce(one));
    expect(googlePromptNonce(one)).not.toBe(googlePromptNonce(other));
    // Google never sees Gaff's own ID for the try.
    expect(one).not.toContain(googlePromptNonce(one)!);
    expect(googlePromptNonce(one)).not.toContain(one.split('.')[0]!);
    // A try nobody signed has none, whatever it claims.
    expect(googlePromptNonce(`${randomUUID()}.${Date.now() + 1000}.made-up`)).toBeNull();
    expect(
      googlePromptNonce(`${one.split('.')[0]}.${Date.now() + 9e6}.${one.split('.')[2]}`),
    ).toBeNull();
    expect(googlePromptNonce(null)).toBeNull();
    // A screen left open past the hour its try is counted for still has its nonce: the
    // credential's own date says how fresh it is.
    const old = signedSignInAttempt(randomUUID(), Date.now() - 2 * 60 * 60 * 1000);
    expect(readSignInAttempt(old)).toBeNull();
    expect(googlePromptNonce(old)).toMatch(/^[\w-]{43}$/);
  });
});
