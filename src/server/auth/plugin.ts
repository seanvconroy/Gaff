import type { BetterAuthPlugin, GenericEndpointContext } from 'better-auth';
import { APIError, createAuthEndpoint, getSessionFromCtx } from 'better-auth/api';
import { setSessionCookie } from 'better-auth/cookies';
import { revokeUnprovenAccountAccess } from 'better-auth/db';
import { handleOAuthUserInfo } from 'better-auth/oauth2';
import { and, eq, or } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '@/db/client';
import { accounts } from '@/db/schema';
import { sensitiveActionSchema } from '@/domain/auth/confirm';
import { GOOGLE_CREDENTIAL_MAX } from '@/domain/auth/google-prompt';
import { foundAccount, methodChosen, type Joined, type Joining } from '@/domain/auth/joining';
import { GOOGLE_PROMPT_PATH, type SignInMethod } from '@/domain/auth/methods';
import type { GooglePromptReader, ProviderPerson } from '@/ports/sign-in-providers';
import { openCodeLink, tryCode, type UsedCode } from './codes';
import { grantConfirmation } from './confirm';
import { cookieLifetimes, cookieNames, cookieOptions } from './cookies';
import { rememberMadeByProvider } from './made-by-provider';

type User = NonNullable<
  Awaited<ReturnType<GenericEndpointContext['context']['internalAdapter']['findUserById']>>
>;

const couldNotSignIn = () =>
  new APIError('INTERNAL_SERVER_ERROR', { message: 'Could not sign in' });

/**
 * UX-SI-8: the person whose email has just been proven, by a code typed or by the email's
 * button. New and returning people take the same path: if nobody has that email, a person is
 * created. Nobody is told "no account found".
 *
 * An existing row whose email was never proven (a provider said "not verified") carries no
 * proof that anything attached to it belongs to this mailbox's owner, so its other sign-in
 * methods and sessions are dropped before the owner is let in. `existed` is whether there was an
 * account here already that was really theirs.
 */
async function personWithEmail(
  ctx: GenericEndpointContext,
  email: string,
  name: string,
): Promise<{ user: User; existed: boolean }> {
  const adapter = ctx.context.internalAdapter;
  const found = (await adapter.findUserByEmail(email))?.user ?? null;
  if (!found) {
    const made = await adapter.createUser(
      { email, emailVerified: true, name },
      { method: 'email-otp' },
    );
    if (!made) throw couldNotSignIn();
    return { user: made, existed: false };
  }
  if (found.emailVerified) return { user: found, existed: true };
  const taken = await revokeUnprovenAccountAccess(ctx, found.id);
  if (!taken) throw couldNotSignIn();
  return { user: taken, existed: false };
}

/** Starts the session. Its hook notes the proof that made it: a code by email. */
async function startSession(ctx: GenericEndpointContext, user: User): Promise<void> {
  const session = await ctx.context.internalAdapter.createSession(user.id);
  if (!session) throw couldNotSignIn();
  await setSessionCookie(ctx, { session, user });
}

/**
 * UX-SI-15: connects the Google or Apple account that couldn't vouch for this address, now that
 * the mailbox has said yes. Never one that is someone else's way in already, and never a second
 * account of a provider the person already has: those are left as they are.
 */
async function joinProvider(
  ctx: GenericEndpointContext,
  user: User,
  provider: NonNullable<Joining['provider']>,
  existed: boolean,
): Promise<boolean> {
  const held = await db()
    .select({ userId: accounts.userId, accountId: accounts.accountId })
    .from(accounts)
    .where(
      and(
        eq(accounts.providerId, provider.id),
        or(eq(accounts.accountId, provider.accountId), eq(accounts.userId, user.id)),
      ),
    );
  if (held.length > 0) {
    return held.some((row) => row.userId === user.id && row.accountId === provider.accountId);
  }
  // Someone made in this sign-in: the provider was there from the start, which is no change.
  if (!existed) rememberMadeByProvider(user.id);
  const linked = await ctx.context.internalAdapter.linkAccount({
    providerId: provider.id,
    accountId: provider.accountId,
    userId: user.id,
  });
  return Boolean(linked);
}

