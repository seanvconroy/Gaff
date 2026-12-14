'use client';

import Link from 'next/link';
import { useActionState, useCallback, useEffect, useState, useTransition } from 'react';
import { signInCopy } from '@/copy/sign-in';
import type { GooglePrompt as PromptKind } from '@/domain/auth/google-prompt';
import type { SignInMethod, SignInProvider } from '@/domain/auth/methods';
import { emptyFormState } from '@/lib/forms';
import { Button } from '@/ui/Button';
import { FieldError, TextField } from '@/ui/Field';
import { Marked } from '@/ui/Marked';
import { authClient, canOfferPasskeyOnField, deviceCanKeepPasskey } from '../auth-client';
import {
  continueWithEmail,
  continueWithGooglePrompt,
  continueWithProvider,
  signInScreenOpened,
} from './actions';
import { GooglePrompt } from './GooglePrompt';
import { ProviderLogo } from './ProviderLogo';
import styles from './sign-in.module.css';

/**
 * UX-ME-1: counts the screen as opened once for this try at signing in. Refreshing the page, or
 * coming back to it with the back button, isn't a new opening, so it isn't counted again.
 */
function useScreenOpened(attempt: string): void {
  useEffect(() => {
    const [load] = performance.getEntriesByType('navigation') as PerformanceNavigationTiming[];
    const sameDocument = load ? new URL(load.name).pathname === window.location.pathname : false;
    if (sameDocument && load?.type !== 'navigate') return;
    void signInScreenOpened(attempt);
  }, [attempt]);
}

/**
 * UX-SI-5: a returning person with a passkey is offered it first, by the browser's own prompt on
 * the email field. Choosing it signs them in; ignoring it changes nothing, and the other methods
 * stay on the screen. Also notes whether this device can keep a passkey, for the offer after
 * sign-in (UX-SI-4): a yes or no in a cookie, nothing else.
 */
