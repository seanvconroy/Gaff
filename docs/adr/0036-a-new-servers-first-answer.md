# ADR-0036: A new server's first answer: the public pages' servers kept awake, less for a new one to do, and one line that says where the time went

- Status: Accepted (Sean, 14 December 2026: "fix the cold start", open question Q68). Adds to [ADR-0014](0014-vercel-supabase-approved-vendors.md) and [ADR-0035](0035-search-near-you-prices-on-the-map-and-speed.md). Changes how [ADR-0017](0017-one-ai-provider-with-usage-budget-and-switches.md)'s provider is loaded, not what it does.
- Date: 2026-12-14

## Context

On the test copy the first request to a new server took 6.7 seconds to answer once, and between 0.6 and 1.4 after a few quiet minutes; a warm one takes 0.3 (Q68). With one visitor at a time, most visits meet a new or idle server.

Vercel's own timings need a paid plan, and a preview deployment of a branch has no database settings, so the whole path can't be timed outside production. What could be found:

- **The first screen's server code was about 10 MB of source in 104 files**, loaded before a new server's first answer. 2.9 MB of it was Claude's client libraries and about 2 MB the sign-in library with passkeys, neither of which is used to draw the page for a visitor:
  - `page → enquiriesNeedingThem → … → ask-to-view → draft → runAi → adapters/ai → @anthropic-ai/sdk`;
  - `page → currentPerson → member → auth → better-auth, @better-auth/passkey`.
- On a preview deployment, a new server took about **1.3 seconds** to load that code for `/` and reach its first line of work, and 0.9 for a small route.
- **"Which place index is loaded?" read every place.** `select max(version) from places` had no index: 100,704 rows, 125 ms on the test database, once a minute on every server and at every new server's first request. (Timed with `EXPLAIN ANALYZE` it read as 5.2 seconds: that database's clock is slow to read, and the figure is the timing's own cost. `timing off` gives the 125 ms.)
- **Three parts of one page each looked the search's place up**: its title, its homes and its map's pins. Each opened a transaction, even when the areas were already in memory, and at a new server each read all 3,074 areas for itself.
- The minute tick is running on the test copy (`cron.job`), so a server is usually up. It doesn't keep the first screen's own code loaded, or a connection open: connections are let go after five quiet seconds, as Vercel advises for functions that are suspended between requests.

## What a preview deployment showed

A preview has no database, so a request fails at its first line of real work. How long a new server takes to get that far can still be timed, before and after the changes below:

| | Before | After |
| --- | --- | --- |
| `/` on a new server | 1.31 s | 1.26 s |
| `/api/search/card` on a new server (a small route, on a server of its own) | 0.92 s | 0.93 s |
| either, once the server is up | 0.15 to 0.2 s | the same |

So about a second of a new server's first answer is Vercel starting it, whatever it then loads: halving the first screen's code moved it by a twentieth of a second. That second can't be shortened from Gaff's side. It can be met less often.

## Decision

### The public pages' servers are kept awake

- The minute tick has a server of its own (its time limit differs, and Vercel groups routes by their settings), so it kept only itself awake.
- After each tick, on Vercel, Gaff asks for two things on its own address: `/`, which is the pages' server and runs the search's whole path, and `/api/awake`, the smallest route there is, beside the ones the map and the search bar call (`keepAwake`, `src/server/ops/awake.ts`). After the tick's answer, so jobs are never held up.
- The requests name themselves (`Gaff-keep-awake`), are answered as a robot's (the list alone; no map, no "near you", nothing counted) and carry nothing about anyone.
- `KEEP_AWAKE=off` stops it. It does nothing off Vercel.
- Cost: two requests a minute, about 86,000 a month, each a few milliseconds of work.
- What it doesn't cover: the first minute after a deployment, a second server started under load, and a page's own code the first time it is opened on a server (a home's page, say).

### Less code before the first answer

- **Claude's client libraries load when a call is made.** `aiProvider()` (`src/adapters/ai/index.ts`) returns a provider that imports `./claude` and `./clients` at its first call and keeps them. What a call's record needs beforehand (the provider's name, the model, a prompt's version) is known without them: the versions moved to `src/adapters/ai/prompts/versions.ts`.
- **The sign-in library loads for someone who is signed in.** `currentSession()` looks for the session cookie first (`hasSessionCookie`, `src/domain/auth/session.ts`). With none, nobody is signed in: no library, no database. With one, the library is imported (`loadAuth`, `src/server/auth/load.ts`) and decides, as before. The sign-in screens and routes import it directly, as before.
- **Code for signed-in people loads for them.** The shell's counts (`nav-counts`) and a renter's "does a home need you?" are imported where a signed-in person is known.
- The first screen now loads 233 of Gaff's own files, not 349, and neither library.
- **A test holds it** (`tests/compliance/first-screen-code.test.ts`): it walks what loads with each public page (the first screen, a place's page, a home's page, the map's two routes) and fails if Claude's libraries, the sign-in library, the photo library or the job queue are among it.

### The place index

- `places_version_idx` on `places(version)` (migration 0052): the version is read from the index's last entry.
- The areas are read once for a server: every request waiting on them shares the one reading (`areas()` in `src/server/places/places.ts`), and kept areas are handed over without a query or a transaction. The once-a-minute look is two plain queries.
- A search's place is looked up once while a page is drawn (`resolveSearch`, with React's `cache`).

### Begun at start-up

`src/instrumentation.ts` runs as a server starts. It begins reading the areas, which opens the first database connection, and doesn't wait: the connection and the areas are ready, or on their way, while the first page's code loads. If it fails, the first request does the work itself and reports what is wrong. It runs on Vercel only, and not while the app is being built: a local server stays up, and the journeys make its database again after it has started.

### One line that says where the time went

Each server logs once, at its first answer of the search page: `{"at":"first_answer","ms":{…}}`, milliseconds since the process began, by fixed names: `ready` (start-up done), `db_asked`, `db_connected`, `page_code` (the search page's code loaded), `page` (its first request began), `person`, `search`, `homes` (`src/server/ops/cold.ts`). Nothing about the request or the person (rule 8). On Vercel it is in the deployment's runtime logs.

## Considered, and not done

- **`@vercel/functions`' `attachDatabasePool`**, so connections can be kept longer between requests. It is Vercel's own advice for this, and a new dependency. Worth doing if the log line shows `db_connected` is still most of a first answer.
- **A paid Vercel plan.** Pro keeps a production server started for each function, which is this problem solved by the host. Sean's, when there is a pilot.
- **Reading the list and the map's pins in one query.** They are the same homes when the search has no map area. A saving of one transaction on a warm server.

## Consequences

- An AI call's first use on a server loads the libraries then: a few hundred milliseconds on a call that takes seconds.
- A request with a session cookie that is no good still loads the sign-in library and asks the database, as before.
- A change to the place index is seen by a running server within a minute, as before.
- A visitor after a quiet spell should now meet a server that is up: about 0.3 seconds to the first byte, not 1.3 or more.
- **What a new server's first answer adds up to isn't known until this is deployed.** Measured: Vercel's own start, about a second, unchanged; the version check from 125 ms to under one; two fewer transactions for a warm page and up to six fewer at a new server; the connection opened during loading, not after it. The 6.7 seconds seen once isn't explained by any of these, and may have been the database under another load at that moment. The first deployment's `first_answer` lines say.
