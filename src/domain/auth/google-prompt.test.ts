import { describe, expect, it } from 'vitest';
import { googlePromptFor, googlePromptSources } from './google-prompt';

const shown = { switchedOn: true, backFromProvider: false, askedFor: false } as const;

describe('UX-SI-18: Google’s own prompt on the sign-in screen', () => {
  it('is shown wherever Google sign-in is real', () => {
    expect(googlePromptFor({ ...shown, mode: 'real' })).toBe('google');
    // Asking for the stand-in changes nothing where Google is real.
    expect(googlePromptFor({ ...shown, mode: 'real', askedFor: true })).toBe('google');
  });

  it('is never shown where Google sign-in is off', () => {
    expect(googlePromptFor({ ...shown, mode: 'off' })).toBeNull();
    expect(googlePromptFor({ ...shown, mode: 'off', askedFor: true })).toBeNull();
  });

  it('shows the stand-in’s card only when the address asks for it', () => {
    expect(googlePromptFor({ ...shown, mode: 'stand_in' })).toBeNull();
    expect(googlePromptFor({ ...shown, mode: 'stand_in', askedFor: true })).toBe('stand_in');
  });

  it('can be switched off without a code change', () => {
    expect(googlePromptFor({ ...shown, mode: 'real', switchedOn: false })).toBeNull();
    expect(
      googlePromptFor({ ...shown, mode: 'stand_in', askedFor: true, switchedOn: false }),
    ).toBeNull();
  });

  it('doesn’t ask again someone who has just come back from Google or Apple', () => {
    expect(googlePromptFor({ ...shown, mode: 'real', backFromProvider: true })).toBeNull();
    expect(
      googlePromptFor({ ...shown, mode: 'stand_in', askedFor: true, backFromProvider: true }),
    ).toBeNull();
  });

  it('asks the policy for Google’s sign-in paths and nothing else of Google’s', () => {
    for (const source of Object.values(googlePromptSources)) {
      expect(source).toMatch(/^https:\/\/accounts\.google\.com\/gsi\//);
    }
    expect(googlePromptSources.script).toBe('https://accounts.google.com/gsi/client');
  });
});
