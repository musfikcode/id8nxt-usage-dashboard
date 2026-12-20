# Service Usage Dashboard — ID8NXT Take-Home

A 30-day usage dashboard for eight services: a small TypeScript API plus a
single dashboard page, built to answer three questions at a glance:

1. **What needs attention?** How many services are over the 1% error budget,
   and which is worst.
2. **What does it cost?** 30-day spend, week-over-week trend, and cost per
   1k requests.
3. **How does it feel?** Overall error rate and request-weighted p95 latency.

Filter by service (dropdown, or click a table row) and every number, the
chart, and the table scope to that service.

## Run it

Requires Node 20+.

```bash
npm install
npm test          # aggregation + API tests (node:test)
npm run build     # typecheck + build the dashboard into dist/
npm start         # API + dashboard on http://localhost:8787
```

For development with hot reload, run the API and Vite side by side:

```bash
npm run dev          # Hono API on :8787 (tsx watch)
npm run dev:client   # Vite on :5173, proxies /api to :8787
```

## Stack

- **API:** Hono on Node (`@hono/node-server`) — tiny, typed, same framework
  family I use in production projects.
- **Page:** React + Vite, one component file, hand-rolled SVG chart (no chart
  library for two series), plain CSS.
- **Types:** shared `src/shared/types.ts` so API and page agree on shapes.
- **Tests:** `node:test` via `tsx` — no test-framework dependency.

In production the API serves the built dashboard from `dist/`, so deployment
is one process on one port (`PORT` env var respected).

## API

| Endpoint | Description |
| --- | --- |
| `GET /api/services` | The eight service names |
| `GET /api/summary?service=all\|<name>` | Decision numbers for the scope |
| `GET /api/timeseries?service=all\|<name>` | One point per day (30) |
| `GET /api/breakdown` | Per-service totals, sorted by error rate |

Unknown services return `400` with a JSON error.

## Data

Deterministic seed data (`src/server/data.ts`): 30 days × 8 services
(api-gateway, auth, billing, search, notifications, media, analytics,
recommendations), each with requests, errors, p95 latency and cost. A seeded
PRNG (mulberry32) plus per-service profiles, weekly seasonality, growth, and
three deliberate incidents make every run identical — dashboard, tests and
screenshots always agree. In a real system this module is the only thing that
changes: swap the generator for a query against the metrics store.

## Decisions & tradeoffs

- **Decision numbers first.** The headline cards are chosen to drive an
  action (fix the services over budget; watch cost trend), not vanity totals.
  Raw totals live in the card subtext and the table.
- **p95 is request-weighted across days.** A true p95 needs raw latency
  samples; weighting daily p95s by requests is the honest approximation from
  daily aggregates, and it is labelled as weighted in the API.
- **Aggregation is pure and separate from HTTP** (`aggregate.ts`), so the
  math is unit-tested without spinning up a server, and the API layer stays a
  thin validation + JSON shell.
- **No database, no chart library, no CSS framework.** For a 60-minute scope
  those add install/ops weight without changing what the page proves.
- **One repo, one process in prod.** Simpler to review and deploy than
  splitting API and frontend hosting for a take-home.

## With more time

- Date-range picker and comparison vs the previous 30 days.
- Alert annotations on incident days; error-budget burn-down per service.
- Real data source (Postgres/ClickHouse) with the same aggregation contract,
  plus caching headers / ETags on the API.
- Per-service drill-down route, CSV export, and keyboard-accessible chart
  tooltips.
- CI (typecheck + test + build) and a deployed demo link.

## AI tooling note (honest)

The brief asked to set up Codex and note how AI tooling was used. This
project was built with an AI coding assistant (Muse) directed by me:
I set the scope, stack and decision numbers; the assistant generated the
initial code, seed data, tests and this README, and I reviewed the structure,
ran the tests/build, and verified the dashboard behaviour before submitting.
No code was copied from other candidates or prior solutions. I can walk
through any part of the codebase and explain or modify it live.
