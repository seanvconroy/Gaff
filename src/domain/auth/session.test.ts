import { describe, expect, it } from 'vitest';
import { hasSessionCookie } from './session';

describe('Q69: a visitor with no session cookie is signed out, without asking anything', () => {
  it('sees the session cookie, with and without the https prefix', () => {
    expect(hasSessionCookie('better-auth.session_token=abc.def')).toBe(true);
    expect(hasSessionCookie('__Secure-better-auth.session_token=abc.def')).toBe(true);
    expect(hasSessionCookie('gaff_last_method=google; better-auth.session_token=abc')).toBe(true);
    expect(hasSessionCookie('a=1;__Secure-better-auth.session_token=abc; b=2')).toBe(true);
  });

  it('sees none in a request without one', () => {
    expect(hasSessionCookie(null)).toBe(false);
    expect(hasSessionCookie(undefined)).toBe(false);
    expect(hasSessionCookie('')).toBe(false);
    expect(hasSessionCookie('gaff_last_method=google; gaff_passkey_offer=waiting')).toBe(false);
  });

  it('is not taken in by an empty cookie or by another cookie that ends the same way', () => {
    expect(hasSessionCookie('better-auth.session_token=')).toBe(false);
    expect(hasSessionCookie('not-better-auth.session_token=abc')).toBe(false);
    expect(hasSessionCookie('x=better-auth.session_token=abc')).toBe(false);
  });
});
