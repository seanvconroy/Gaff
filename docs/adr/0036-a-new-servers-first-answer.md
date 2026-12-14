# ADR-0036: A new server's first answer: what was measured, what was kept, and what is the host's to solve

- Status: Accepted (Sean, 14 December 2026, open question Q68). Adds to [ADR-0014](0014-vercel-supabase-approved-vendors.md) and [ADR-0035](0035-search-near-you-prices-on-the-map-and-speed.md).
- Date: 2026-12-14

## Context

On the test copy the first request to a new server took 6.7 seconds to answer once, and between 0.6 and 1.4 after a few quiet minutes; a warm one takes 0.3 (Q68). With one visitor at a time, most visits meet a new or idle server.

Sean, the same day, after a first round of changes: "I'm hesitant to make a bunch of short-sighted changes for the sake of it, I want to optimise following best practices. If that means getting Vercel Pro, then I'm happy to do that." So this records what was tried, what the measurements said, and which changes stayed.

Vercel's own timings need a paid plan, and a preview deployment of a branch has no database settings, so the whole path can't be timed outside production. What could be measured:

- **About a second of a new server's first answer is Vercel starting it, whatever it then loads.** On a preview deployment a new server took 1.31 seconds to reach the first line of work for `/`, and 0.92 for a small route on a server of its own. Once up, either took 0.15 to 0.2.
- **"Which place index is loaded?" read every place.** `select max(version) from places` had no index: 100,704 rows, 125 ms on the test database, once a minute on every server and at every new server's first request. (Timed with `EXPLAIN ANALYZE` it read as 5.2 seconds: that database's clock is slow to read, and the figure is the timing's own cost. `timing off` gives the 125 ms.)
- **Three parts of one page each looked the search's place up**: its title, its homes and its map's pins. Each opened a transaction, even when the areas were already in memory, and at a new server each read all 3,074 areas for itself.
- **Every anonymous request asked the sign-in library who was signed in**, though it carried no session cookie.
- The minute tick is running on the test copy (`cron.job`). It has a server of its own (its time limit differs, and Vercel groups routes by their settings), so it keeps only itself awake.
- **Connections were closed by a timer that a suspended server doesn't run.** The pool lets an idle connection go after five seconds. Vercel suspends a server between requests, and a suspended server's timers stop: the connection stays open, and may be dead when the server is woken for the next request. This is the likeliest cause of the 6.7 seconds, which came a minute after other requests to the same deployment. It isn't proven.

## Decision

### Kept: the changes that are right whoever hosts Gaff

- **`places_version_idx`** on `places(version)` (migration 0052): the version is read from the index's last entry.
- **The areas are read once for a server.** Every request waiting on them shares the one reading (`areas()` in `src/server/places/places.ts`), and kept areas are handed over without a query or a transaction.
- **A search's place is looked up once while a page is drawn** (`resolveSearch`, with React's `cache`).
- **No session cookie, nobody signed in** (`hasSessionCookie`, `src/domain/auth/session.ts`): `currentSession()` answers without asking the sign-in library or the database. With a cookie, the library decides, as before.

### Added: Vercel's own way to hold a database pool

`attachDatabasePool` from `@vercel/functions` (`src/db/client.ts`). It keeps a server up for the few seconds the pool needs to close its idle connections before the server is suspended, so no request is handed a connection that died while the server slept. It is what Vercel documents for a pool on its functions, and it does nothing anywhere else. A new dependency, from a vendor already approved (rule 10); it handles no data.

It does not make connections last between requests. The five-second idle limit stays.

### Added: one line that says where the time went

Each server logs once, at its first answer of the search page: `{"at":"first_answer","ms":{…}}`, milliseconds since the process began, by fixed names: `ready` (start-up done, `src/instrumentation.ts`), `db_asked`, `db_connected`, `page_code` (the search page's code loaded), `page` (its first request began), `person`, `search`, `homes` (`src/server/ops/cold.ts`). Nothing about the request or the person (rule 8). On Vercel it is in the deployment's runtime logs.

### Tried, measured and taken out

- **Loading Claude's client libraries and the sign-in library only when called.** They were about half the first screen's server code (2.9 MB and about 2 MB of 10). On Vercel a new server's time to its first line of work went from 1.31 seconds to 1.26. A twentieth of a second didn't pay for a provider that loads itself, imports that hide in functions, and a test to hold them there.
- **A request from the minute tick to keep the public pages' servers awake.** It would have hidden the second Vercel takes to start a server, at two requests a minute for ever. It is a way round the host, and the host sells the real thing.
- **Opening the database connection as a server starts.** Never measured, and it opens a connection outside any request, which is what the pool helper is there to prevent.

### The host's to solve: Vercel Pro

The second a new server takes to start is Vercel's. Sean will move the project to Pro. Before paying, confirm on Vercel's Fluid compute page that Pro keeps a production server started for each function: that is the feature this decision rests on, and it couldn't be confirmed from Vercel's documentation while this was written. Pro also opens Vercel's own function timings, which may be a paid extra on top.

## Not done, and likely the real long-term answer

Every page is drawn on demand by a function in Dublin, the public first screen included, which is why a sleeping server is felt at all. The usual way for a public marketplace page is to serve the anonymous page from the CDN and fill in what is personal (the hearts, the account menu) afterwards: a visitor's first paint then doesn't wait on a function. It is a piece of work of its own: the page reads cookies and the "near you" headers on the server today, and both would move. Not sized. To be decided once Pro and the `first_answer` lines show what is left.

## Consequences

- Until the project is on Pro, a visitor after a quiet spell still waits about a second longer for a server to start. Nothing here changes that.
- A warm page makes two fewer transactions; a new server up to six fewer, and reads the areas once.
- A server stays up about five seconds after its last request, to close its connections.
- **What this adds up to isn't known until it is deployed.** After the first deployment: open the test copy after ten quiet minutes, and read the `first_answer` lines.
