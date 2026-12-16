# Plentiful

A local-shopping prototype with 20 fictional merchants, catalog offers, mock accounts, bills, reward credit, receipts, wallet controls, and merchant confirmation. All financial records now live in PostgreSQL and all payments are simulated.

## Run locally

Requirements are Node.js 22.9+, npm, and PostgreSQL. Docker Compose provides a local database.

```sh
npm ci
cp .env.example .env.local
docker compose up -d
npm run db:seed
npm run dev
```

Open http://localhost:3000. For a local production run, use `npm run build` followed by `npm start`.

The default DATABASE_URL is `postgresql://gather:gather@localhost:5432/gather`. Next.js loads .env.local. Seed, reconciliation, and test scripts use the default connection or an exported DATABASE_URL.

| Page | Purpose |
| --- | --- |
| / | Storefront, offer selection, and customer checkout |
| /account | Orders, pending bills, receipts, wallet, profile, and settings |
| /merchant | All merchants' bills and payment confirmation from the same records |
| /checkout | Redirect to the shared marketplace checkout |
| /marketplace | Alternate storefront URL |

## Mock accounts

Select an offer or click the header balance to sign in. Account buttons fill the sample credentials.

| Name | Email | Password | Fresh database reward credit |
| --- | --- | --- | --- |
| Alex Morgan | alex@example.test | plentiful-demo | $42.00 |
| Jordan Lee | jordan@example.test | plentiful-demo | $36.00 |

Alex's initial credit comes from two preserved historical merchant visits. Jordan has an immutable opening-credit entry. Both accounts have two fictional saved cards. Existing database balances and profile changes are preserved across restarts, so your local balances may differ.

Profile settings change the display name, email, and preset avatar. Updated emails become the demo sign-in emails. Wallet settings select a default card. The auto-credit preference applies available credit when beginning checkout. The local-shop-updates preference is illustrative and sends no messages.

These are publicly selectable demo identities. Account IDs are explicitly supplied to APIs for ownership consistency checks, with no authentication or authorization service. Run locally with fictional data.

## Payment demonstration

From a fresh database:

1. Sign in as Alex and select Daybreak Coffee.
2. Choose the $18 tasting flight and quantity 2. Apply $10 in credit.
3. Review the $36 bill. The card funds $26, which earns $7.80.
4. Select **Decline payment** and submit. Credit and bill status remain unchanged. One declined attempt is stored.
5. Select **Approve payment** and retry. The receipt shows bill and payment references, quantity, funding split, and earned credit.
6. Alex's balance is $39.80. Open Orders to reopen the receipt.
7. Open /merchant and select Daybreak Coffee. The same bill and payment appear with $26 card funding and $10 credit.
8. Try a lower-priced offer with **Use max**. Fully credit-funded payments have no card charge and earn zero.
9. Reload during an uncertain payment response. The saved review is restored. Retry recovers the original receipt without another payment.

Pending bills, including original Sunday Table and Form Studio bills, can be paid from Orders using the same checkout component. Existing bill amounts and line items are fixed snapshots.

Prices include applicable taxes and there are no extra fees. Quantity is 1–5. No card numbers, bank details, real processor, or real funds are used.

## Accounting and retry design

- One server service in lib/commerce.ts creates bills from server catalog prices and handles every payment. Client totals are previews. The server saves the quoted line item and quantity.
- Integer cents are used throughout. Earned credit equals floor(card-funded cents × 30 / 100). The shared TypeScript calculation uses integer arithmetic, including at safe-integer boundaries.
- Customers, bills, payments, payment attempts, and reward ledger events share one PostgreSQL dataset. Account reads use a repeatable-read transaction so balance and history come from the same snapshot.
- Checkout locks the customer and bill, validates available credit, records the payment and signed ledger events, updates bill status, and records a successful attempt within one transaction.
- A customer-scoped payment reference binds to a fingerprint of bill, credit, saved card, and mock outcome. Exact retries return the stored response. Changed details with the same reference return 409. A paid bill always returns its original receipt.
- Declines are durable attempt records with HTTP 402. Retrying a decline uses a new reference. A transport or infrastructure failure retains the original reference.
- The browser stores only the selected demo account ID in local storage and an unfinished checkout intent in session storage. Financial state is never calculated from browser purchase records. Closing a dialog or reloading the same tab retains a submitted intent until recovery.
- Profile/settings updates lock the customer and patch allowed columns only. They cannot replace payments or ledger history.
- Payment, attempt, paid-bill, and reward ledger records are immutable. Uniqueness constraints prevent duplicate bill payments and earned/redeemed ledger entries.
- Funding constraints and deferred reconciliation triggers reject incomplete or inconsistent financial writes at commit. A deferred balance check rejects negative credit.
- Validation uses HTTP 400, ownership/missing-record checks use 404, conflicts use 409, declines use 402, and unexpected infrastructure errors use retryable 503 responses. Full errors stay in server logs.

