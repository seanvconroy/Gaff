import { googlePromptSources } from '../domain/auth/google-prompt';

/**
 * The Content Security Policy (next.config.ts). Fonts are self-hosted and no third-party
 * scripts load, so 'self' covers everything, except where a form's answer goes, Google's map
 * on the pages that show it (BA-5) and, with Supabase Storage, where a photo is sent (M43).
 *
 * BA-1, AU1: "Continue with Google" and "Continue with Apple" are forms whose answer sends the
 * browser on to the provider, and browsers apply form-action to where a form's answer
 * redirects, not just to where it posts. So each provider's sign-in host is allowed once that
 * provider is configured, and the buttons work without JavaScript.
 */
export const providerHosts = {
  google: 'https://accounts.google.com',
  apple: 'https://appleid.apple.com',
} as const;

/**
 * BA-6 (P17): "Start your ID check" is a form whose answer sends the browser on to Stripe
 * Identity's own pages, so its host is allowed too, once Stripe is the ID provider.
 */
export const stripeIdentityHost = 'https://verify.stripe.com';

/**
 * BA-5, M119 (the live line's ADR-0028): the hosts Google's guide lists for the Maps JavaScript
 * API, allowed only on the pages that show its map (src/lib/map-pages.ts), and only in a build
 * whose map is Google's. Not Google's fonts: the map's buttons use the page's own.
 */
export const googleMapHosts = 'https://*.googleapis.com https://*.gstatic.com *.google.com';

/**
 * DocuSeal, on the pages a lease is signed on (src/lib/signing-pages.ts) and nowhere else: its
 * form's script, and where the form reads the lease from and sends the signature to.
 */
export const docuSealHosts = {
  script: 'https://cdn.docuseal.com',
  form: 'https://docuseal.eu https://api.docuseal.eu https://cdn.docuseal.com https://cdn.docuseal.eu',
} as const;

const tourFrames =
  'https://www.youtube-nocookie.com/embed/ https://player.vimeo.com/video/ https://my.matterport.com/show/';

export function contentSecurityPolicy(
  providers: { google: boolean; apple: boolean; stripeIdentity?: boolean; inboxes?: string[] },
  /** `photoUploads` (M43): the photo store's origin, where browsers send photos straight to it. */
  options: { maps?: boolean; photoUploads?: string | null; signing?: boolean } = {},
): string {
  const formAction = [
    "'self'",
    ...(providers.google ? [providerHosts.google] : []),
    ...(providers.apple ? [providerHosts.apple] : []),
    ...(providers.stripeIdentity ? [stripeIdentityHost] : []),
    ...(providers.inboxes ?? []).filter(
      (host) => !(providers.google && host === providerHosts.google),
    ),
  ].join(' ');
  const maps = options.maps === true;
  const signing = options.signing === true;
  // UX-SI-18 (ADR-0034): Google's own prompt on the sign-in screen is Google's script. Once
  // Google sign-in is configured, the policy allows that one script, the frame and requests it
  // makes, and its style sheet: each a path under Google's sign-in host, as Google's guide
  // lists them. They are allowed on every page, because a policy comes with its document and
  // the sign-in screen is reached by in-app links; the script itself is loaded by the sign-in
  // screen alone (tests/compliance/google-prompt.test.ts).
  const prompt = providers.google;
  const join = (...parts: string[]) => parts.filter(Boolean).join(' ');
  return [
    "default-src 'self'",
    maps
      ? join(
          "script-src 'self' 'unsafe-inline' 'unsafe-eval' blob:",
          googleMapHosts,
          'https://*.ggpht.com *.googleusercontent.com',
        )
      : join(
          "script-src 'self' 'unsafe-inline'",
          prompt ? googlePromptSources.script : '',
          signing ? docuSealHosts.script : '',
        ),
    join("style-src 'self' 'unsafe-inline'", prompt ? googlePromptSources.style : ''),
    join(
      "img-src 'self' data:",
      maps ? `${googleMapHosts} *.googleusercontent.com` : '',
      signing ? `${docuSealHosts.form} blob:` : '',
    ),
    join("font-src 'self'", signing ? `${docuSealHosts.form} data:` : ''),
    join(
      "connect-src 'self'",
      options.photoUploads ?? '',
      maps ? `${googleMapHosts} data: blob:` : '',
      // The map's hosts already cover Google's sign-in host.
      prompt && !maps ? googlePromptSources.connect : '',
      signing ? docuSealHosts.form : '',
    ),
    // A client-side navigation to a listing keeps the original document's policy.
    join(
      'frame-src',
      maps ? '*.google.com' : "'self'",
      prompt && !maps ? googlePromptSources.frame : '',
      tourFrames,
    ),
    ...(maps ? ['worker-src blob:'] : []),
    "frame-ancestors 'none'",
    "base-uri 'self'",
    `form-action ${formAction}`,
    "object-src 'none'",
  ].join('; ');
}

/**
 * "Connect Outlook" is a form whose answer sends the browser on to Microsoft, and so is Gmail's
 * to Google: each host is allowed once Gaff's app there is set up.
 */
export function inboxHosts(source: Record<string, string | undefined>): string[] {
  return [
    ...(source.OUTLOOK_CLIENT_ID
      ? ['https://login.microsoftonline.com', 'https://login.live.com']
      : []),
    ...(source.GMAIL_CLIENT_ID ? [providerHosts.google] : []),
  ];
}

/** Which providers are configured, from the settings (both of a provider's values, as in env). */
export function configuredProviders(source: Record<string, string | undefined>): {
  google: boolean;
  apple: boolean;
} {
  return {
    google: Boolean(source.GOOGLE_CLIENT_ID && source.GOOGLE_CLIENT_SECRET),
    // BA-8: a static secret, or what the server makes one from.
    apple: Boolean(
      source.APPLE_CLIENT_ID &&
      (source.APPLE_CLIENT_SECRET ||
        (source.APPLE_TEAM_ID && source.APPLE_KEY_ID && source.APPLE_PRIVATE_KEY)),
    ),
  };
}

/**
 * BA-5, M132: whether this build's map pages carry Google's hosts: MAP_PROVIDER is google, and
 * it isn't a preview copy (which shows the stand-in: src/lib/env.ts).
 */
export function googleMapsBuild(source: Record<string, string | undefined>): boolean {
  return source.MAP_PROVIDER === 'google' && source.VERCEL_ENV !== 'preview';
}

/**
 * M43 (ADR-0023): where browsers send photos straight to the photo store, its origin, so the
 * page may reach it (connect-src) and nothing else. Only Supabase Storage takes them; with the
 * local store, photos go through Gaff's own server and the policy stays 'self'. BA-16 (P36): a
 * chosen renter's documents go straight to their own private bucket in the same project when
 * DOCUMENT_STORE is "supabase", so the same origin is named for them.
 */
export function photoUploadOrigin(source: Record<string, string | undefined>): string | null {
  const direct = source.PHOTO_STORE === 'supabase' || source.DOCUMENT_STORE === 'supabase';
  if (!direct || !source.SUPABASE_URL) return null;
  try {
    return new URL(source.SUPABASE_URL).origin;
  } catch {
    return null;
  }
}
