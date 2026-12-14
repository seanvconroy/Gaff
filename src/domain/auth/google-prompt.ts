import type { ProviderMode } from './methods';

/**
 * UX-SI-18 (ADR-0034): Google's own sign-in prompt on the sign-in screen. The browser shows it
 * at the top corner of a laptop's screen, or at the foot of a phone's: "Sign in to Gaff with
 * google.com", the person's Google account, and "Continue as …". One press signs them in, by
 * the same rules as "Continue with Google". It is Google's script that asks, so it runs on the
 * sign-in screen and nowhere else.
 *
 * What the screen shows:
 *
 * - `google`: Google's own prompt, where Google sign-in is real and the prompt isn't switched
 *   off (`GOOGLE_SIGN_IN_PROMPT=off`).
 * - `stand_in`: a card on the page where a tester says who is signing in. Only when the address
 *   asks for it (`/sign-in?prompt=google`), so the screen is as people will see it otherwise.
 * - `null`: nothing.
 *
 * Someone who has just come back from Google or Apple, by Cancel or with a problem, isn't asked
 * again on that screen: they have said no, or are reading why it didn't work.
 */
export type GooglePrompt = 'google' | 'stand_in';

export function googlePromptFor(input: {
  mode: ProviderMode;
  /** `GOOGLE_SIGN_IN_PROMPT`: on unless set to "off". */
  switchedOn: boolean;
  /** The screen was opened by coming back from Google or Apple without signing in. */
  backFromProvider: boolean;
  /** The address asked for the stand-in's card. */
  askedFor: boolean;
}): GooglePrompt | null {
  if (!input.switchedOn || input.backFromProvider) return null;
  if (input.mode === 'real') return 'google';
  return input.mode === 'stand_in' && input.askedFor ? 'stand_in' : null;
}

/** Where Google's sign-in script is. One address, loaded by the sign-in screen alone. */
export const GOOGLE_PROMPT_SCRIPT = 'https://accounts.google.com/gsi/client';

/**
 * What the prompt needs from the content security policy, as Google's guide lists it: its
 * script, the frame and requests it makes, and its own style sheet. Each is one path under
 * Google's sign-in host, and nothing else of Google's.
 */
export const googlePromptSources = {
  script: GOOGLE_PROMPT_SCRIPT,
  frame: 'https://accounts.google.com/gsi/',
  connect: 'https://accounts.google.com/gsi/',
  style: 'https://accounts.google.com/gsi/style',
} as const;

/** The longest credential Gaff reads. Google's are a few kilobytes at most. */
export const GOOGLE_CREDENTIAL_MAX = 8192;
