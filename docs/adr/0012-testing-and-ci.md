# ADR-0012: Testing and CI

- Status: Accepted. Amended on 14 and 16 December 2026: see the notes at the end.
- Date: 2026-10-31

## Context

The product's value is getting Irish rules right. A regression in a compliance rule is an incident, not a bug. Two part-time founders can't hand-test every flow before each release.

## Decision

**For each requirement:** tests for the rule first, then the code, then the screen.

| Layer | Tool | What it covers |
| --- | --- | --- |
| Domain unit tests | Vitest | Pure rules: criteria, ranking, rent rules, capacity, reminder times across clock changes, Irish date and euro formatting, parsing, merging duplicates |
| Integration tests | Vitest + real Postgres | Use cases, events written, row-level security between organisations, jobs, the inbound pipeline from fixture emails |
| Compliance suite | Vitest | The PRD's Principles and Compliance rules as tests: no free-text criteria, no renter decision without a person, AI can't write fixed-wording messages, first reply discloses the AI, event payloads hold no personal data, no payments on renter pages, staged data |
| End-to-end | Playwright + axe | Journeys through real screens; WCAG 2.2 AA checks on every page; renter pages at phone size; screenshots for review |
| AI evals | Script against the real model | Golden questions, injection attempts, protected-ground questions, questions outside the facts; run on demand and before prompt or model changes |
| Design tokens | Vitest | Token file valid; generated CSS up to date; contrast pairs pass in both themes |

- Test names start with the requirement ID (`R10: …`), so coverage can be traced back to the PRD.
- `pnpm check` runs typecheck, lint (ESLint, Stylelint, Prettier), the tokens check, unit and integration tests, and the build. `pnpm test:e2e` runs Playwright.
- **CI (GitHub Actions)** runs all of it on every push, with a Postgres service container. The real-model AI evals are excluded because they need credentials and cost money.
- Only synthetic data in tests, fixtures and CI. Real renter data never leaves production.

## Consequences

- Slower to write than code alone, but each rule is pinned down in one place.
- Integration tests need Postgres locally (`pnpm db:start` uses the local install, or Docker).

## Alternatives considered

- **Mocked database in tests.** Faster, but it can't prove row-level security or SQL behaviour.
- **Jest.** Vitest is faster and handles TypeScript and ES modules without setup.

## Note added on 14 December 2026 (CI in ten jobs)

The decision stands: every check runs in CI, on synthetic data, with a Postgres service. What changed, and supersedes "on every push" above (this record is otherwise left as it was written):

- **One run for each commit.** A pull request from a branch of this repository is already checked by that branch's push, so its own run does nothing. A pull request from a fork still runs.
- **A branch that differs from the default branch only in Markdown under `docs/` isn't checked.** Prettier leaves `docs/` alone and no test reads a Markdown file there. `docs/design-tokens.json` is not Markdown, so a change to it is checked. A test that starts to read a Markdown file under `docs/` must take this rule out of `.github/workflows/ci.yml` first.
- **Ten jobs side by side:** the types, lint and unit tests; the integration tests; and the journeys in eight parts, each with its own database. A journey file goes to a part by how long it took last time (`tests/e2e/timings.json`, `scripts/ci/shards.ts`), so the parts are the same length. A new file counts as a typical one until it has been timed.
- **The types are checked once.** `pnpm typecheck` runs in the first job; the eight builds for the journeys skip the check (`BUILD_SKIP_TYPECHECK=1`, set only in the workflow). `pnpm check` on a developer's machine, and every deployment, still check the types as they build.
- **Journeys run side by side on one machine, each in a lane of its own** (added later the same day). They used to run one at a time because they share a database: Search shows every journey's homes, `/internal` counts everyone's, and sign-in is limited by network address. Now each Playwright worker has its own database and its own `next start` on its own port, worked out in `playwright.config.ts` from the number Playwright gives the worker. The first lane's database is built whole (the migrations and the place index) and the others are copies of it. `E2E_WORKERS` says how many: three where there are four processors or more, and two in CI, where three on a four-processor runner made each journey a third slower on average and one ran out of time. A test is allowed sixty seconds, not thirty, when journeys share a machine. The tests in one file still run in order, in one lane. The split into parts follows the order Playwright starts files in (`partSeconds` in `scripts/ci/shards.ts`).
- **Every part says how long each file took** and what needed a second try, on the run's page. To bring the timings up to date from a run: `gh run download <run id> --pattern 'e2e-timings-*' --dir /tmp/timings`, then `pnpm exec tsx scripts/ci/e2e-timings.ts write $(find /tmp/timings -name results.json)`.

## Note added on 16 December 2026 (every journey runs in CI, not on the machine that made the change)

Q76. The journeys had grown to 237 in 52 files: fifteen minutes on one machine, three at a time, and five minutes in CI's eight parts. The rule was to run them all on the machine before saying a change was done, so every change ran them twice and waited for the slower run.

- **Before pushing:** `pnpm check`, and the journey files for the screens the change touches.
- **CI runs every journey, for every push.** A change is done when CI is green on its last commit, and nothing merges before that.
- **What is given up:** a journey broken by a change to something else is found about five minutes after the push, not before it.
- The whole suite still runs on one machine when asked for, or where there is nowhere to push.
