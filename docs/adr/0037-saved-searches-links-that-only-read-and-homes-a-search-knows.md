# ADR-0037: Saved searches: links that only read, the homes a search knows, and one set of searches for a person

- Status: Accepted (Sean, 16 December 2026, open question Q82). Changes [ADR-0026](0026-fresh-listings-and-instant-alerts.md)'s rule for which homes are news.
- Date: 2026-12-16

## Context

Sean asked for saved searches and alerts at least as good as Zillow's (Q82). A review found the feature working, and three faults in how it was built.

- **The links in an alert acted when opened.** `/alerts/<token>/stop`, `/alerts/<token>/daily` and the confirm link were GET handlers that deleted, switched or confirmed. Mail filters fetch every link in a message before a person sees it.
- **A home was news by when it went live.** `newHomesFor` told a search about homes whose `live_at` (or last lower rent) was after the search was saved, and only going live or a lower rent queued the instant run. A home can become public later than it goes live: "On gaff.ie" switched on, a hold lifted by Gaff's team, "Still available" answered. Those queued no run, and a search saved between going live and becoming public never matched.
- **A search held by an email address and the same person's account were two recipients.** The alert job grouped by `person:<id>` or `email:<address>`, so one address could be sent the same home twice.

## Decision

### A link reads; a button acts

- `/alerts/<token>`, `/alerts/<token>/stop` and `/alerts/<token>/often` are pages. Each reads the search by its token (`searchForLink`) and shows one button, whose server action does the thing.
- Every alert is sent with `List-Unsubscribe` and `List-Unsubscribe-Post: List-Unsubscribe=One-Click` (RFC 8058). The address is `/api/alerts/<token>/stop`, which acts on a POST alone and always answers 200. Opened with GET it redirects to the page that asks.
- `OutgoingEmail` gains `headers`. Resend takes them as `headers`, Mailgun as `h:<name>`, and the development outbox keeps them (`dev_outbox.headers`) so a test can see them.
- The old `/alerts/<token>/<frequency>` address redirects to the how-often page with that choice picked. It changes nothing.

### A search knows the homes it was saved beside

- `saved_searches.known_home_refs` holds the public references of every home that fitted as the search was saved, confirmed or last changed (`fitRefsIn`, search's own query).
- A home is news to a search when it fits, hasn't been told, and either isn't known or has had its rent lowered since the search was saved (`newHomesFor`). When it went live no longer matters.
- A search saved before this has `known_home_refs` null and keeps the old rule.
- `queueInstantAlerts` is also called when a home is switched on to gaff.ie, put back after a hold, and confirmed after stepping back. The 8am run also runs the instant pass, so a way of becoming public with no call is caught the next morning.
- An alert tells every home it found. It shows `MAX_HOMES_PER_ALERT` and counts the rest (`homesForOneEmail`), so a long list is never spread over later emails.

### One set of searches for a person

- `joinEmailSearches` moves an address's confirmed searches to the person whose verified address it is. It runs as a session is made (the `session.create.after` hook) and never fails a sign-in.
- `confirmSearch` does the same where the address already has an account.
- The same search held twice is merged: what either was told, neither tells again.
- It runs as the system, because a search held by an email alone has no person. It reads the person's own verified address and nothing else of theirs.

### How often, and what is new

- `frequency` is `instant`, `daily`, `weekly` or `off`. Weekly is 8am on a Monday in Ireland (`weeklyAlertsMayGo`). `off` keeps the search and sends nothing; a search held by an email alone can't be `off`.
- `last_seen_at` moves each time a signed-in renter opens a search they keep (`openKeptSearch`), and Saved counts the homes listed since. `seen_before_at` is the look before, and moves only when a new look starts (30 minutes), so the homes marked "New" stay marked while the renter reorders or refreshes.
- `changeSavedSearch` gives a saved search new filters in place. Which saved search a tab opened is kept in that tab's session storage (`gaff-opened-search`) and listed on the cookies page.

## Consequences

- Stopping from an email's link is two presses. From the mail app's own button it is one.
- `known_home_refs` grows with the number of homes a search fits. At pilot numbers this is tens of references. A search for a whole county at scale would hold thousands; the job already reads every search and every live home into memory, and that is what needs changing first.
- A home that steps back and returns is still known or told to the searches that saw it, so it isn't sent again.
- Opening a saved search writes one row on a page read. The link on Saved doesn't prefetch, so the write happens on a press.
- The alert's wording, the confirm email's last sentence and three pages are new wording for the solicitor.
- Migrations 0055 and 0056, after the Q83 changes below.

## Alternatives considered

- **Keep `live_at` and add a "became public" time to each home.** A home is public by seven conditions, some on other tables (a photo, the agency's confirmation). Every place one changes would have to stamp the time, and a missed one would lose alerts silently.
- **A signed, short-lived token for the one-click address.** The token in the path is already the search's own secret, and the address does only what the page's button does.
- **Asking a renter to sign in to save a search**, as Rightmove, Zoopla and Zillow do. An email address and one confirmation is less to ask, and joining the account later costs nothing.
- **A name for each search.** See Q82: free text on a renter's own data.

## Changed the same day (Q83)

Sean reviewed the above on 16 December 2026 and decided three things that change it.

- **A saved search is on a profile, always.** `saved_searches.user_id` is not null and `email` is dropped (migration 0055). `saveSearchByEmail`, `confirmSearch`, `joinEmailSearches`, the confirm page and the nightly sweep of unconfirmed searches are removed. Signed out, "Save search" goes to `/sign-in` with `/saved/search?back=<the search>` as where to return; that route only redirects, and the sheet opens on arrival from a flag in the tab's session storage (`gaff-save-after-sign-in`).
- **A rent that came down is not news of its own.** `newHomesFor` is now: fits, not told, not known. `newsAt`, `rentWasCents` and the "Rent down" label are gone. A lower rent still queues the instant run (`rentChanged`), because it may make a home fit a search for the first time.
- **One way to stop, one place to manage.** `stopAlerts` sets every search of the token's person to `off`. `renter_profiles.search_alerts` is dropped. The how-often page and its token route are removed: the email links to `/saved`.

What stands: a link only reads and its page's button acts; the one-click header; `known_home_refs`; the calls to `queueInstantAlerts`; one email for a long list; `last_seen_at`; `changeSavedSearch`.

