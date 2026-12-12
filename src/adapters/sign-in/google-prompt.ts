import { verifyGoogleIdToken } from 'better-auth/social-providers';
import type { GooglePromptReader, ProviderPerson } from '@/ports/sign-in-providers';

/** What Google says in a credential, as far as Gaff reads it. */
interface GoogleClaims {
  sub?: unknown;
  email?: unknown;
  email_verified?: unknown;
  hd?: unknown;
  name?: unknown;
}

/**
 * The person in a credential's claims, or null if it doesn't say who they are. Google sends
 * `email_verified` as true or as the word "true". The photo it also sends is never read.
 */
export function personFromGoogleClaims(claims: GoogleClaims | null): ProviderPerson | null {
  if (!claims) return null;
  const { sub, email, hd, name } = claims;
  if (typeof sub !== 'string' || !sub || typeof email !== 'string' || !email) return null;
  return {
    provider: 'google',
    id: sub,
    email: email.trim().toLowerCase(),
    emailVerified: claims.email_verified === true || claims.email_verified === 'true',
    ...(typeof hd === 'string' && hd ? { hostedDomain: hd } : {}),
    name: typeof name === 'string' ? name.trim() : '',
  };
}

/**
 * UX-SI-18 (ADR-0034): reads the credential Google's prompt hands the sign-in screen. The
 * sign-in library checks it as it checks Google's answer to "Continue with Google": signed by
 * Google's own keys, made by Google, for Gaff's client ID and no other site's, not yet expired,
 * and carrying the nonce this try at signing in was given. Anything else reads as nobody.
 */
export function googlePromptReader(clientId: string): GooglePromptReader {
  return {
    async read(credential, nonce) {
      // A try with no nonce is no try: the library would skip the check for an empty one.
      if (!nonce) return null;
      const claims = await verifyGoogleIdToken({ token: credential, audience: clientId, nonce });
      return personFromGoogleClaims(claims);
    },
  };
}
