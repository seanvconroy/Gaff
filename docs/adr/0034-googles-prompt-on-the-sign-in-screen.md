# ADR-0034: Google's own prompt on the sign-in screen, and a credential read on the server

- Status: Accepted (Sean, 12 December 2026, open question Q64). Adds to [ADR-0015](0015-sign-in-google-apple-codes-passkeys.md) and [ADR-0019](0019-sign-in-hardened.md). [ADR-0022](0022-google-script-only-on-map-pages.md) is about the map's script and is unchanged.
- Date: 2026-12-12

## Context

- Sean, looking at Lovable's sign-in beside Gaff's: someone signed in to Google expects the browser to offer "Continue as Sean" at the top corner of the sign-in screen. Gaff showed "Continue with Google" and nothing else.
- That prompt is Google's, not something a page can draw. It comes from Google's sign-in script (Google Identity Services). In Chrome and Edge the browser itself draws it (FedCM); elsewhere the script draws it in a frame of Google's.
- Until now Google's only script on Gaff was the map's, and only on the map's pages (ADR-0022). Google saw a sign-in only when a person pressed its button and went to Google's own page.
- Google is approved for sign-in only (Q30). The rule for joining a Google account to a person is ADR-0019's (AU4): by the address only when Google hosts it, otherwise a code to the address first (UX-SI-15, ADR-0033).

## Decision

**The sign-in screen shows Google's prompt wherever Google sign-in is on** (UX-SI-18). One press on "Continue as …" signs the person in.

- **One place loads Google's script:** `src/app/(auth)/sign-in/GooglePrompt.tsx`, drawn by the sign-in screen alone. No other page loads it. A compliance test holds that (`tests/compliance/google-prompt.test.ts`).
- **Nobody is signed in without a press.** `auto_select` is off: people decide, and someone who has just signed out stays signed out. The prompt is cancelled when the screen goes.
- **Not straight after coming back from Google or Apple.** Someone who pressed Cancel on Google's page, or is reading why it didn't work, isn't asked again on that screen.
- **A switch:** `GOOGLE_SIGN_IN_PROMPT=off` takes the prompt and Google's script away without a code change. The button is unaffected.

**The credential is read on the server, by the same rule as the button.**

- The browser hands the screen a credential (an ID token Google signed). The screen sends it to a server action, which calls Gaff's own endpoint, `/gaff/sign-in/google`, in-process. Over HTTP the route answers "not found", like Gaff's other sign-in endpoints (AU12).
- The sign-in library checks the credential as it checks Google's answer to the button: Google's keys, Google as the issuer, Gaff's client ID as the audience, not expired. `src/adapters/sign-in/google-prompt.ts`, behind `GooglePromptReader` in `src/ports/sign-in-providers.ts`.
- **A nonce ties the credential to the screen that asked.** Each sign-in screen is rendered with a signed try at signing in (UX-ME-1). The nonce is an HMAC of that try's ID with Gaff's secret, so only the server can make it and Google never sees Gaff's own ID. A credential made for another try, or for another site, reads as nobody.
- Whoever the credential names is signed in by the library's own step for a provider's person (`handleOAuthUserInfo`), the step the button's callback ends in. So `validateUserInfo` (`src/server/auth/identity.ts`) is asked in the same place: someone Google already signs in is signed in; an address Google hosts joins its owner or makes a person; any other address is sent a code, tied to that browser, and nobody is joined before the mailbox says yes.
- Nothing of Google's is kept but its ID for the person, their email and their name. The credential itself is never stored.
- It counts as the method `google` everywhere: the funnel, "Last used", the session's `sign_in_method`, the limit on provider tries.
- The prompt is for signing in. Someone already signed in connects Google from "How you sign in", where they confirm it's them first.

**The content security policy** allows four things once Google sign-in is configured, each a path under `https://accounts.google.com/gsi/`: the script, its frame, its requests and its style sheet (`src/domain/auth/google-prompt.ts`). They are allowed on every page, not on the sign-in screen alone.

- A policy comes with its document, and the sign-in screen is reached by in-app links and redirects. A policy on that page alone would refuse the script whenever the screen was reached that way.
- Allowing one script by its exact address adds nothing a page couldn't already do: the policy allows inline scripts. What matters is where the script is loaded, and that is one screen.
- The map's pages already allow it through the map's own hosts.

**The stand-in.** Where Google is the stand-in (development and tests only), nothing is drawn unless the address asks: `/sign-in?prompt=google` shows a card where a tester says who pressed "Continue as …". Its route, `/dev/sign-in/google/prompt`, answers with a sealed note of that made-up person and the try's nonce, which only the stand-in's reader accepts. Everything after it is the real code path.

## Consequences

- **Google now sees more.** With the button alone, Google saw a person only once they pressed it. Now Google's script is fetched whenever the sign-in screen opens with Google sign-in on, so Google sees that a browser opened it (its network address and browser), whether or not the person uses Google. Gaff still learns nothing until "Continue as …" is pressed. The privacy notice says so (`/privacy`), for the solicitor to review.
- **A cookie of Google's own.** Where the browser doesn't draw the prompt itself, Google's script can keep a small cookie on Gaff's address (`g_state`) to remember that the prompt was closed, so it doesn't keep asking. The privacy notice names it. Whether it needs consent under the ePrivacy rules is the solicitor's question, on the launch checklist; the switch above is the answer if it does.
- **Set-up:** the Google OAuth client needs Gaff's address as an authorised JavaScript origin, as well as the redirect URI it already has. Without it Google refuses to show the prompt, and the button still works.
- **Browsers:** Chrome and Edge show the browser's own prompt. Safari and Firefox show Google's own version of it, or nothing, depending on their settings. Nothing on the screen depends on it.
- **A preview copy** has an address Google doesn't know, so the prompt doesn't appear there.
- The real prompt can't be tested without Google. The journeys test the screen, the action and the server through the stand-in; the reader's own refusals are tested without a network. The first check on real credentials is on the launch checklist.

## Alternatives considered

- **Calling the browser's FedCM directly, with no script of Google's.** The browser would ask Google itself, and Google would learn nothing until the person pressed. It works only in Chrome and Edge, and Google doesn't document or support it: a sign-in that could stop without notice. The way back if Google's script proves a problem.
- **The sign-in library's own one-tap plugin.** It checks no nonce, opens a route to browsers, and has no stand-in. Its reading of the credential is the same call this uses.
- **A policy for the sign-in screen alone, with a full page load into it** (as ADR-0022 does for the map). The map's script needs `'unsafe-eval'` and a dozen hosts; this needs one script's address. The cost of a second boundary isn't worth what it would add.
- **The prompt on every signed-out page.** More sign-ins, and Google's script on Search and on every home's page, for everyone who never signs in. Not asked for, and not in keeping with where Gaff runs other people's code.
- **Signing people in without a press** (`auto_select`). No.
