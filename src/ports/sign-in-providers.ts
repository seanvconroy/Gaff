import type { SignInProvider } from '@/domain/auth/methods';

/**
 * Port for "Continue with Google" and "Continue with Apple" (Q30: approved for sign-in only).
 *
 * Better Auth runs the exchange with a provider and gives back one thing: who the person is.
 * Adapters: the real providers (switched on by their credentials, in src/server/auth/auth.ts),
 * and a local stand-in (src/adapters/sign-in/stand-in.ts) where a tester says who is signing
 * in. Nothing else about the person is asked for or kept: no tokens, no contacts, no photo.
 */
export interface ProviderPerson {
  provider: SignInProvider;
  /** The provider's own ID for the person. Never shown. */
  id: string;
  /** Their email, which may be an Apple relay address (UX-SI-11). */
  email: string;
  /** Whether the provider has checked the address is theirs. Only then is it trusted. */
  emailVerified: boolean;
  /**
   * AU4: Google's `hd`, the Google Workspace domain, which Google sends only for an address it
   * hosts. With a Gmail address, Google hosts it without one.
   */
  hostedDomain?: string;
  name: string;
}

/**
 * Port for Google's own prompt on the sign-in screen (UX-SI-18, ADR-0034). The browser hands
 * Gaff a credential, signed by Google, that says who pressed "Continue as …". Reading it is the
 * whole job: who it is, or nobody.
 *
 * Adapters: Google's own check of its signature (src/adapters/sign-in/google-prompt.ts), and
 * the stand-in's sealed note of a made-up person (src/adapters/sign-in/stand-in.ts).
 */
export interface GooglePromptReader {
  /**
   * The person a credential names, if Google made it for Gaff and for this try at signing in
   * (`nonce`). Null for anything else: a credential made for another site, another try, an old
   * one, or one that isn't Google's at all.
   */
  read(credential: string, nonce: string): Promise<ProviderPerson | null>;
}