/** What the right code came to. */
interface CodeSignIn {
  userId: string;
  /** The method the person chose, for the funnel and "You used … last time". */
  method: SignInMethod;
  /** What was joined to an account that was already there: "We've found your account". */
  found: Joined | null;
  attemptId: string | null;
  nextPath: string | null;
}

/**
 * One person, however they sign in (ADR-0033). The right code, in the browser that asked for it,
 * signs in whoever has the address, or makes a person. If the code carries a Google or Apple
 * account that couldn't vouch for the address, that is joined to them.
 */
async function signInWith(ctx: GenericEndpointContext, used: UsedCode): Promise<CodeSignIn> {
  const provider = used.joining?.provider ?? null;
  const { user, existed } = await personWithEmail(ctx, used.subject, provider?.name ?? '');
  const joined: Joined | null =
    provider && (await joinProvider(ctx, user, provider, existed)) ? provider.id : null;
  await startSession(ctx, user);
  return {
    userId: user.id,
    method: methodChosen('email_code', joined),
    found: foundAccount({ existed, joined }),
    attemptId: used.attemptId,
    nextPath: used.nextPath,
  };
}

/** What Google's prompt came to: signed in, or why not, as a code the screen puts into words. */
export type PromptSignIn =
  { result: 'signed_in'; userId: string } | { result: 'refused'; error: string };

/** The answer for a credential that names nobody. The screen says "We couldn't sign you in". */
export const PROMPT_NOT_READ = 'credential_not_read';

/** The code in a refusal the sign-in library threw: the joining rule's answer (./identity). */
function refusalCode(error: unknown): string | null {
  const code = (error as { body?: { code?: unknown } } | null)?.body?.code;
  return typeof code === 'string' && code ? code : null;
}

/**
 * UX-SI-18 (ADR-0034): the person Google's prompt named, signed in by the sign-in library's own
 * step for a provider's person. It is the step "Continue with Google" ends in, so the rules are
 * the same ones, and are asked in the same place (./identity): someone Google already signs in
 * is signed in; an address Google hosts joins its owner or makes a person; any other address is
 * sent a code first, and nobody is joined before the mailbox says yes.
 *
 * The profile is given as Google's own token names its parts, which is what the rule reads.
 */
async function signInGooglePerson(
  ctx: GenericEndpointContext,
  person: ProviderPerson,
): Promise<PromptSignIn> {
  let outcome: Awaited<ReturnType<typeof handleOAuthUserInfo>>;
  try {
    outcome = await handleOAuthUserInfo(ctx, {
      userInfo: {
        id: person.id,
        email: person.email,
        emailVerified: person.emailVerified,
        name: person.name,
      },
      // Q30: who it is, and nothing else. No token of Google's is passed on to be kept.
      account: { providerId: 'google', accountId: person.id },
      source: {
        method: 'oauth',
        oauth: {
          providerId: 'google',
          profile: {
            sub: person.id,
            email: person.email,
            email_verified: person.emailVerified,
            name: person.name,
            ...(person.hostedDomain ? { hd: person.hostedDomain } : {}),
          },
        },
      },
    });
  } catch (error) {
    const code = refusalCode(error);
    if (!code) throw error;
    return { result: 'refused', error: code };
  }
  if (outcome.error !== null || !outcome.data) {
    // The library's own words for it ("account not linked"), as its callback writes them.
    return { result: 'refused', error: String(outcome.error).split(' ').join('_') };
  }
  await setSessionCookie(ctx, outcome.data);
  return { result: 'signed_in', userId: outcome.data.user.id };
}

/**
 * Gaff's own sign-in endpoints, on Better Auth (ADR-0015). Each proves who is signing in before
 * it creates a session: the code or the button's token, with the key in the asking browser's
 * cookie, or the credential Google's prompt handed over. The screens call them from the server
 * (`auth().api.signInWithCode`, `auth().api.signInWithCodeLink`,
 * `auth().api.signInWithGooglePrompt`); over HTTP they answer "not found" (AU12, ADR-0019), and
 * every call is counted against the limits by network address (src/server/auth/limits.ts).
 */
