/**
 * Q68: the sign-in library, loaded when it is first needed and not before. It is large (with
 * passkeys, the code that reads Google's and Apple's answers, and its own database layer), and
 * most requests to the public pages are from people who aren't signed in and never touch it.
 * Anything on a page's own path asks for it here; the sign-in screens and routes, which always
 * need it, import `./auth` as before.
 */
export async function loadAuth() {
  const { auth } = await import('./auth');
  return auth();
}