## Data preservation and migrations

Schema changes are additive and versioned in migrations/001_marketplace.sql, recorded in schema_migrations. Startup applies this migration under a PostgreSQL advisory lock. Seeding is idempotent. Existing bill/payment references, reward events, and balances are retained.

Earlier browser-only accounts remain untouched under their original local-storage key. The sign-in screen detects them and offers **Import earlier demo accounts**. Importing validates the historical funding/reward arithmetic and creates separate accounts marked **(imported)**, preserving original amounts, supported preferences, saved-card selection, and historical records without adding them to the existing database accounts. Imported accounts receive unique demo emails; their original archive is retained in browser_imports and local storage. Select an imported account to fill its new email.

Imports are transactional and idempotent per source account. A second import with different data is rejected for manual review. Supported historical merchants and item names must match the mock catalog. The archive's original JSON retains older profile and attempt details, while reconciled purchases and opening credit become canonical records.

## Tests and reconciliation

```sh
npm test
npm run test:integration
npm run build
npx playwright install chromium
npm run test:ui
npm run db:reconcile
npm run format:check
```

- Unit tests cover mixed funding, credit-only payments, rounding, invalid amounts, and safe-integer precision.
- Integration tests create an isolated PostgreSQL database and remove it afterwards. They test server pricing, draft conflicts, exact receipt replay, declined attempts, duplicate and concurrent submissions, competing redemptions, profile updates during checkout, injected failure after payment insertion, bill ownership, malformed HTTP input, error categories, reconciliation constraints, historical imports, and restart-safe migrations.
- Browser tests start a production server on port 3137 with another isolated database. They test narrow/wide layouts, reduced motion, declines/retries, a genuinely committed payment with a deliberately dropped response, reload recovery, zero-card funding, shared merchant confirmation, receipts, profile edits, wallet/settings persistence, account switching, and older unpaid bills.
- Integration/browser test roles require CREATEDB permission. Set CHROMIUM_EXECUTABLE to an existing Chromium binary if necessary.
- npm run db:reconcile is read-only and checks the configured database for mismatched payments and negative balances. It exits unsuccessfully when discrepancies exist.
- The failure-injection hook exists only as an internal service function argument used by tests. HTTP requests cannot enable it.

## Code map and decisions

- lib/commerce.ts owns transactional checkout, account reads, profile patches, and merchant data.
- lib/db.ts owns the connection pool and additive bootstrap. migrations/ holds schema changes.
- lib/contracts.ts contains shared client/server types. lib/http.ts validates requests and maps errors.
- lib/import-accounts.ts handles one-time historical browser archives.
- lib/use-account.ts and lib/api-client.ts load authoritative server state and preserve demo session selection.
- components/marketplace/ separates account controls from bill review, payment, and receipt.
- app/globals.css contains one light-theme foundation, storefront styles, and reduced-motion-aware transitions. The retired checkout stylesheet and duplicate checkout UI were removed.
- Next.js, React, TypeScript, PostgreSQL with parameterized SQL, Tailwind v4, Radix dialogs, local shadcn-style controls, and Lucide remain the stack. SQL makes transaction boundaries explicit without an ORM.

## Limits and tradeoffs

This is a local assessment prototype. Booking, POS integration, merchant bank settlement, real authentication, refunds, deployment, and real payment processing are outside scope. Multiple application instances can share PostgreSQL, but demo users can deliberately select any mock account.

Unfinished review recovery uses the same browser tab's session storage; after clearing it, completed purchases remain in Orders and unpaid bills remain payable there. A new purchase intentionally creates a new bill. The merchant selector exposes all demo merchants.

The migration fails on pre-existing corrupt financial data instead of silently rewriting it. Reconciliation is global across demo records. A future production system would have real authorization, independently operated migrations, and a real processor with its own idempotency contract.

## Tools and time

OpenAI Codex assisted with design, implementation, testing, and documentation. Dependencies are pinned in package-lock.json. Plentiful's logo came from https://plentifultechnologies.com/, Outfit from Google Fonts, and interface icons from Lucide.

The prototype has evolved through multiple requested revisions. Total active human time was not instrumented. Reconcile actual assessment work against the candidate's own time log and the four-hour assessment limit before submitting or invoicing.
