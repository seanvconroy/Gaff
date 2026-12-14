/** UX-SI-9: a session lasts 30 days from last use on that device. */
export const SESSION_LASTS_DAYS = 30;

/**
 * How often a session in use is given its full 30 days again. Once a day is enough: "last use"
 * is then never more than a day out, and an ordinary page doesn't write to the database.
 */
export const SESSION_RENEWED_EVERY_DAYS = 1;

/**
 * Q68: whether a request carries a session cookie at all (the sign-in library's own name for
 * it, with its `__Secure-` prefix on https). Without one nobody is signed in, and that is known
 * without loading the sign-in library or asking the database: most visitors to the public pages
 * never have one. With one, the library still decides whether it is any good.
 */
export function hasSessionCookie(cookieHeader: string | null | undefined): boolean {
  if (!cookieHeader) return false;
  return /(?:^|;\s*)(?:__Secure-)?better-auth\.session_token=[^;]/.test(cookieHeader);
}
