import { describe, expect, it } from 'vitest';
import { signingPageSources } from './signing-pages';
import {
  configuredProviders,
  contentSecurityPolicy,
  docuSealHosts,
  inboxHosts,
  photoUploadOrigin,
} from './csp';

const formAction = (policy: string) =>
  policy.split('; ').find((directive) => directive.startsWith('form-action '));

describe('BA-1, AU1: forms may send the browser on to a configured sign-in provider', () => {
  it('allows only Gaff itself when neither provider is configured', () => {
    expect(formAction(contentSecurityPolicy({ google: false, apple: false }))).toBe(
      "form-action 'self'",
    );
  });

  it('allows Google’s and Apple’s sign-in hosts once each is configured', () => {
    expect(formAction(contentSecurityPolicy({ google: true, apple: false }))).toBe(
      "form-action 'self' https://accounts.google.com",
    );
    expect(formAction(contentSecurityPolicy({ google: true, apple: true }))).toBe(
      "form-action 'self' https://accounts.google.com https://appleid.apple.com",
    );
  });

  it('counts a provider as configured with both of its values', () => {
    expect(configuredProviders({ GOOGLE_CLIENT_ID: 'id', GOOGLE_CLIENT_SECRET: 's' })).toEqual({
      google: true,
      apple: false,
    });
    expect(configuredProviders({ APPLE_CLIENT_ID: 'ie.gaff.signin' })).toEqual({
      google: false,
      apple: false,
    });
    // BA-8: Apple's secret made on the server, from its three values.
    expect(
      configuredProviders({
        APPLE_CLIENT_ID: 'ie.gaff.signin',
        APPLE_TEAM_ID: 'TEAM123456',
        APPLE_KEY_ID: 'KEY1234567',
        APPLE_PRIVATE_KEY: 'a key',
      }),
    ).toEqual({ google: false, apple: true });
  });

  it('keeps the rest of the policy as it was', () => {
    const policy = contentSecurityPolicy({ google: true, apple: true });
    expect(policy).toContain("default-src 'self'");
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).toContain("object-src 'none'");
  });

  it('M43: lets a page send photos to the photo store only where photos go straight to it', () => {
    const none = { google: false, apple: false };
    expect(contentSecurityPolicy(none)).toContain("connect-src 'self';");
    const origin = photoUploadOrigin({
      PHOTO_STORE: 'supabase',
      SUPABASE_URL: 'https://example-ref.supabase.co/',
    });
    expect(origin).toBe('https://example-ref.supabase.co');
    expect(contentSecurityPolicy(none, { photoUploads: origin })).toContain(
      "connect-src 'self' https://example-ref.supabase.co;",
    );
    expect(
      photoUploadOrigin({ PHOTO_STORE: 'local', SUPABASE_URL: 'https://x.supabase.co' }),
    ).toBeNull();
    expect(photoUploadOrigin({ PHOTO_STORE: 'supabase' })).toBeNull();
    // BA-16 (P36): documents go straight to their own private bucket in the same project.
    expect(
      photoUploadOrigin({ DOCUMENT_STORE: 'supabase', SUPABASE_URL: 'https://x.supabase.co' }),
    ).toBe('https://x.supabase.co');
  });
});

describe('BA-6, P17: the ID check’s form may send the browser on to Stripe Identity', () => {
  it('allows Stripe’s verification pages once Stripe is the ID provider, and not before', () => {
    expect(
      formAction(contentSecurityPolicy({ google: false, apple: false, stripeIdentity: true })),
    ).toBe("form-action 'self' https://verify.stripe.com");
    expect(
      formAction(contentSecurityPolicy({ google: false, apple: false, stripeIdentity: false })),
    ).toBe("form-action 'self'");
  });
});

describe('UX-SI-18: Google’s prompt on the sign-in screen', () => {
  const frames =
    'https://www.youtube-nocookie.com/embed/ https://player.vimeo.com/video/ https://my.matterport.com/show/';
  const directive = (policy: string, name: string) =>
    policy.split('; ').find((part) => part.startsWith(`${name} `));

  it('allows Google’s sign-in script, frame, requests and style sheet once Google is configured', () => {
    const policy = contentSecurityPolicy({ google: true, apple: false });
    expect(directive(policy, 'script-src')).toBe(
      "script-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/client",
    );
    expect(directive(policy, 'style-src')).toBe(
      "style-src 'self' 'unsafe-inline' https://accounts.google.com/gsi/style",
    );
    expect(directive(policy, 'connect-src')).toBe(
      "connect-src 'self' https://accounts.google.com/gsi/",
    );
    expect(directive(policy, 'frame-src')).toBe(
      "frame-src 'self' https://accounts.google.com/gsi/ " + frames,
    );
    // Nobody may frame Gaff, as before.
    expect(directive(policy, 'frame-ancestors')).toBe("frame-ancestors 'none'");
  });

  it('allows nothing of Google’s without Google sign-in', () => {
    const policy = contentSecurityPolicy({ google: false, apple: true });
    expect(policy).not.toContain('google');
    expect(directive(policy, 'script-src')).toBe("script-src 'self' 'unsafe-inline'");
    expect(directive(policy, 'frame-src')).toBe("frame-src 'self' " + frames);
  });

  it('the map’s pages already allow it, with the map’s own hosts', () => {
    const policy = contentSecurityPolicy({ google: true, apple: false }, { maps: true });
    expect(directive(policy, 'frame-src')).toBe('frame-src *.google.com ' + frames);
    expect(directive(policy, 'connect-src')).not.toContain('accounts.google.com');
    expect(directive(policy, 'script-src')).not.toContain('accounts.google.com');
  });
});

describe('Connecting an inbox', () => {
  it('lets the button go on to Microsoft and Google only once each is set up', () => {
    const none = { google: false, apple: false };
    expect(inboxHosts({})).toEqual([]);
    expect(
      formAction(
        contentSecurityPolicy({
          ...none,
          inboxes: inboxHosts({ OUTLOOK_CLIENT_ID: 'a', GMAIL_CLIENT_ID: 'b' }),
        }),
      ),
    ).toBe(
      "form-action 'self' https://login.microsoftonline.com https://login.live.com https://accounts.google.com",
    );
  });

  it('the new letting side: DocuSeal’s form loads only on the pages a lease is signed on', () => {
    const none = { google: false, apple: false };
    expect(contentSecurityPolicy(none)).not.toContain('docuseal');
    const signing = contentSecurityPolicy(none, { signing: true });
    expect(signing).toContain(`script-src 'self' 'unsafe-inline' ${docuSealHosts.script};`);
    expect(signing).toContain("frame-ancestors 'none'");
    expect(signingPageSources).toEqual([
      '/r/:token/lease',
      '/l/:token/lease',
      '/my-homes/:lettingId/lease/sign',
      '/settings/lease/blanks',
    ]);
  });
});
