'use client';

import { useEffect, useRef, useState, type FormEvent } from 'react';
import { GOOGLE_PROMPT_SCRIPT, type GooglePrompt as PromptKind } from '@/domain/auth/google-prompt';
import { Button } from '@/ui/Button';
import { ChoiceGroup, TextField } from '@/ui/Field';
import styles from './sign-in.module.css';

/**
 * UX-SI-18 (ADR-0034): Google's own prompt on the sign-in screen. The browser draws it, at the
 * top corner of a laptop's screen or the foot of a phone's: "Sign in to Gaff with google.com",
 * the person's Google account, and "Continue as …". Nothing here draws anything. Pressing it
 * hands this screen a credential, which goes to the server to be read.
 *
 * Google's script is loaded here and nowhere else. Nobody is signed in without pressing
 * (`auto_select` is off), and the prompt goes when the screen does.
 */

/** The part of Google's sign-in script this screen uses. */
interface GoogleIdentity {
  initialize(options: {
    client_id: string;
    nonce: string;
    callback: (answer: { credential?: string }) => void;
    auto_select: boolean;
    cancel_on_tap_outside: boolean;
    context: 'signin';
    itp_support: boolean;
    use_fedcm_for_prompt: boolean;
  }): void;
  prompt(): void;
  cancel(): void;
}

const identityOf = () =>
  (window as unknown as { google?: { accounts?: { id?: GoogleIdentity } } }).google?.accounts?.id ??
  null;

let loading: Promise<GoogleIdentity | null> | undefined;

/** Google's sign-in script, asked for once however often the screen is drawn. */
function googleIdentity(): Promise<GoogleIdentity | null> {
  loading ??= new Promise((resolve) => {
    const ready = identityOf();
    if (ready) return resolve(ready);
    const script = document.createElement('script');
    script.src = GOOGLE_PROMPT_SCRIPT;
    script.async = true;
    script.onload = () => resolve(identityOf());
    // Blocked, or offline: there is no prompt, and the screen works as it always has.
    script.onerror = () => {
      loading = undefined;
      resolve(null);
    };
    document.head.append(script);
  });
  return loading;
}

function useGooglePrompt(
  clientId: string | null,
  nonce: string,
  onCredential: (credential: string) => void,
): void {
  // The newest handler, without asking Google again each time the screen draws.
  const handler = useRef(onCredential);
  useEffect(() => {
    handler.current = onCredential;
  }, [onCredential]);

  useEffect(() => {
    if (!clientId) return;
    let gone = false;
    let shown: GoogleIdentity | null = null;
    void googleIdentity().then((identity) => {
      if (gone || !identity) return;
      shown = identity;
      identity.initialize({
        client_id: clientId,
        // The credential comes back carrying this, so it is good for this screen alone.
        nonce,
        callback: (answer) => {
          if (answer.credential) handler.current(answer.credential);
        },
        // Never without a press: people decide, and someone who has just signed out stays out.
        auto_select: false,
        cancel_on_tap_outside: false,
        context: 'signin',
        itp_support: true,
        use_fedcm_for_prompt: true,
      });
      identity.prompt();
    });
    return () => {
      gone = true;
      shown?.cancel();
    };
  }, [clientId, nonce]);
}

/**
 * Development and tests only: the stand-in for Google's prompt, on the page at
 * `/sign-in?prompt=google`. The real one shows the person's Google account; here, a tester says
 * who pressed "Continue as …", and the screen is handed a stand-in credential for them.
 */
function StandInPrompt({
  nonce,
  onCredential,
}: {
  nonce: string;
  onCredential: (credential: string) => void;
}) {
  const [problem, setProblem] = useState(false);
  const [asking, setAsking] = useState(false);

  async function answer(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    setAsking(true);
    try {
      const response = await fetch('/dev/sign-in/google/prompt', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({
          email: String(form.get('promptEmail') ?? '').trim(),
          nonce,
          notHosted: form.get('promptNotHosted') === 'yes',
        }),
      });
      const body = (await response.json().catch(() => null)) as { credential?: string } | null;
      if (!response.ok || !body?.credential) return setProblem(true);
      setProblem(false);
      onCredential(body.credential);
    } catch {
      setProblem(true);
    } finally {
      setAsking(false);
    }
  }

  return (
    <section className={styles.standIn} aria-labelledby="stand-in-prompt-title">
      <div className={styles.standInTitle}>
        <p className={styles.quiet}>Development only</p>
        <h2 id="stand-in-prompt-title" className="type-title">
          Stand-in for Google’s prompt
        </h2>
      </div>
      <form className={styles.email} onSubmit={answer} noValidate>
        <TextField
          name="promptEmail"
          label="Their Google email"
          type="email"
          autoComplete="off"
          autoCapitalize="off"
          spellCheck={false}
          error={problem ? 'Enter an email address, like ann@example.ie' : undefined}
        />
        <ChoiceGroup
          name="promptNotHosted"
          type="checkbox"
          legend="Who looks after the address"
          hideLegend
          options={[{ value: 'yes', label: 'Google doesn’t look after this address' }]}
        />
        <Button type="submit" fullWidth disabled={asking}>
          Continue as them
        </Button>
      </form>
    </section>
  );
}

export function GooglePrompt({
  kind,
  clientId,
  nonce,
  onCredential,
}: {
  kind: PromptKind;
  /** Gaff's client ID with Google: public, and only there when Google sign-in is real. */
  clientId: string | null;
  nonce: string;
  onCredential: (credential: string) => void;
}) {
  useGooglePrompt(kind === 'google' ? clientId : null, nonce, onCredential);
  return kind === 'stand_in' ? <StandInPrompt nonce={nonce} onCredential={onCredential} /> : null;
}
