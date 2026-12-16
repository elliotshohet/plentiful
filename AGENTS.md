# Working on Plentiful

## Scope and presentation

All accounts and payments are mocked. Keep Next.js, TypeScript, React, PostgreSQL, Tailwind, the official Plentiful wordmark, and the responsive light-only design. Use existing UI controls. Modal uses Radix Dialog for focus management and prevents dismissal while processing. Respect reduced-motion preferences.

## Single source of financial truth

All customer purchases, merchant confirmation, profiles, attempts, and reward balances use PostgreSQL through lib/commerce.ts. Never reintroduce browser financial state or a parallel checkout. /checkout redirects to the main storefront. localStorage holds only demo session selection. sessionStorage holds a recoverable unfinished checkout.

Compute money as integer cents using lib/rewards.ts. Earn 30% only on card-funded amounts, rounded down. Validate server catalog prices and quantity before quoting a bill. Paid bills and historical payment snapshots must remain immutable.

Preserve customer/bill row locking, customer-scoped idempotency fingerprints, stable receipt replay, unique payments, signed immutable ledger events, and deferred reconciliation checks. Profile updates must patch only allowed profile columns and must never replace financial records.

Keep declines as durable attempts with no credit change. Keep the original request reference on uncertain network failures. A retry after a confirmed decline gets a new reference. Never expose the internal failure-injection hook to HTTP input.

## Preservation and migrations

Use additive versioned migrations under migrations/. Record versions under the startup advisory lock. Never reset database volumes, reseed balances over existing data, or delete original account archives.

Earlier browser account archives can be imported transactionally as separate demo accounts. Preserve their original JSON, validate accounting, and reject changed reimports instead of combining balances.

## Verification

Run npm ci, docker compose up -d, npm run db:seed, and npm run dev. See README.md for account details and DATABASE_URL behavior.

- npm test checks accounting boundaries.
- npm run test:integration creates and drops a dedicated PostgreSQL test database. Never point tests at shared application data without this wrapper.
- npm run build and npm run test:ui check actual browser checkout and recovery using another isolated database.
- npm run db:reconcile checks the configured database read-only.
- npm run format and npm run format:check keep code readable.

Integration and UI roles require CREATEDB. Browser checks can use CHROMIUM_EXECUTABLE. Preserve coverage for concurrency, interrupted responses, rollback, account isolation, and schema restart safety. Update README.md whenever storage, routes, or verification coverage changes. Report only browser checks actually executed. No real payment integrations or credentials belong in this prototype.
