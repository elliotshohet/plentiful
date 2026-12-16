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


## Mock account roles

Migration 003 adds customer/merchant/admin roles and a merchant store assignment. Alex is the primary customer, merchant-demo belongs to Juniper Hair Co. (merchant-1), and admin-demo opens operations. Preserve older identities/financial records. Sign-in is modal-only with User, Merchant, and Admin email-prefill buttons and a prefilled 00000 verification code; emails remain editable. Guest protected routes open the modal over the storefront with a safe return path. The admin shortcut inside the modal is explicitly requested; do not add an admin header link. Roles come from the stored identity; role/merchant assignment are not editable profile fields. Keep merchant reads scoped to the assigned store, role-specific navigation, no public Admin link, and workspace redirects. Staff identities cannot create or pay customer bills. These are mock presentation/service boundaries, not real authentication; do not claim secure authorization or introduce real credentials.


Storefront discovery is curated to ten stores through lib/storefront-catalog.ts; retain the full historical payment catalog and all database merchants. Consumer UI uses product-facing labels while checkout still discloses that no real money moves. Store photos are pending at the user's request; preserve the illustration fallback until actual assets are supplied/generated, and do not claim images were generated.

## Email sessions and orders (supersedes selectable-session guidance)

Better Auth + Prisma now handle email OTP and cookie sessions. Any new valid email becomes a zero-credit customer after code 00000; no emails are sent. Fixed-code verification is intentional for this local prototype. Existing emails link to canonical customers without copying balances. Role/store assignments are server-owned; admin entry stays at /admin. Never trust localStorage to authenticate: it is only a refresh hint. /api/session supplies the current account. Enforce session ownership/role on account, checkout, reports, and orders APIs. Keep legacy password POST disabled.

Prisma schema maps auth plus canonical commerce tables; generated lib/generated/ is ignored. npm ci/build generates the client. SQL migrations under migrations/ remain the sole schema-change mechanism (004 adds auth); do not run Prisma resets/db push or introduce competing migration history. Use Prisma for identity linking/provisioning and order reads; preserve the explicit PostgreSQL financial transaction/locking engine. Profile email/name updates must update the linked auth user in the same SQL transaction.

Customer navigation includes /orders. A checkout sign-in modal verifies email once and resumes the selected offer; successful payment navigates to /orders/[id]. Keep persistent owned order retrieval, safe return paths for signed-out order links, and recovery references across session expiry. Browser fixtures must sign in through actual Better Auth endpoints/cookies rather than setting account IDs in storage. Isolated browser tests raise auth rate limits only through AUTH_ISOLATED_TEST=1; ordinary limits stay enabled. Account imports require a signed-in customer and return the preserved identities' new emails.

Guest offer browsing reuses PurchaseFlow: show sign-in only at Continue to checkout, keep service and quantity state while the email modal is open, and reveal account reward controls on return. Do not create a bill or payment before a session exists.

Documentation screenshots live in docs/screenshots/. Regenerate with npm run docs:screenshots after building. The capture script must use its own plentiful_docs_* database and server, never make sample purchases against application data. Keep README screenshot links and the capture index in sync.

For Vercel, use lib/server-config.ts to resolve database/auth settings. Hosted deployments require a remote PostgreSQL URL and a unique session secret; never upload the localhost .env.local or commit .vercel/. SQL migrations and idempotent seeding run separately against the intended hosted database, never inside request handlers. See docs/vercel-deployment.md. Do not report a live deployment until its HTTPS health, sign-in and purchase flow have actually been verified.
