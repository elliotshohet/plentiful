# Plentiful

A light-only Next.js marketplace featuring ten curated Los Angeles stores, email-code sign-in, customer rewards/wallet/profile, checkout, persistent orders, merchant confirmations, and read-only operations. All money and payment outcomes are simulated. Existing merchants and financial history are preserved.

**[Open the live demo](https://plentiful.vercel.app)** · Hosted on Vercel with a separate Neon PostgreSQL database. Sign in with any valid email and the prefilled `00000` code; all funds remain simulated.

[Quick start](#quick-start) · [Demo walkthrough](#a-five-minute-demo) · [Screenshots](#screenshots) · [Architecture](#architecture-and-data-model) · [Verification](#verification) · [Troubleshooting](#troubleshooting)

![Plentiful storefront with local stores and a clear 30% reward-credit example](docs/screenshots/01-marketplace.png)

## What is included

| Surface      | Working behavior                                                                                                                |
| ------------ | ------------------------------------------------------------------------------------------------------------------------------- |
| Customer     | Browse ten stores; select a service and quantity; apply credit; pay with a simulated saved card; revisit persistent orders      |
| Account      | Modal email-code sign-in, saved-card preference, avatar/profile editing, wallet and reward history                              |
| Merchant     | Assigned-store bills, paid/awaiting status, funding split and confirmation time                                                 |
| Admin        | Global accounting totals, searchable payments/customers/merchants, processing attempts, ledger and reconciliation               |
| Reliability  | Atomic accounting, customer/bill locks, idempotent receipt replay, durable declines, response-loss recovery and scoped sessions |
| Presentation | Responsive light-only layout, official wordmark, locally bundled Outfit, accessible dialogs, reduced-motion-aware transitions   |

No real money moves. The fixed code and three account buttons deliberately make the prototype easy to review; they are not production identity verification.

## Screenshots

These are captures of the actual production build on December 16, 2026, using fresh, isolated PostgreSQL fixtures. Amounts shown match the walkthrough below; your existing local balances may differ. Click an image to inspect it at full size.

| Sign-in modal                                                                                                                    | Mixed-payment review                                                                                                                     |
| -------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------- |
| [![User, Merchant and Admin email shortcuts in a modal](docs/screenshots/02-sign-in.png)](docs/screenshots/02-sign-in.png)       | [![A $36 bill split between $10 credit and $26 card, earning $7.80](docs/screenshots/03-checkout.png)](docs/screenshots/03-checkout.png) |
| **Persistent order**                                                                                                             | **Wallet**                                                                                                                               |
| [![Owned order page showing payment references and earned credit](docs/screenshots/04-order.png)](docs/screenshots/04-order.png) | [![Wallet with $39.80 available after the mixed payment](docs/screenshots/05-wallet.png)](docs/screenshots/05-wallet.png)                |

<details>
<summary>Orders, merchant confirmation, admin dashboard, and phone layouts</summary>

### Order history

![Searchable customer order history](docs/screenshots/09-orders.png)

### Merchant confirmation

![Juniper Hair Co. confirming a customer payment from the shared records](docs/screenshots/06-merchant.png)

### Admin operations

![Read-only admin totals, recent payments, and accounting status](docs/screenshots/07-admin.png)

### Mobile

<img src="docs/screenshots/10-mobile-storefront.png" alt="Plentiful storefront at a 390px phone width" width="300" /> <img src="docs/screenshots/08-mobile-order.png" alt="Persistent order and reward split at a 390px phone width" width="300" />

</details>

To regenerate the screenshots:

```sh
npm run build
npx playwright install chromium
npm run docs:screenshots
# Or use an installed browser:
# CHROMIUM_EXECUTABLE=/path/to/chrome npm run docs:screenshots
```

The capture script creates a temporary `plentiful_docs_*` database, seeds it, starts a production server on port 3140, walks the UI, saves PNGs under `docs/screenshots/`, and drops only its temporary database. It requires CREATEDB, does not change the application database, and can use a different port through `DOCS_PORT`. See [capture details](docs/screenshots/README.md). Store-photo generation remains pending; these screenshots accurately show the current illustration fallbacks.

## Quick start

These instructions work for a fresh checkout and for another agent continuing the project.

Requirements: Node.js 22.12+ (CI uses 24), npm, and PostgreSQL 17. Docker Compose supplies PostgreSQL locally.

```sh
npm ci
cp .env.example .env.local # only if it does not already exist
# Preserve existing environment settings and database volumes.
docker compose up -d
npm run db:migrate
npm run db:seed
npm run dev
```

Open [localhost:3000](http://localhost:3000). For a local production-mode demo, run `npm run build` then `npm start`.

Next.js reads `.env.local`; CLI migration/seed/test scripts use exported variables or defaults. The default DATABASE_URL is `postgresql://gather:gather@localhost:5432/gather`. `BETTER_AUTH_URL` defaults to `http://localhost:3000`; change it when using a different origin. `BETTER_AUTH_SECRET` has an explicitly local-only fallback in `lib/auth.ts`. No email-provider key or SMTP service is needed. Keep secrets out of Git.

`npm ci` and the build generate Prisma Client from `prisma/schema.prisma`. Generated code in `lib/generated/` is ignored; `npm run db:generate` regenerates it. Prisma 7 is pinned to the supported major for Better Auth's adapter. The Effect 3 override patches a development CLI dependency advisory.

**Database changes remain managed by the existing additive SQL runner**, including auth migration 004. `db:migrate` takes an advisory lock and verifies recorded SHA-256 checksums. `db:seed` also migrates, then adds missing fixtures without overwriting existing profiles, payments, or balances. Do not run `prisma db push`, destructive resets, or a second migration history against this database: SQL owns the financial triggers, partial indexes, and deferred checks. Request handlers never migrate or seed. Read [AGENTS.md](AGENTS.md) before changing accounting code.

## A five-minute demo

Use a fresh database for the exact numbers below. Existing seed accounts are never reset.

1. Open the storefront, find **Daybreak Coffee**, and select its $18 tasting flight with quantity **2**.
2. Choose **Continue to checkout**. In the modal, choose **User**, continue with the prefilled email, and verify the prefilled **00000**. No email is sent. Your selected service/quantity stay in place.
3. Apply **$10.00** reward credit, review, and select **Pay $26.00 by card**.
4. The persistent order page shows the split and earned rewards. Reload it, then use **Orders** to reopen the same purchase.
5. Open your wallet to see **$39.80** available. A later fully credit-funded payment earns no additional credit.
6. For merchant confirmation, make a customer purchase at **Juniper Hair Co.**, sign out, choose **Merchant** in the sign-in modal, and inspect that store's paid bill.
7. Sign out and choose **Admin** to inspect global totals, the matching payment, processing attempts and reward events.

| Mixed-payment calculation                 | Amount |
| ----------------------------------------- | -----: |
| Starting Alex credit                      | $42.00 |
| Bill total                                | $36.00 |
| Credit redeemed                           | $10.00 |
| Card charge                               | $26.00 |
| New credit: floor(2,600 cents × 30 / 100) |  $7.80 |
| Ending credit: $42 − $10 + $7.80          | $39.80 |

To investigate a failure, expand **Payment testing** on the review screen and choose **Decline payment**. Submit, confirm the unchanged balance, then approve and retry. **Approve then lose response** deliberately commits a payment before displaying recovery: reload and recover the original receipt rather than creating another payment. `/demo` also offers deterministic scenarios without exposing developer links in customer navigation. All scenarios use simulated funds.

## Email sign-in and sessions

1. Enter any valid email and select **Continue with email**.
2. The verification code is prefilled with **00000**; select **Verify & continue**. No email is sent.
3. An existing account is linked by its current email. An unknown email creates one customer account with zero credit and no orders.

Better Auth's email OTP plugin issues a five-minute challenge, permits five attempts, stores a hash, and creates a database-backed cookie session. Requests without a challenge, incorrect/expired codes, and expired/revoked sessions are rejected. Sign-out invalidates the session. Sessions last seven days; reloading does not require signing in again. Ordinary request/OTP limits remain enabled; isolated browser tests raise their limits so fixture sign-ins do not throttle unrelated tests.

This is deliberately **fixed-code prototype authentication**, not proof of email ownership. Anyone who knows a seeded email and the published code can select that identity. No real email delivery, real funds, credentials, or production access claims belong here.

| Identity                    | Email                 | Where to sign in                                        |
| --------------------------- | --------------------- | ------------------------------------------------------- |
| Alex Morgan, customer       | alex@example.test     | User button in the sign-in modal                        |
| Juniper Hair Co., merchant  | merchant@example.test | Merchant button in the sign-in modal                    |
| Plentiful Operations, admin | admin@example.test    | Admin button in the sign-in modal, or `/admin` directly |

Sign-in is always a modal over the current page/storefront, with User, Merchant, and Admin buttons that prefill the matching email. The email stays editable, and the verification code is prefilled with `00000`. Guest visits to protected pages open the same modal and retain a safe return path. Account profiles remain full pages after sign-in. New emails always receive the customer role; typing an email cannot grant merchant/admin access. Merchant and admin assignments are server-owned. Admin remains absent from header navigation; its requested account shortcut is inside the sign-in modal. Logged-in accounts visiting another workspace return to their own home. Merchants see only their assigned store's reports. Staff identities cannot create or fund customer bills.

Jordan (`jordan@example.test`), Taylor (`taylor@example.test`), imports, and all earlier records remain available with the same code. Seed balances on a fresh database: Alex $42 from two historical purchases, Jordan $36 opening credit, Taylor $0. Existing balances/profile emails can differ. Profile email/name edits update the linked auth identity in the same transaction; roles, sessions, orders, and financial records are not editable profile fields.

Session cookies are authoritative. localStorage contains only an account hint for cross-tab refresh, never a credential or financial source. Changing that hint cannot sign in as another account. sessionStorage stores a validated recoverable checkout intent. Customer account, payment, report, and order APIs validate the session and enforce account/role scope.

## Shopping and order flow

| Route                        | Purpose                                                                                     |
| ---------------------------- | ------------------------------------------------------------------------------------------- |
| `/`, `/marketplace`          | Ten featured stores, offers, and shared checkout                                            |
| `/account`                   | Email sign-in, wallet, profile/settings and account history                                 |
| `/about`, `/faq`, `/contact` | Product overview, expandable rewards help, and support/account shortcuts                    |
| `/orders`                    | Signed-in customer's searchable, paginated order history                                    |
| `/orders/[id]`               | Persistent order confirmation with bill/payment references, funding split and earned credit |
| `/merchant`                  | Assigned store's bills and payment confirmations                                            |
| `/admin`                     | Dedicated admin sign-in and read-only operations dashboard                                  |
| `/demo`                      | Developer scenarios, absent from product navigation                                         |
| `/checkout`                  | Redirect to the shared storefront checkout                                                  |
| `/api/health`                | Database/schema readiness                                                                   |

Guests choose a service and quantity first. **Continue to checkout** then opens a single email-code **modal**, prefilled with `alex@example.test` and still editable. Verification returns to the same service and quantity with account reward controls available. The customer does not pass through profile/account screens. After payment, navigation opens `/orders/[id]`; reloads and the Orders link retrieve the same persistent order. Signed-out order links retain a safe return path through sign-in. Customer order endpoints never return another customer's purchase.

To demonstrate mixed funding with fresh Alex: choose Daybreak Coffee's $18 tasting flight, quantity 2, and use $10 credit. Review $36 total, $26 card funding, $7.80 earned, and a resulting $39.80 balance. Expand **Payment testing** for approval, decline, delay, or deliberately lost response. Declines leave credit unchanged. A fully credit-funded payment charges no card and earns nothing. Sign in to Juniper's merchant account to inspect customer purchases made at Juniper.

Prices include taxes without added fees; quantity is 1–5. Quotes are one-day drafts. Editing cancels the prior quote without deleting its audit record. Closing a dialog preserves unfinished intent. Cancelled/expired drafts cannot be charged; original pending bills remain payable. Checkout clearly states that no real money moves.

## Architecture and data model

```mermaid
flowchart LR
    Browser[React UI and modal checkout] --> Routes[Next.js route handlers]
    Browser --> Auth[Better Auth email OTP]
    Auth --> ORM[Prisma 7 with PostgreSQL adapter]
    Routes --> Scope[Cookie session and role/account scope]
    Scope --> Commerce[Commerce service and mock processor]
    Scope --> ORM
    Commerce -->|Parameterized SQL and row locks| DB[(One PostgreSQL database)]
    ORM -->|Identity linking and owned order reads| DB
    Migrations[Versioned SQL migrations and idempotent seed] --> DB
```

There is one financial dataset. Prisma does not create a separate wallet, and browser storage does not determine balances or identity. React renders the server's confirmed financial state. Shared controls use the existing shadcn-style components and Radix Dialog focus management.

| Record                              | Purpose and invariant                                                                           |
| ----------------------------------- | ----------------------------------------------------------------------------------------------- |
| `auth_user`, `auth_session`         | Better Auth identity and durable cookie sessions; linked to a canonical customer                |
| `auth_verification`, `auth_account` | Hashed OTP challenges and framework account records; no email delivery or real card credentials |
| `customers`                         | Profile, role, assigned store, preferences and auth link; no mutable balance column             |
| `merchants`                         | Participating merchant identity; receipts keep a historical display snapshot                    |
| `bills`                             | Server-priced item/quantity quote; draft/pending/paid/cancelled/expired lifecycle               |
| `payments`                          | One immutable successful payment per bill, with total, card/credit split and earned credit      |
| `payment_attempts`                  | Customer-scoped reference, request fingerprint, outcome and saved response for exact replay     |
| `reward_ledger`                     | Immutable signed opening/earned/redeemed events; their sum is available credit                  |
| `browser_imports`                   | Original archived JSON and transactional import mapping, without merging balances               |
| `schema_migrations`                 | Ordered SQL versions and checksums recorded under an advisory lock                              |

Useful entry points:

```text
app/                         Pages and API routes
components/marketplace/      Account, bill review, payment and shared receipt UI
components/ui/               Header, modal, controls, paginated record browser
lib/auth.ts, lib/session.ts  Better Auth configuration, session scope and identity linkage
lib/prisma.ts                Shared Prisma client and PostgreSQL adapter
lib/commerce.ts              Canonical transaction engine and immutable order retrieval
lib/rewards.ts               Integer-cent calculation and validation
lib/reporting.ts             Validated, scoped, cursor-paginated reporting
lib/use-account.ts           Authoritative client account cache and request sequencing
lib/checkout-intent.ts       Validated unfinished-payment recovery intent
migrations/                  Additive SQL, including financial constraints and auth tables
prisma/schema.prisma         ORM mappings; generated client is ignored
scripts/                     Setup, isolated checks, restore rehearsal and screenshots
tests/                       Unit, PostgreSQL and independent Chromium scenarios
```

### API guide

| Endpoint                                         | Behavior                                                                     |
| ------------------------------------------------ | ---------------------------------------------------------------------------- |
| `POST /api/auth/email-otp/send-verification-otp` | Create the five-minute sign-in challenge; delivery is intentionally a no-op  |
| `POST /api/auth/sign-in/email-otp`               | Verify `00000` and create the session cookie                                 |
| `POST /api/auth/sign-out`                        | Invalidate the session and clear its cookie                                  |
| `GET /api/session`                               | Resolve the session and provision/link its canonical account exactly once    |
| `GET/PATCH /api/accounts/[id]`                   | Read or patch the current account's allowed profile fields                   |
| `POST /api/bills`                                | Validate catalog item/quantity and create an owned draft quote               |
| `DELETE /api/bills/[id]`                         | Cancel an owned draft without deleting its history                           |
| `POST /api/checkout`                             | Atomically approve/decline or replay a customer-scoped payment reference     |
| `GET /api/orders/[id]`                           | Return an owned immutable payment/bill snapshot; foreign orders return 404   |
| `GET /api/reports`                               | Apply server search, dates, status and pagination within the session's scope |
| `GET /api/admin`                                 | Admin-only global overview and reconciliation                                |
| `POST /api/accounts/import`                      | Validate and preserve earlier archives as separate identities                |
| `GET /api/health`                                | Database/schema readiness; it does not migrate or seed                       |

Expected application errors use 400 for validation, 401 for sign-in, 402 for declines, 403 for role restrictions, 404 for missing/foreign records, 409 for conflicts and 503 for retryable infrastructure failure. A decline leaves a durable attempt but no reward change. An unreadable or interrupted success is uncertain even if its HTTP status was 200; the client preserves its original reference.

## Financial correctness and persistence

- `lib/commerce.ts` remains the single financial service. `lib/rewards.ts` uses integer cents and `floor(card cents × 30 / 100)`; reward-funded amounts never earn more rewards. Catalog price/quantity/card/ownership/available credit are validated server-side.
- Customer/bill row locks serialize competing redemptions. A transaction records payment, signed earned/redeemed ledger events, bill status, and the processing attempt atomically. Unique payments and deferred reconciliation checks reject duplicate/incomplete funding and negative balances.
- Customer-scoped idempotency references bind to the submitted bill, credit, saved card, and outcome. Exact retries replay the saved response; changed submissions conflict. A paid bill returns its original receipt.
- Transport, timeout, malformed success, server errors, and session expiry preserve the frozen payment reference/payload for recovery, even if the current wallet balance changed. Confirmed declines are durable attempts and retry with a new reference.
- Confirmed receipt/order navigation is independent of wallet refresh. Stale/error states expose retry without hiding success. Shared account reads use deduplication, cancellation and generation checks; old responses cannot replace newer account state.
- Paid bill, payment, attempt, and ledger history remain immutable. Merchant identity, USD, quantity, price, and item snapshots survive catalog edits. Profile updates patch allowed fields only.

Prisma is the ORM for Better Auth records, canonical customer provisioning/linkage, import summaries, and order retrieval. Its schema maps the existing customer, merchant, bill, payment and ledger tables. Financial writes and complex reporting retain parameterized PostgreSQL SQL inside `lib/commerce.ts`/`lib/reporting.ts`, preserving explicit locks and deferred accounting checks rather than rewriting the tested transaction engine. They share the same PostgreSQL tables; there is no parallel wallet or auth balance.

Reports provide validated server search/date/account/store filters, exact filtered/global totals, bounded results and microsecond keyset pagination. API scope comes from the session, not caller-supplied customer/store filters. Account payloads hold the latest 25 summaries plus all-time totals. Admin overview is global with five recent payments. Report requests use independent consistent snapshots and show freshness. The legacy `/api/merchants` URL redirects to bounded scoped reports.

Reconciliation includes funding/ledger mismatches, paid bills without payments, and negative balances. SQL monetary sums are parsed exactly and reject values beyond safe integer cents. Runtime pools/query/lock timeouts, client timeouts, bounded application JSON, correlated request logs, and readiness checks remain in place. Better Auth owns its endpoint validation/origin/rate/session behavior.

## Earlier accounts and catalog preservation

Original browser archives are never removed. After signing in, **Import saved accounts** validates the archive and creates separate imported identities, with unique sign-in emails and original JSON preserved in browser_imports. The import returns the new emails; sign out and use one to access that preserved account with 00000. Identical imports replay; changed archives are rejected. Credit is never combined with an existing account.

Discovery lists ten curated merchants through `lib/storefront-catalog.ts`, with individual descriptions, neighborhoods, and fictional addresses. The complete 20-store payment catalog plus two original merchants remain available to historical records. No merchant or original financial record was deleted.

Store image generation is **pending at the user's request**. The built-in generator was unavailable and the user deferred its API fallback. No generated photographs are claimed or included. Existing illustration fallbacks remain; each curated store accepts an optional local `image` path.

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

Tests create and drop their own PostgreSQL databases; the test role needs CREATEDB. Never bypass the wrappers against application data. Browser tests run a production server on port 3137 with real Better Auth cookies and their own origin/rate-limit configuration. Use `CHROMIUM_EXECUTABLE=/path/to/chrome` to select an installed browser. Unit/integration/browser results and limitations are documented in [the readiness plan](docs/production-readiness-plan.md).

- Unit tests cover reward splits/flooring, invalid values, precision, and retaining recovery references on session expiry/protocol failure.
- PostgreSQL tests cover the existing concurrency/rollback/idempotency/import/migration safeguards, plus actual fixed-code sign-in, rejected codes, new-account provisioning, role preservation, revoked/expired sessions, profile-email identity linkage, and Prisma order ownership.
- Independent Chromium tests cover email-modal → checkout → order, no repeated sign-in, order reload/history and ownership; card/mixed/full-credit recovery; declines; malformed responses and wallet failures; role/guest redirects; URL filters; account mutation sequencing; responsive layouts at 320/768/1440; axe, keyboard and 200% text-size reflow. A 320px viewport also models layout reflow for 400% of a 1280px viewport; native browser zoom/screen-reader certification is not claimed.
- CI installs locked dependencies, generates Prisma, runs formatting/tests/build/types/browser checks, and retains traces/screenshots on failure. Remote CI is not claimed until pushed and run.

`db:restore-check` uses Docker's PostgreSQL 17 tools (Linux host networking) to dump a consistent read-only source snapshot, restore to a separate disposable database, compare accounting/counts/balances, then remove only its temporary database/files. It is a rehearsal, not a retained backup schedule. Runtime roles now need DML on auth tables, including session/verification deletion, in addition to financial DML; they still need no DDL privileges.

## Vercel hosting

Production is live at [plentiful.vercel.app](https://plentiful.vercel.app), deployed from `master` on Node.js 24 with the free Neon database `plentiful-db` in `iad1`. The hosted database was migrated, seeded, and reconciled separately; local data was not uploaded or changed.

See [the Vercel deployment guide](docs/vercel-deployment.md) for hosted PostgreSQL, environment variables, migration and verification steps. The app derives its HTTPS auth origin from Vercel's production/deployment metadata when BETTER_AUTH_URL is omitted, requires a unique hosted auth secret, and rejects a localhost database in Vercel. Local defaults remain unchanged. A hosted database is independent of the existing local database; seeding must never overwrite financial records.

## Troubleshooting

| Symptom                                  | What to check                                                                                                               |
| ---------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Database connection refused              | Run `docker compose up -d`, inspect `docker compose ps`, and confirm the exported DATABASE_URL matches Next.js `.env.local` |
| Database requires migration              | Run `npm run db:migrate` and `npm run db:seed` against that same URL; never delete the volume to fix it                     |
| Prisma client missing or stale           | Run `npm run db:generate` or `npm ci`; do not use `db push` against the preserved schema                                    |
| Sign-in origin error                     | Match BETTER_AUTH_URL to the exact browser origin/port, then restart the app                                                |
| Too many sign-in requests                | Wait for the configured rate-limit window; isolated browser/screenshot scripts already use their own test limit             |
| Test/screenshot database creation denied | Give the local test role CREATEDB and keep using the isolation wrappers                                                     |
| Chromium executable missing              | Run `npx playwright install chromium`, or set CHROMIUM_EXECUTABLE to an installed browser                                   |
| Screenshot port busy                     | Use a free `DOCS_PORT` when running `npm run docs:screenshots`                                                              |
| Balance differs from screenshots         | Existing purchases/preferences are preserved; the screenshots use a separate fresh database                                 |
| Need to switch roles                     | Sign out, open Sign in, then choose User, Merchant or Admin; changing localStorage cannot authenticate                      |

## Product assumptions

- All prices and credit use USD integer cents. Catalog prices include applicable taxes and there are no extra fees; tax calculation is outside scope.
- Credit is platform-wide across participating stores, cannot be cashed out here, and only card-funded amounts earn more credit.
- A successful payment settles the customer's bill in the platform. Merchant bank payout/settlement is outside scope.
- Only saved-card simulations are supported. No real card details, processor tokens, external emails or bank operations are requested.
- New valid emails start at zero credit; named fixtures provide useful existing balances. The account's current profile email is its sign-in identity.
- Database date filters follow PostgreSQL's timezone (UTC in the supplied Compose setup); displayed timestamps use the browser's locale/timezone.
- The complete server catalog and original imported/seeded records remain even though discovery features only ten stores.

## Decisions, tools, limitations, and time

Next.js, TypeScript, React, PostgreSQL, Tailwind v4, shared shadcn-style controls, Radix Dialog, Lucide, locally bundled Outfit, and the official Plentiful wordmark remain. Better Auth 1.7 with its Prisma 7 PostgreSQL adapter supplies the requested session/OTP framework. Sources used: [Better Auth email OTP](https://better-auth.com/docs/plugins/email-otp), [Next.js integration](https://better-auth.com/docs/integrations/next), and [Prisma adapter](https://better-auth.com/docs/adapters/prisma). Code verification uses actual PostgreSQL/Chromium, not library claims alone.

This remains a local prototype with a publicly known fixed code and mocked funds. Real email ownership verification, processor integration, POS/booking, merchant bank settlement, refunds, production secret management, retained backups and operational monitoring are outside scope. Manual screen-reader and additional browser-engine checks remain outstanding. SQL migration ownership and a small amount of raw financial SQL are intentional tradeoffs for preservation and auditability.

OpenAI Codex assisted design, implementation, documentation and tests; dependencies are locked. The work evolved through additional requests beyond the original assessment. Total active human work was not instrumented; use the candidate's actual time log for submission/invoicing, and do not claim a four-hour total. Earlier roadmap estimates are prospective human effort, not measured billable time.

Latest local verification (December 16, 2026): clean lockfile install, Prisma generation, production build, 6 unit tests, 28 isolated PostgreSQL integration tests, 19 Chromium browser tests, TypeScript, and formatting passed. The local database was backed up before migration 004; all original payment rows and per-account reward balances matched afterwards, and read-only reconciliation reported no issues.

Public navigation includes About, FAQ, and Support on desktop and mobile, with a single Sign in action. Support provides order/wallet/merchant help shortcuts; it does not send messages or claim live support.

Live verification on December 16, 2026 passed public readiness, 00000 email sign-in, card-funded reward earning, unchanged balance after decline, approved retry, exact receipt replay, full reward funding, persistent order reload/phone layout, assigned-merchant confirmation, and admin reconciliation. Three simulated verification purchases belong to hostingcheck20261216@example.test; the named customer seed balances were preserved.
