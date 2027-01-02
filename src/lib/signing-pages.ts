/**
 * The pages a lease is signed on, and where an agency places the blanks in its own, as
 * next.config.ts's header rules name them. They alone may load DocuSeal's form, and a policy comes
 * with its document, so every way to one is a plain link (a full page load), never an in-app one.
 */
export const signingPageSources = [
  '/r/:token/lease',
  '/l/:token/lease',
  '/my-homes/:lettingId/lease/sign',
  '/settings/lease/blanks',
] as const;