function usePasskeyOnField(returnTo: string, onSignedIn: () => void): void {
  useEffect(() => {
    let gone = false;
    void deviceCanKeepPasskey().then((can) => {
      document.cookie = `gaff_passkey_device=${can ? 1 : 0}; path=/; max-age=86400; samesite=lax`;
    });
    void (async () => {
      if (!(await canOfferPasskeyOnField())) return;
      const result = await authClient.signIn.passkey({ autoFill: true });
      if (gone || !result || result.error || !result.data) return;
      onSignedIn();
      window.location.assign(returnTo);
    })();
    return () => {
      gone = true;
    };
    // Once, when the screen opens: the browser keeps the offer on the field from then on.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
}

export function SignInScreen({
  attempt,
  next,
  providers,
  lastMethod,
  providerProblem,
  googlePrompt,
  invite = null,
}: {
  attempt: string;
  next: string | null;
  providers: SignInProvider[];
  lastMethod: SignInMethod | null;
  /** Google or Apple came back with a problem that wasn't the person cancelling, in words. */
  providerProblem: { provider: SignInProvider; words: string } | null;
  /** UX-SI-18: Google's own prompt, "Continue as …", or its stand-in. Null where there's none. */
  googlePrompt: { kind: PromptKind; clientId: string | null; nonce: string } | null;
  /** UX-AG-11: signing in to accept an invite: "Join {agency}", with the address filled in. */
  invite?: { agencyName: string; email: string } | null;
}) {
  // The try this screen opened with stays the same for as long as the screen is up.
  const [attemptId] = useState(attempt);
  const [emailState, emailAction, emailPending] = useActionState(continueWithEmail, emptyFormState);
  const [googleState, googleAction, googlePending] = useActionState(
    continueWithProvider,
    emptyFormState,
  );
  const [appleState, appleAction, applePending] = useActionState(
    continueWithProvider,
    emptyFormState,
  );
  const [passkeyPending, setPasskeyPending] = useState(false);
  // UX-SI-18: "Continue as …" on Google's prompt: the credential goes to the server to be read.
  const [promptPending, startPrompt] = useTransition();
  const signInFromPrompt = useCallback(
    (credential: string) =>
      startPrompt(async () => {
        await continueWithGooglePrompt({ credential, attempt: attemptId, next });
      }),
    [attemptId, next],
  );
  useScreenOpened(attemptId);

  const passkeyReturn = new URLSearchParams({ method: 'passkey', attempt: attemptId });
  if (next) passkeyReturn.set('next', next);
  usePasskeyOnField(`/sign-in/return?${passkeyReturn.toString()}`, () => setPasskeyPending(true));

  // States table, "Loading": the pressed button shows progress and the others are disabled.
  const busy = emailPending || googlePending || applePending || passkeyPending || promptPending;
  const provider = {
    google: { action: googleAction, pending: googlePending, error: googleState.errors?.google },
    apple: { action: appleAction, pending: applePending, error: appleState.errors?.apple },
  };
  // UX-SI-6: the method used last on this device is marked, on the method itself. A passkey is
  // offered on the email field, so the field carries its mark as it does an email code's.
  const lastUsed = lastMethod ? signInCopy.lastUsed(lastMethod) : undefined;
  const lastOnField = lastMethod === 'email_code' || lastMethod === 'passkey';
  const carried = (
    <>
      <input type="hidden" name="attempt" value={attemptId} />
      {next ? <input type="hidden" name="next" value={next} /> : null}
    </>
  );

  return (
    <div className={`${styles.screen} ${styles.signIn}`}>
      <h1 className="type-display-mobile">
        {invite ? signInCopy.joinTitle(invite.agencyName) : signInCopy.title}
      </h1>

      {/* The field first, then "or", then Google and Apple: one primary button, "Continue". */}
      <div className={styles.methods}>
        <form
          key={emailState.attempt ?? 'first'}
          action={emailAction}
          className={styles.email}
          noValidate
        >
          {carried}
          <Marked on="label" id="email-last-used" mark={lastOnField ? lastUsed : undefined}>
            <TextField
              name="email"
              label={signInCopy.emailLabel}
              type="email"
              // UX-SI-5: "webauthn" lets the browser offer a saved passkey on this field.
              autoComplete="username webauthn"
              inputMode="email"
              autoCapitalize="off"
              spellCheck={false}
              defaultValue={emailState.values?.email ?? invite?.email}
              error={emailState.errors?.email}
              aria-describedby={lastOnField ? 'email-last-used' : undefined}
            />
          </Marked>
          <Button type="submit" variant="primary" fullWidth disabled={busy}>
            {emailPending ? signInCopy.sending : signInCopy.continue}
          </Button>
        </form>

        {providers.length > 0 ? (
          <>
            <p className={styles.divider}>{signInCopy.or}</p>
            <div className={styles.providers}>
              {providers.map((name) => {
                const error =
                  provider[name].error ??
                  (providerProblem?.provider === name ? providerProblem.words : undefined);
                const marked = lastMethod === name;
                return (
                  <form key={name} action={provider[name].action} className={styles.actions}>
                    <input type="hidden" name="provider" value={name} />
                    {carried}
                    <Marked on="edge" id={`${name}-last-used`} mark={marked ? lastUsed : undefined}>
                      <Button
                        type="submit"
                        fullWidth
                        disabled={busy}
                        aria-describedby={
                          [marked ? `${name}-last-used` : '', error ? `${name}-error` : '']
                            .filter(Boolean)
                            .join(' ') || undefined
                        }
                      >
                        <ProviderLogo provider={name} />
                        {name === 'google' && promptPending
                          ? signInCopy.signingIn
                          : provider[name].pending
                            ? signInCopy.opening(name)
                            : signInCopy.continueWith(name)}
                      </Button>
                    </Marked>
                    {error ? <FieldError id={`${name}-error`}>{error}</FieldError> : null}
                  </form>
                );
              })}
            </div>
          </>
        ) : null}
      </div>

      {/* Q64: no sentence of agreement. The terms and the privacy notice, a press away. */}
      <nav className={styles.legal} aria-label={signInCopy.legal.label}>
        <Link href="/terms">{signInCopy.legal.terms}</Link>
        <Link href="/privacy">{signInCopy.legal.privacy}</Link>
      </nav>

      {googlePrompt ? (
        <GooglePrompt
          kind={googlePrompt.kind}
          clientId={googlePrompt.clientId}
          nonce={googlePrompt.nonce}
          onCredential={signInFromPrompt}
        />
      ) : null}
    </div>
  );
}
