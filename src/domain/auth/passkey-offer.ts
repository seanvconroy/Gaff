import type { SignInMethod } from './methods';

/** UX-SI-4: "Not now" is remembered on the device for this long. */
export const NOT_NOW_DAYS = 30;
/** A device that has a passkey isn't asked again. */
export const HAS_PASSKEY_DAYS = 400;

/** What the device remembers about the offer: `later` after "Not now", `added` after adding one. */
export type PasskeyMemory = 'later' | 'added';

export function passkeyMemoryFrom(value: unknown): PasskeyMemory | null {
  return value === 'later' || value === 'added' ? value : null;
}

/**
 * UX-SI-4: whether to offer a passkey after this sign-in. Once, after signing in another way, on
 * a device that can keep one, unless it already has one or the person said "Not now" in the last
 * 30 days (the device forgets "Not now" by itself after that).
 */
export function shouldOfferPasskey(input: {
  method: SignInMethod | null;
  deviceCan: boolean;
  remembered: PasskeyMemory | null;
}): boolean {
  if (!input.method || input.method === 'passkey') return false;
  return input.deviceCan && input.remembered === null;
}

/**
 * The cookie that says the offer is waiting to be shown, and its value while it is. It holds a
 * yes and nothing about the person. The page's own script reads it, so the name lives here.
 */
export const OFFER_COOKIE = 'gaff_passkey_offer';
export const OFFER_WAITING = '1';

/**
 * UX-SI-4 (Q65): the offer has no screen of its own. The person goes straight on to where they
 * were headed, and the sheet opens over that page. So it never opens over a sign-in screen
 * ("We've found your account" comes first), over a page someone opened by a private link, or
 * over the development tools: it waits for the next page that is the person's own.
 */
export function offerMayOpenOn(pathname: string): boolean {
  const path = pathname.toLowerCase();
  const first = path.split('/')[1] ?? '';
  return !['sign-in', 'r', 'l', 'approve', 'reference', 'dev', 'api'].includes(first);
}

/** The kinds of device whose own way of unlocking has a name people know. */
export type DeviceKind = 'apple' | 'android' | 'windows' | 'other';

/** UX-SI-4: the device, from what the browser says it is, so the sheet can use its own words. */
export function deviceKind(userAgent: string): DeviceKind {
  if (/iPhone|iPad|iPod|Macintosh|Mac OS X/i.test(userAgent)) return 'apple';
  if (/Android/i.test(userAgent)) return 'android';
  if (/Windows/i.test(userAgent)) return 'windows';
  return 'other';
}
