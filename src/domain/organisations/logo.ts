import type { OrganisationKind } from './kinds';

/**
 * Q86, Q87: a lister's logo. An agency's or a landlord team's stands for it beside its homes: on
 * a home's card, on its page and on a development's. A private landlord is a person, and has
 * none: nothing on Gaff pictures a person (rule 3).
 */
export function mayHaveLogo(kind: OrganisationKind): boolean {
  return kind === 'agency' || kind === 'landlord';
}

/** The box a kept logo fits in, in pixels: room for a square mark and for a wide wordmark. */
export const LOGO_BOX = { width: 480, height: 240 } as const;

/** Anything smaller across would blur where it is drawn. */
export const MIN_LOGO_PIXELS = 64;