export const gaffSignIn = (options: { googlePrompt: GooglePromptReader | null }) =>
  ({
    id: 'gaff-sign-in',
    endpoints: {
      /** UX-SI-2: one try at the six-digit code, in the browser that asked for it. */
      signInWithCode: createAuthEndpoint(
        '/gaff/sign-in/code',
        { method: 'POST', body: z.object({ code: z.string().max(32) }), requireHeaders: true },
        async (ctx) => {
          const tried = await tryCode({
            purpose: 'sign_in',
            browserKey: ctx.getCookie(cookieNames.signInCode),
            code: ctx.body.code,
          });
          if (tried.result !== 'correct') return ctx.json({ result: tried.result });
          return ctx.json({ result: 'correct' as const, ...(await signInWith(ctx, tried)) });
        },
      ),
      /**
       * UX-SI-3: the email's button. In the browser that asked, it signs the person in. Anywhere
       * else it gives back the code to show, and nobody is signed in there.
       */
      signInWithCodeLink: createAuthEndpoint(
        '/gaff/sign-in/link',
        { method: 'POST', body: z.object({ token: z.string().max(64) }), requireHeaders: true },
        async (ctx) => {
          const opened = await openCodeLink({
            purpose: 'sign_in',
            token: ctx.body.token,
            browserKey: ctx.getCookie(cookieNames.signInCode),
          });
          if (opened.where !== 'here') return ctx.json(opened);
          return ctx.json({ where: 'here' as const, ...(await signInWith(ctx, opened)) });
        },
      ),
      /**
       * UX-SI-18: Google's prompt on the sign-in screen. The credential is read for this try's
       * nonce, and whoever it names is signed in by the rules of "Continue with Google".
       */
      signInWithGooglePrompt: createAuthEndpoint(
        GOOGLE_PROMPT_PATH,
        {
          method: 'POST',
          body: z.object({
            credential: z.string().min(1).max(GOOGLE_CREDENTIAL_MAX),
            nonce: z.string().min(1).max(128),
          }),
          requireHeaders: true,
        },
        async (ctx): Promise<PromptSignIn> => {
          const reader = options.googlePrompt;
          if (!reader) return ctx.json({ result: 'refused', error: 'provider_not_offered' });
          const person = await reader.read(ctx.body.credential, ctx.body.nonce).catch(() => null);
          if (!person) return ctx.json({ result: 'refused', error: PROMPT_NOT_READ });
          return ctx.json(await signInGooglePerson(ctx, person));
        },
      ),
    },
  }) satisfies BetterAuthPlugin;

/** The header the "Confirm it's you" sheet sends with a passkey, naming the action. */
export const CONFIRM_HEADER = 'x-gaff-confirm';

/**
 * UX-SI-10: a passkey used to confirm it's you, not to sign in. The passkey plugin has checked
 * the passkey; this runs before it starts a session. It only counts if the passkey belongs to
 * the person already signed in: then a confirmation is written for the named action and its
 * grant goes in this browser's cookie. Anyone else's passkey is refused, so confirming can
 * never switch who is signed in.
 */
export async function confirmWithPasskey(
  ctx: GenericEndpointContext,
  credentialId: string,
): Promise<void> {
  const header = ctx.headers?.get(CONFIRM_HEADER);
  if (!header) return;
  const action = sensitiveActionSchema.safeParse(header);
  const session = await getSessionFromCtx(ctx);
  const passkey = await ctx.context.adapter.findOne<{ userId: string }>({
    model: 'passkey',
    where: [{ field: 'credentialID', value: credentialId }],
  });
  if (!action.success || !session || !passkey || passkey.userId !== session.user.id) {
    throw new APIError('UNAUTHORIZED', { message: 'Not confirmed' });
  }
  const grant = await grantConfirmation(session.user.id, action.data, 'passkey');
  ctx.setCookie(cookieNames.confirmed, grant, cookieOptions(cookieLifetimes.confirmed));
  // The passkey plugin now starts a fresh session for the same person; the old one is ended.
  await ctx.context.internalAdapter.deleteSession(session.session.token);
}
