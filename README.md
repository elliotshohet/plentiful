# Plentiful

A light-only local-shopping marketplace with 20 fictional storefronts, mock accounts, saved-card checkout, reward credit, receipts, wallet/profile controls, merchant confirmation, and a read-only admin dashboard. Two original merchants and their historical records remain in the database. No real funds, card details, authentication, messages, or bank settlement are involved.

## Set up locally (including instructions for another agent)

Use Node.js 22.9+ (CI uses 24), npm, and PostgreSQL 17. Docker Compose supplies the local database.

```sh
npm ci
cp .env.example .env.local # only if it does not already exist
# Preserve existing volumes and .env.local settings.
docker compose up -d
npm run db:migrate
npm run db:seed
npm run dev
```

Open [localhost:3000](http://localhost:3000). For a production-mode local demo, run `npm run build` then `npm start`.

The fallback DATABASE_URL is `postgresql://gather:gather@localhost:5432/gather`. Next.js reads .env.local; CLI scripts use an exported DATABASE_URL or this fallback. For a custom database, export the same URL before migration, seeding, reconciliation, and tests. Never reset volumes to resolve a migration error.

Migrations run explicitly under an advisory lock and record SHA-256 checksums in schema_migrations. `db:seed` also runs migrations for convenience, then adds missing fixtures without overwriting balances or profiles. Request handlers check readiness but do not execute DDL or seed data. A runtime database role can have SELECT/INSERT/UPDATE privileges without CREATE/ALTER; setup and test roles need their additional privileges. Read [AGENTS.md](AGENTS.md) before changing financial code.

| Route | Purpose |
| --- | --- |
| / and /marketplace | Discover merchants, select offers, review and pay a bill |
| /account | URL-backed Orders, Wallet, Profile, Settings, and receipts |
| /merchant | Scoped merchant bills, payment splits, confirmation time |
| /admin | Read-only operations overview, payments, customers, merchants, audit |
| /demo | Workspaces and deterministic failure/success scenarios |
| /checkout | Redirect to the shared storefront checkout |
| /api/health | Database/schema readiness and correlated response |

## Demo identities

All use password `plentiful-demo`. Account buttons fill sample credentials; these are publicly selectable identities, not authentication.

| Name | Email | Fresh database credit |
| --- | --- | --- |
| Alex Morgan | alex@example.test | $42.00, earned from two historical visits |
| Jordan Lee | jordan@example.test | $36.00 opening credit |
| Taylor Chen | taylor@example.test | $0.00 and empty history |

Existing balances can differ. Each identity has fictional saved cards. Profile changes persist, including the email used for demo sign-in. Avatar presets, default card, automatic credit preference, and an illustrative updates preference are supported. No messages are sent. API account IDs provide ownership consistency, not access control; run with fictional data locally.

## Walk through checkout

1. Sign in as Alex, search Daybreak Coffee, choose the $18 tasting flight, quantity 2.
2. Apply $10 credit and review: $36 total, $26 card charge, $7.80 earned credit. With a fresh Alex account, the resulting balance is $39.80.
3. Expand **Demo payment controls**, select decline, and pay. One durable declined attempt is stored; credit stays unchanged. Select approval and retry with a new request reference.
4. The receipt shows merchant, bill/payment references, immutable item snapshot, funding split, and earned credit. The header wallet refreshes independently. Open Orders to view it again.
5. Find the same bill in Merchant view. Use max on another affordable bill for a zero-card payment that earns zero credit.
6. Open Demo tools for delayed approval, lost success response, offline preview, empty account, or synthetic audit-attention examples. Lost response commits once, then offers **Recover payment receipt**; reload and recover the exact original receipt.

Prices include taxes, with no extra fees; quantity is 1–5. Quotes are server-priced drafts with a one-day expiration. Edit bill cancels the prior quote; cancellation preserves its audit record. Legacy pending bills remain payable. Closing a modal retains unfinished intent; cancelled/expired drafts cannot be charged. Fully credit-funded bills ignore card-decline simulation because no card processor is needed.

## Accounting and recovery decisions

- `lib/commerce.ts` is the single financial service. Integer cents and `lib/rewards.ts` compute `floor(card cents × 30 / 100)`; credit-funded amounts earn nothing. Catalog price, quantity, account, card selection, and available credit are validated server-side.
- Customer/bill row locks serialize competing redemptions. Unique payments and immutable signed ledger events prevent duplicate funding. Deferred checks reject incomplete payments, paid bills without payments, and negative balances at commit.
- Customer-scoped idempotency references bind to bill, credit, saved card, and simulated outcome. Exact replay returns its saved receipt; changed payloads conflict. A paid bill returns its original receipt.
- Checkout separates review, submitting, decline, uncertain result, and confirmed receipt. On uncertain transport, timeout, malformed response, or reload, the original payload/reference remain frozen. Recovery bypasses validation against a newly reduced wallet balance. Confirmed declines allow a new reference.
- Receipt confirmation and wallet refresh are independent: a refresh failure cannot turn a confirmed payment into a failed payment. Shared account requests use cancellation/generations so old responses cannot overwrite mutations or switched accounts; visible stale data has retry controls.
- Profile/settings patch allowed columns only and show failed/unsaved changes. They never replace financial records.
- Historical merchant names, USD currency, totals, line items, and receipt responses are snapshots. Renaming a merchant does not rewrite old receipts.
- localStorage contains only the demo account selection; sessionStorage contains a versioned, validated recoverable checkout intent. Financial records and reward balances live in PostgreSQL.

## Records, operations, and preservation

`GET /api/reports` provides bounded server filtering/search, dates, customer/merchant scopes, exact filtered totals, and keyset pagination for payments, bills, customers, merchants, attempts, and ledger events. Ordering includes microsecond timestamps plus IDs. Account payloads contain only the latest 25 summaries plus all-time totals; record browsers can reach older history. Admin overview is global and its recent activity is limited to five; individual report requests use their own consistent repeatable-read snapshots and display freshness. Reports are not a continuously synchronized cross-page snapshot. The legacy `/api/merchants` URL redirects to the bounded bills report; active merchant UI uses scoped reports.

Reconciliation includes mismatched funding/ledger events, paid bills missing payments, and negative balances. Monetary SQL sums are parsed exactly and must fit safe integer cents; an oversized aggregate returns a service error instead of losing precision. Pool connection/statement/lock timeouts bound work. Requests have 256KB body limits, X-Request-ID, no-store responses, and JSON diagnostic logs; payment logs correlate bill and payment references. Client requests time out after 12 seconds and retain uncertain payment references.

Earlier browser account archives remain under their original key. The sign-in import action validates accounting, transactionally creates separate `(imported)` accounts and unique demo emails, and preserves original JSON in browser_imports. Identical reimports replay; changed archives are rejected. Never combine their credit with an existing identity or remove original archives.

## Verification

```sh
npm test
npm run test:integration
npm run build
npm run typecheck
npx playwright install chromium
npm run test:ui
npm run db:reconcile
npm run test:performance
npm run db:restore-check
npm run format:check
```

Integration/browser/performance scripts create and drop their own databases: their PostgreSQL role needs CREATEDB. Do not bypass these wrappers against application data. Browser checks start a production server on port 3137. If using an existing browser, set `CHROMIUM_EXECUTABLE=/path/to/chrome`. `db:restore-check` uses Docker's postgres:17-alpine native dump/restore tools (Linux host networking), exports a consistent read-only source snapshot, restores to a separate database, compares counts/balances/reconciliation, and removes only its temporary database/files. This rehearsal is not a retained backup policy.

- Unit coverage: reward splits, floor rounding, invalid amounts, safe-integer boundaries.
- PostgreSQL integration coverage: catalog pricing, idempotency fingerprints, concurrent duplicates and competing redemptions, declines, rollback, ownership, profile isolation, immutable accounting, browser imports, cancelled drafts, receipt snapshots, orphan paid bills, >500-record filtering/cursor precision, HTTP limits, restart preservation, populated legacy migration, and runtime checkout without DDL privileges.
- Independent browser specs: card-only/mixed/full-credit response-loss recovery, malformed success, wallet-refresh failure after confirmation, decline/retry and draft edits, merchant confirmation, account switching with delayed responses, failed/successful profile saves, URL navigation/search/reload, keyboard skip/navigation, axe scans, and responsive pages at 320/768/1440 CSS pixels. A 320px viewport models layout reflow at 400% of a 1280px viewport; an additional 200% text-size check is included. It is not a manual browser zoom or screen-reader certification.
- CI config runs install, formatting, accounting, isolated integration tests, build/types, and Chromium browser tests; failed browser tests retain traces/screenshots. Remote CI execution is not claimed until pushed and run.

See [the readiness plan](docs/production-readiness-plan.md) for findings and implementation/verification status. Manual screen-reader testing, additional browser engines, deployment load testing, and real security/authentication remain outside the completed local checks.

## Structure, assumptions, and tradeoffs

Next.js/React/TypeScript and parameterized PostgreSQL SQL keep transactions explicit without an ORM. Tailwind v4, shared shadcn-style controls, Radix Dialog focus handling, and Lucide form the interface. Outfit is bundled locally through @fontsource/outfit, so runtime rendering needs no Google Fonts request. The official Plentiful wordmark and teal/mint light-only palette are retained. Motion respects reduced-motion preferences.

- `lib/db.ts`: bounded runtime pool and schema readiness; `lib/setup.ts` + `migrations/`: explicit additive setup.
- `lib/commerce.ts`, `lib/rewards.ts`: canonical accounting; `lib/reporting.ts`: validated bounded report queries.
- `lib/api-client.ts`, `lib/checkout-intent.ts`, `lib/use-account.ts`: timeout/protocol handling, recoverable intent, shared authoritative state.
- `lib/http.ts`, `lib/observability.ts`: input bounds, error categories, correlated logs.
- `components/marketplace/`: account and checkout; `components/ui/`: shared navigation, dialog, record browser, controls.
- `tests/browser/`, `tests/checkout.integration.ts`, `tests/rewards.test.ts`: independent browser/database/unit layers.

This remains a mock assessment prototype. Public workspace/account selection is intentional. Booking, POS, merchant bank settlement, refunds, real sign-in/payment processing, deployment, production secrets, distributed rate limiting, and persistent observability infrastructure are excluded. Substring reference search still scans matching indexed datasets; local measurements are not a production capacity guarantee. A real processor would require webhooks, reconciliation, and its own idempotency contract.

## Tools, verification evidence, and time

OpenAI Codex assisted with design, implementation, tests, and documentation. Dependencies are locked in package-lock.json. The wordmark came from [Plentiful Technologies](https://plentifultechnologies.com/); Outfit is distributed by Fontsource with its package license; icons are Lucide. No BrowserOS skill is required.

The prototype evolved across multiple requested revisions beyond the original assessment. Total active human work was not instrumented; do not claim a four-hour total or infer billable time from generated changes. Use the candidate's actual time log before submission/invoicing. The earlier readiness plan estimates describe prospective human effort, not measured time spent.

Local verification on December 16, 2026: clean lockfile install, 5 unit tests, 23 integration tests, 13 Chromium browser tests, production build, typecheck, and formatting passed. Detailed evidence is in the readiness plan. The 10,000-payment synthetic benchmark measured maximum query times of 6ms customer history, 3ms merchant bills, 54ms reference search, and 31ms admin overview across five runs on this machine. Backup/restore matched 5 existing payments, 5 bills, 11 ledger events, and 2,814 cents combined credit with zero accounting issues. All original payment snapshots and each existing customer's balance matched the pre-migration snapshot.
