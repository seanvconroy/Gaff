# ADR-0036: A new server's first answer: what was measured, what was kept, and what is the host's to solve

- Status: Accepted (Sean, 14 December 2026, open question Q69). Adds to [ADR-0014](0014-vercel-supabase-approved-vendors.md) and [ADR-0035](0035-search-near-you-prices-on-the-map-and-speed.md).
- Date: 2026-12-14

## Context

On the test copy the first request to a new server took 6.7 seconds to answer once, and between 0.6 and 1.4 after a few quiet minutes; a warm one takes 0.3 (Q69). With one visitor at a time, most visits meet a new or idle server.

Sean, the same day, after a first round of changes: "I'm hesitant to make a bunch of short-sighted changes for the sake of it, I want to optimise following best practices. If that means getting Vercel Pro, then I'm happy to do that." So this records what was tried, what the measurements said, and which changes stayed.

Vercel's own timings need a paid plan, and a preview deployment of a branch has no database settings, so the whole path can't be timed outside production. What could be measured:

- **About a second of a new server's first answer is Vercel starting it, whatever it then loads.** On a preview deployment a new server took 1.31 seconds to reach the first line of work for `/`, and 0.92 for a small route on a server of its own. Once up, either took 0.15 to 0.2.
- **"Which place index is loaded?" read every place, and this was the stall.** `select max(version) from places` had no index: 100,704 rows, read once a minute on every server and at every new server's first request. Run once by hand on a quiet database it took 125 ms, which hid it. The database's own record of every run (`pg_stat_statements`, read on 14 December 2026, once Vercel Pro had been bought and the question reopened) says otherwise: 832 runs, 2.7 seconds on average, 18.5 at worst. Vercel's figures for the same day agree: the slowest first byte was 8.6 seconds for `/`, 7.8 for `/api/places`, 7.2 for `/api/search/points` and 5.2 for `/api/search/count`, the four routes that read the place index, and 2.0 or less for every route that doesn't.
- **Three parts of one page each looked the search's place up**: its title, its homes and its map's pins. Each opened a transaction, even when the areas were already in memory, and at a new server each read all 3,074 areas for itself.
- **Every anonymous request asked the sign-in library who was signed in**, though it carried no session cookie.
- The minute tick is running on the test copy (`cron.job`). It has a server of its own (its time limit differs, and Vercel groups routes by their settings), so it keeps only itself awake.
- **Connections were closed by a timer that a suspended server doesn't run.** The pool lets an idle connection go after five seconds. Vercel suspends a server between requests, and a suspended server's timers stop: the connection stays open, and may be dead when the server is woken for the next request. No stall was traced to this; it is a known fault of pools on functions, with a documented cure.

## Decision

### Kept: the changes that are right whoever hosts Gaff

- **`places_version_idx`** on `places(version)` (migration 0052): the version is read from the index's last entry. This is the fix for the stall.
- **The areas are read once for a server.** Every request waiting on them shares the one reading (`areas()` in `src/server/places/places.ts`), and kept areas are handed over without a query or a transaction.
- **The areas lie side by side in the table** (migration 0053, `src/server/places/load.ts`). After the stall went, a new server's first search or suggestion still spent about a second reading the 3,074 areas: read on 14 December 2026, they were spread over 2,230 pages of the table, and from cold that reading took 1.1 seconds (4 milliseconds once warm). The cause was the loader: every deploy wrote every curated place and every landmark again, changed or not, and each writing moved the row. Now a refresh writes only a row that differs, a load writes the areas first, and the migration puts the loaded ones together once (`CLUSTER`). They fit on about 70 pages.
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

The second a new server takes to start is Vercel's. Sean moved the project to Pro on 14 December 2026: its plan lists "Cold start prevention", and its function timings are what found the stall above. Whether a production server is now kept started is to be seen in those timings after the next deployment.

## Not done, and likely the real long-term answer

Every page is drawn on demand by a function in Dublin, the public first screen included, which is why a sleeping server is felt at all. The usual way for a public marketplace page is to serve the anonymous page from the CDN and fill in what is personal (the hearts, the account menu) afterwards: a visitor's first paint then doesn't wait on a function. It is a piece of work of its own: the page reads cookies and the "near you" headers on the server today, and both would move. Not sized. To be decided once Pro and the `first_answer` lines show what is left.

## Consequences

- The stall goes when migration 0052 is deployed, and not before: the test copy still runs the old check.
- A warm page makes two fewer transactions; a new server up to six fewer, and reads the areas once.
- A deploy with nothing new in the place index writes nothing to it. An integration test holds that (`tests/integration/m56-places.test.ts`).
- A server stays up about five seconds after its last request, to close its connections.
- **To check after the first deployment:** the slowest first byte for `/` in Vercel's function timings (it was 8.6 seconds), the `first_answer` lines, and `select max(version) from places` in `pg_stat_statements` (it should take about a millisecond).
- The test database is slow at reading a whole table (2.7 seconds for a hundred thousand short rows). Nothing on a visitor's path does that now. Worth looking at its size before a pilot.
