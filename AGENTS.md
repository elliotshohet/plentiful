# Working on Plentiful

## Scope and presentation

All accounts and payments are mocked. Keep Next.js, TypeScript, React, PostgreSQL, Tailwind, the official Plentiful wordmark, and the responsive light-only design. Use existing UI controls. Modal uses Radix Dialog for focus management and prevents dismissal while processing. Respect reduced-motion preferences.

## Single source of financial truth

All customer purchases, merchant confirmation, profiles, attempts, and reward balances use PostgreSQL through lib/commerce.ts. Never reintroduce browser financial state or a parallel checkout. /checkout redirects to the main storefront. localStorage holds only demo session selection. sessionStorage holds a recoverable unfinished checkout.

Compute money as integer cents using lib/rewards.ts. Earn 30% only on card-funded amounts, rounded down. Validate server catalog prices and quantity before quoting a bill. Paid bills and historical payment snapshots must remain immutable.

Preserve customer/bill row locking, customer-scoped idempotency fingerprints, stable receipt replay, unique payments, signed immutable ledger events, and deferred reconciliation checks. Profile updates must patch only allowed profile columns and must never replace financial records.

Keep declines as durable attempts with no credit change. Keep the original request reference on uncertain network failures. A retry after a confirmed decline gets a new reference. Never expose the internal failure-injection hook to HTTP input.

## Preservation and migrations

Use additive versioned migrations under migrations/. Run migrations explicitly through lib/setup.ts under the advisory lock and record versions plus checksums. Request handlers must never run DDL or seed data. Never reset database volumes, reseed balances over existing data, or delete original account archives.

Earlier browser account archives can be imported transactionally as separate demo accounts. Preserve their original JSON, validate accounting, and reject changed reimports instead of combining balances.

## Verification

Run npm ci, docker compose up -d, npm run db:migrate, npm run db:seed, and npm run dev. See README.md for account details and DATABASE_URL behavior.

- npm test checks accounting boundaries.
- npm run test:integration creates and drops a dedicated PostgreSQL test database. Never point tests at shared application data without this wrapper.
- npm run build and npm run test:ui check actual browser checkout and recovery using another isolated database.
- npm run db:reconcile checks the configured database read-only.
- npm run format and npm run format:check keep code readable.

Integration and UI roles require CREATEDB. Browser checks can use CHROMIUM_EXECUTABLE. Preserve coverage for concurrency, interrupted responses, rollback, account isolation, and schema restart safety. Update README.md whenever storage, routes, or verification coverage changes. Report only browser checks actually executed. No real payment integrations or credentials belong in this prototype.

## Reporting and demo operations

The read-only /admin overview uses adminData(summaryOnly=true). Global totals must cover all rows. Active record browsers use lib/reporting.ts and /api/reports: bounded server filtering, exact totals, stable microsecond keyset cursors, and repeatable-read snapshots. Do not restore client-only 500-record searches or financial editing. Account summaries are bounded; history remains reachable through reports. Parse SQL monetary sums exactly and reject unsupported safe-integer totals.

Retain draft cancellation/expiration and immutable USD merchant snapshots. Recovery freezes the entire original submitted payload even after the wallet balance changes. Malformed success responses are uncertain; confirmed receipts survive independent wallet-refresh failure. Keep shared account cancellation/generation safeguards and URL-backed sections/filters.

/demo contains labeled deterministic approval/decline/delay/lost-response/offline/empty-account/attention examples. Synthetic attention must never corrupt real records. Keep shared mobile navigation, skip links, local Outfit fonts, accessible contrast and labels, focus restoration, and reduced-motion support.

Run npm run typecheck, npm run test:performance (isolated 10k-payment database), and npm run db:restore-check when changing their corresponding paths. Restore-check uses Docker PostgreSQL 17 tools and a separate temporary database; it does not retain a backup. CI lives under .github/workflows. Browser specs use independent fixtures with traces/screenshots on failure. Manual screen-reader and cross-engine coverage must not be claimed from axe/Chromium automation alone.
