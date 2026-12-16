# Plentiful audit and production-readiness plan

Reviewed December 16, 2026.

## Target and evidence

The target is a polished, reliable, production-quality demonstration. Sign-in, account identities, cards, purchases, and notifications can remain mocked. Preserve the current stack, PostgreSQL financial records, official logo, light theme, and reduced-motion support.

The initial audit changed documentation only and included existing uncommitted admin-dashboard work. The implementation update below supersedes that baseline.

Fresh checks passed during this review:

- Five accounting unit tests.
- Sixteen isolated PostgreSQL integration tests.
- Read-only reconciliation with zero invalid payments or negative balances.
- Formatting checks and the Next.js production build.

The initial audit inspected the Chromium assertions without rerunning them. BrowserOS is no longer required. Subsequent implemented changes and executed Chromium checks are recorded below; manual screen-reader and additional browser-engine checks remain outstanding. Findings below describe the original source-review baseline.

## Assessment by area

| Area | Current strengths | Main readiness gap |
| --- | --- | --- |
| Accounting | Integer arithmetic, row locks, atomic writes, unique payments, immutable ledger | Client recovery can be blocked after credit-funded success |
| Checkout UX | Bill review, credit application, decline, receipt | Draft lifecycle and uncertain-outcome states need completion |
| Accounts | Persistent profiles, wallet, orders, preferences | Stale requests and failed optimistic saves need deterministic handling |
| Merchant/admin | Shared records and reconciliation | Pagination, query scope, freshness, and detail navigation |
| Accessibility/design | Shared controls, Radix dialogs, reduced motion | Tiny informational text, mobile navigation, complete keyboard behavior |
| Engineering/operations | Isolated database tests, reproducible build | CI, request bounds, diagnostics, and migration/runtime separation |

## Prioritized findings

### F01 — P0 — Credit-funded payment recovery can stall

Source: components/marketplace/purchase-flow.tsx, current-balance validation and pay().

A source-confirmed failure path:

1. A customer has $42 of credit and fully funds a $36 bill.
2. The server commits the payment, leaving $6.
3. Its response is lost and the customer reloads.
4. The restored $36 redemption is validated against the new $6 balance.
5. Validation fails and pay() returns before sending the recovery request. The preview can fall back to card funding, even though the original payment already completed.

The server can recover correctly through idempotency. The client must replay the original immutable submission independently of validation for a new purchase.

Acceptance: card-only, mixed, and full-credit lost responses recover one receipt and one set of ledger entries after reload, even when current credit changed.

### F02 — P1 — Ambiguous responses can lose their recovery classification

Source: lib/api-client.ts and purchase-flow.tsx.

JSON parse failures inherit the HTTP status. A malformed 200 response becomes an ApiError with status 200. Checkout treats statuses below 500 as definitive failures and clears the reference. Account refresh also happens within the same catch scope as payment submission.

Use separate transport, protocol, business-rejection, and account-refresh outcomes. Preserve submitted references until the payment result is known. Display a confirmed receipt even if the subsequent balance refresh fails.

Acceptance: malformed JSON, timeout, disconnect, and failed account refresh never cause a second payment or hide a confirmed receipt.

### F03 — P1 — Reviewing and editing creates orphaned unpaid bills

Source: createBill() in lib/commerce.ts and Edit bill in purchase-flow.tsx.

Review creates a bill. Editing creates a fresh draft reference. Closing leaves an unpaid bill, with no distinction between an abandoned quote and a merchant's collectible bill.

Define draft, payable, paid, and cancelled/expired states. Supersede an unpaid draft or reuse a stable intent with versioned quotes. Preserve paid snapshots and audit history.

Acceptance: repeated review/edit/cancel cycles do not inflate the merchant's unpaid-bill count.

### F04 — P1 — Background reads can replace newer account state

Source: lib/use-account.ts.

Polling, focus refreshes, and storage refreshes have no sequencing or cancellation. Two requests for the same account can complete out of order. A response begun before a save or purchase can overwrite the newer displayed snapshot.

Use a shared request cache or sequenced account hook with deduplication, cancellation, mutation invalidation, and stale indicators. Pause polling in hidden tabs.

Acceptance: delayed responses cannot revert displayed orders, balances, or profile edits.

### F05 — P1 — Failed optimistic saves can leave unsaved profile values visible

Source: components/marketplace/account-panel.tsx.

The profile is updated optimistically before PATCH. If PATCH and rollback fetch both fail, unsaved values can remain on screen.

Track form drafts separately from confirmed account data. Give toggles explicit saving/saved/unsaved states. Keep financial fields outside profile optimism.

Acceptance: disconnected or rejected saves show a recoverable unsaved state, and never report success or leak state across selected demo accounts.

### F06 — P1 — Mobile and history navigation need completion

Source: app/globals.css, storefront header, account and admin section state.

The storefront navigation disappears below 1100px without a replacement menu. Admin remains reachable through the footer, while merchant navigation is less direct. Section/filter state is lost on reload or Back because it lives only in React state.

Add a shared responsive header, mobile menu, and labeled demo workspace switcher. Store sections and useful filters in URL parameters.

Acceptance: all workspaces are reachable at 320px, and Back/Forward restores the previous section and filters.

### F07 — P1 — Accessibility is incompletely verified

Source: shared UI, route markup, stylesheet, and browser tests.

Several informational labels use 9–12px text. Overflow tests do not establish readable contrast, focus restoration, keyboard order, mobile keyboard usability, or screen-reader announcements.

Adopt a readable type scale, audit target sizes, add a skip link, connect errors to fields, and announce processing/recovery states. Use consistent route links or proper tab semantics. Check Radix focus return when dialogs are mounted without a Dialog.Trigger.

Acceptance: keyboard-only journeys work, automated accessibility checks pass, and manual review covers screen readers, 200%/400% zoom, reduced motion, and touch targets around 44px. Fresh measurement is required before claiming compliance.

### F08 — P1 — Search and history stop scaling

Source: adminData(), getAccount(), merchantData(), and admin client-side filters.

Admin searches only its latest 500 activity records. Account and merchant queries return unbounded histories. The cap is disclosed, but older records cannot be found through admin search.

Add cursor pagination and validated server-side filters for customer, merchant, reference, status, and date. Return counts and freshness information. Distinguish global totals from filtered totals.

Acceptance: a payment beyond the first 500 records can be found and opened without downloading the full history.

### F09 — P1 — Reconciliation does not cover every direction of inconsistency

Source: payment_reconciliation in migrations/001_marketplace.sql.

The view starts from payments. A malformed paid bill with no payment is outside it. Current services avoid this sequence, but the dashboard's completeness claim exceeds that check.

Add paid-bill-without-payment and ownership/reference checks. Add isolated invalid-data fixtures and keep the deferred commit constraints.

Acceptance: each seeded inconsistency either fails to commit or appears as a named issue with supporting references.

### F10 — P2 — Historical receipts use live merchant names

Source: receiptSelect in lib/commerce.ts.

A future merchant rename would change the displayed identity on historical receipts.

Snapshot merchant display identity and currency on the bill/payment using an additive migration. Handle legacy data explicitly.

Acceptance: renaming a mock merchant does not change an earlier receipt.

### F11 — P2 — Startup initialization mixes schema work with request serving

Source: lib/db.ts.

Initialization performs legacy DDL, seed checks, merchant updates, and a hard-coded migration check. Runtime and migration privileges are shared.

Separate migration and seed commands from ordinary requests. Discover ordered migration files, record versions/checksums, and validate configuration. Retain a documented development bootstrap option.

Acceptance: a runtime role without schema-alter privileges can serve the app, and migrations work from both an empty database and the previous version.

### F12 — P2 — Read volume and query cost need bounds

Source: account/merchant polling, commerce queries, and schema indexes.

Full account history is fetched every ten seconds. Merchant polling fetches all merchants' bills every five seconds. Admin uses broad aggregates and correlated subqueries. Supporting lookup/time indexes are limited.

Use scoped, paginated endpoints and bounded polling. Measure query plans against representative fixtures before adding indexes. Configure request, query, and lock timeouts. Define exact serialization for aggregate cents beyond JavaScript safe-integer limits.

Acceptance: meet agreed measured budgets against a fixture such as 100 merchants, 1,000 customers, and 10,000 payments.

### F13 — P2 — Failures need operational context

Source: lib/http.ts, lib/api-client.ts, imports, and environment configuration.

There are no common request IDs, explicit client request timeouts, or request-body byte limits. Error logs provide little correlation between bill, attempt, payment, and receipt.

Introduce validated request/response contracts, request IDs, structured logs, payload limits, readiness checks, and dependency diagnostics. Add a backup/restore rehearsal for the local database.

Acceptance: an injected failure can be traced by reference, oversized input is rejected predictably, and restore preserves financial reconciliation.

### F14 — P2 — Mock behavior needs a coherent demonstration model

Source: account selection, payment outcome controls, public merchant/admin pages, and import prompts.

The mock mechanisms are distributed through ordinary product screens.

Create a labeled Demo tools area and replaceable mock identity/payment adapters. Provide deterministic personas and scenarios for approval, decline, delay, offline recovery, empty history, and reconciliation attention. Keep merchant/admin records read-only as currently intended.

Acceptance: reviewers can replay scenarios without editing PostgreSQL, while customer screens remain focused on shopping. Real identity providers, real card processing, and real messages remain outside this roadmap.

### F15 — P2 — Tests and delivery checks need release structure

Source: package.json, scripts/verify-ui.mjs, page components, and layout/font loading.

There is no repository CI workflow. The browser test is one long serial scenario. Large page components combine presentation and filtering. Fonts rely on an external CSS request. Route metadata is shared globally.

Split browser tests into independent fixtures/specs with failure traces and screenshots. Add CI for formatting, types, accounting, isolated database tests, and browser checks. Extract shared headers, state panels, and record cards where useful. Add route-specific metadata and consider locally served licensed font assets.

Acceptance: failed checks identify the route/scenario, preserve useful diagnostics, and reproduce from a clean checkout.

## Delivery sequence

Planning estimates below describe future focused engineering work.

| Phase | Work | Dependencies | Effort | Completion gate |
| --- | --- | --- | --- | --- |
| 1 | F01/F02 regression tests, checkout state machine, frozen submitted payload, independent receipt recovery | Existing baseline | 4–8 hours | Ambiguous credit/card payments recover exactly once |
| 2 | Draft lifecycle, shared account request sequencing, consistent loading/stale/empty/save-error states | Phase 1 | 5–8 hours | No duplicate collectible drafts or stale UI reversions |
| 3 | Mobile/shared navigation, URL sections, readable type, accessibility pass | Phase 2 | 6–10 hours | Keyboard and responsive journey matrix passes |
| 4 | Server filtering/pagination, detail navigation, scoped merchant queries, audit completeness, receipt snapshots | Phases 1–2 | 6–10 hours | Older records remain discoverable and audit issues are traceable |
| 5 | Demo scenario tools, migration separation, API bounds, query measurements, CI and diagnostics | Phases 1–4 | 6–10 hours | Deterministic demo scenarios and reproducible release checks |

The broader roadmap is approximately 27–46 engineering hours. The first useful delivery is the recovery regression/fix plus mobile navigation and visible stale/error states. For the original assessment's four-hour limit, choose the subset that fits the remaining measured time.

## Route-by-route acceptance

| Surface | Required outcomes |
| --- | --- |
| Storefront | Search counts/reset, clear fictional ratings/distances, reachable mobile workspaces, preserved shopping intent through mock sign-in |
| Checkout/receipt | Explicit editing/review/submitting/declined/uncertain/recovered/success states, original funding preserved on recovery, independently refreshable wallet, stable bill lifecycle |
| Account/orders | URL-backed sections, paginated pending/history lists, reopenable receipts, deterministic user switching |
| Wallet/profile/settings | Explain earned/redeemed/available credit, supporting ledger history, field-specific validation, visible unsaved state, independent preference saves |
| Merchant | URL merchant selection, scoped filtering and pagination, visible freshness/offline state, exact customer receipt linkage |
| Admin | Clearly scoped totals, server search, customer/merchant/payment detail navigation, named reconciliation issues, preserved read-only financial records |

## Release gate

- Existing accounting and concurrency tests pass, plus new regressions for the findings.
- Card-only, mixed, and credit-only flows pass approval, decline, duplicates, concurrent use, malformed response, timeout, and reload recovery.
- Customer, merchant, and admin routes pass the agreed accessibility/responsive matrix.
- PostgreSQL records and original import archives remain intact through migration.
- Read-only reconciliation reports no discrepancies.
- Browser storage contains demo selection and recoverable intent only.
- README and AGENTS accurately describe mock boundaries, commands, scenarios, and executed verification.


## Implementation update — December 16, 2026

The requested implementation covers F01–F15 within the mocked prototype boundary. Original findings above are retained as rationale, not descriptions of the current implementation.

| Finding | Implemented change | Evidence / remaining scope |
| --- | --- | --- |
| F01 | Freeze submitted funding/reference; recovery ignores the new-wallet validation gate | Chromium card-only, mixed, and full-credit lost-response reload tests; one payment/attempt per bill |
| F02 | Transport/protocol/business errors separated; receipt success independent of account refresh | Malformed committed success and wallet-refresh failure browser regressions |
| F03 | Draft/cancelled/expired lifecycle; edit cancels prior quote; collectible counts exclude drafts | Database cancellation and browser edit/decline/retry tests; expired drafts are rejected at checkout |
| F04 | Shared deduplication, abort/generation sequencing, mutation invalidation; hidden polling paused | Delayed prior-account response browser regression plus concurrent profile/payment database test |
| F05 | Form drafts separate from confirmed data; visible save/unsaved state and toggle rollback | Browser failed-save/retry/reload test; field labels/errors and narrow patch service |
| F06 | Shared mobile workspace navigation; URL sections, search, scopes and dates | 320px mobile navigation, Back and reload tests |
| F07 | Readable labels, stronger contrast, skip link, status announcements, focus return, reduced motion | Automated axe scans of five routes and checkout/receipt; keyboard and responsive checks. Manual screen-reader/native zoom/additional engines still require human verification |
| F08 | Bounded server reports, keyset pagination, scope/date/search filters, exact filtered/global totals | >500-record lookup and microsecond cursor integration regression; admin search/receipt browser test |
| F09 | Named bidirectional accounting issues including paid bills without payments; deferred prevention | Isolated invalid-write tests and read-only clean local reconciliation |
| F10 | Merchant display name and USD snapshot; historical receipts remain immutable | Merchant rename regression and preserved original local payment snapshots |
| F11 | Explicit migration/seed commands, ordered checksums, runtime readiness only | Fresh setup, populated legacy upgrade, restart, and restricted-DML-role checkout regressions |
| F12 | Scoped paginated UI reads, bounded account summaries/polling, indexes and timeouts, exact aggregate parsing | 1,000-customer / 100-merchant / 10,000-payment isolated benchmark; legacy broad HTTP report redirects to bounded reports |
| F13 | Correlated structured logs, body limits, client timeout, health endpoint, restore rehearsal | HTTP bound/correlation tests; real dump/restore to isolated DB with matching balances and clean accounting |
| F14 | Demo tools workspace/persona links and deterministic approved/declined/delayed/lost/offline/empty/attention examples | Payment scenarios use mock adapter; attention explicitly synthetic and does not mutate accounting |
| F15 | Independent Playwright fixtures/specs, diagnostic artifacts, CI, local fonts, metadata, extracted headers/record browser | Local production build/types/format checks and browser/database suites; remote CI awaits repository execution |

### Local verification evidence

- A clean `npm ci --offline` lockfile install succeeded. All 5 accounting unit tests, 23 PostgreSQL integration tests, and 13 independent Chromium browser tests passed.
- Production build, TypeScript checks (including unused locals/parameters), and formatting passed.
- Chromium checks exercised 320px, 768px, and 1440px layouts for storefront/account/merchant/admin/demo. Automated axe checks passed on those routes plus review and receipt; 200% text sizing and a 320 CSS-pixel reflow viewport passed. These are not manual screen-reader or native browser-zoom certification.
- The original database was backed up before migration. All 5 original payment snapshots and each existing account balance matched afterwards. Restore rehearsal matched 5 bills, 5 payments, 11 ledger events, 2,814 cents combined reward credit, and zero accounting issues.
- Synthetic query benchmark, five runs: maximum 6ms customer history, 3ms merchant bills, 54ms reference search, 31ms admin overview; the history plan used bills_customer_time. Each met the chosen 2-second local diagnostic budget. Measurements exclude browser/network and are not deployment load-test guarantees.

### Remaining limitations

Real authentication, access control, processor integration, deployment, refunds, and merchant bank settlement remain intentionally excluded. Workspaces and demo accounts are public selections. Manual screen-reader/device testing, cross-engine testing, retained backup scheduling, infrastructure monitoring, and remote CI execution are not claimed. No total active human time was instrumented; earlier estimates are prospective human effort, not measured billable time. The work has expanded beyond the original four-hour assessment scope through subsequent requests.


## Role-based demo follow-up

Customer, Merchant, and Admin login tabs now select distinct PostgreSQL identities. The default choices are Alex Morgan, Juniper Hair Co., and Plentiful Operations. Existing identities and financial records are retained. Public Admin links were removed, navigation follows the selected role, and workspace gates redirect guests or mismatched roles before rendering financial workspace components. Merchant view is fixed to the assigned store; merchant/admin identities cannot create or pay customer bills. Role and store assignment are excluded from profile PATCH fields. Global sign out allows switching roles.

The mock session still holds only the account ID. These gates are demonstration behavior, not real authentication/API authorization. Migration 003 is additive; all original payments and each existing balance matched the pre-migration snapshot, with no reconciliation issues. Updated verification covers three role sign-ins, merchant scope, wrong-role/guest redirects and sign-out, alongside all prior recovery/accounting tests. No deployment or real identity provider was added.


## Storefront presentation follow-up

Discovery now displays ten curated merchants with individual neighborhood/service descriptions and fictional street addresses, while preserving the complete server payment catalog and historical records. The hero explains the 30% card-funded credit rule and its use at another store through a concrete example. Public login offers Customer/Merchant only; guests open the separate admin sign-in at /admin, and no public navigation reveals that route. Product-facing screens no longer carry repeated mock/demo badges. Checkout retains its no-real-money disclosure.

Image generation was explicitly deferred by the user after the built-in image tool was unavailable. No generated store images are claimed; the ten cards retain illustration fallbacks with optional local image fields. Browser checks cover the private admin entry, exactly ten displayed stores, mobile/desktop layouts, accessibility, and 200% text-size reflow. Financial regression coverage remains intact.

## Email authentication and Orders follow-up

Better Auth now uses the Prisma 7 PostgreSQL adapter for persistent users, sessions, and hashed email-code challenges. The requested local code is 00000 and the delivery callback deliberately sends no email. Any new valid email becomes a customer with zero opening credit; existing profile emails link to their original account/role without copying or reseeding balances. Fixed-code verification remains a prototype boundary and does not establish real email ownership.

Session cookies now drive account loading and server-side scope checks; localStorage is only a refresh hint. Account/profile, bill/checkout, reports, admin and order endpoints enforce session ownership or assigned role/store. Profile email edits update the linked auth identity within the same SQL transaction. Legacy password sign-in is disabled. Session expiry does not clear an uncertain payment reference. Additive migration 004 preserves all original financial records; a before/after comparison matched every original payment and existing account balance and reconciliation stayed clean.

Customer navigation includes `/orders` and `/orders/[id]`. Checkout launches email sign-in in a modal, resumes the chosen offer on verification, then opens the persistent order page after a successful payment. Order reload/history requests use Prisma against the existing immutable payment/bill snapshots and verify customer ownership. Signed-out order links preserve a safe return path. Shared receipt content also remains available in merchant/admin review flows.

Prisma is mapped to authentication plus canonical commerce records. Financial writes and complex reporting intentionally retain the existing explicit PostgreSQL transaction engine with row locks, signed ledger events, idempotency fingerprints, unique payments and deferred checks. SQL remains the sole migration owner; no Prisma resets or competing schema history were introduced. Postinstall/build generate the ignored Prisma Client. The CLI's Effect 3 dependency is patched through an override.

New regression coverage includes wrong/expired/revoked sign-in, concurrent first-account provisioning, existing-role/balance preservation, email identity changes, cookie-based ownership checks, Prisma order ownership, recovery classification on session expiry, and the complete modal email-code → checkout → owned order/history/reload journey. Browser fixtures authenticate through actual Better Auth endpoints/cookies; their isolated database increases auth rate limits solely for repeated fixture setup. Manual screen-reader/cross-engine checks and real email/processor/deployment work remain outside the completed local scope. Store-image generation remains deferred by the user.

Latest local verification for the email/Orders update: clean `npm ci --offline` with Prisma generation succeeded; 6 unit tests, 28 isolated PostgreSQL integration tests, 19 Chromium browser tests, production build, TypeScript and formatting passed. Dependency installation reported zero known vulnerabilities after the compatible CLI dependency patch. Browser coverage includes actual OTP/session cookies, responsive Orders/confirmation, the complete guest-modal purchase journey and the prior financial recovery regressions. No remote CI or manual screen-reader certification is claimed.

## Simplified pre-checkout sign-in and public pages

Public login is now a single editable form prefilled with alex@example.test; the role tabs and sample-account picker were removed. Admin retains its separate /admin entry and email default. Guests browse the service/quantity in the same PurchaseFlow component, then Continue to checkout opens the email-code modal. Cancelling and completing sign-in both preserve the selected service and quantity; a verified account returns with its reward controls. No bill is created before authentication. A change to a different signed-in identity closes the prior account's checkout rather than retaining its state.

Public About, FAQ, and Contact links lead to matching pages on desktop and mobile. Contact offers relevant account/order/store help shortcuts without claiming message delivery. The single public Sign in action remains. Updated production build, formatting, and all 19 Chromium tests passed, including the revised guest purchase journey and responsive/axe checks covering the three informational pages.

## Modal-only sign-in shortcuts

Sign-in now opens only as a Radix modal. The shared header button opens it without navigating away; guest protected routes return to the storefront with the matching modal and a safe return path. The requested User, Merchant, and Admin buttons prefill their existing account emails without changing server-assigned roles. The verification input starts at 00000, including after requesting a new challenge. Verification still requires an explicit action and uses Better Auth; no email delivery or authentication bypass was added. Checkout's own modal continues to retain service/quantity and returns to the same purchase. Earlier requirements hiding the admin account choice are superseded by the explicit request for the Admin button; admin remains absent from header navigation.

## Vercel deployment preparation

Hosted configuration now derives exact HTTPS auth origins from Vercel production/deployment metadata, requires a unique hosted session secret and hosted PostgreSQL URL, and rejects accidental localhost configuration in Vercel. Both hosted database pools are capped at two connections per instance. Local defaults and the fixed-code/no-real-funds demonstration behavior remain unchanged. Deployment instructions are in docs/vercel-deployment.md; .vercel/ is ignored to keep project/env files out of Git.

Preparation verification passed: 9 unit tests, 28 PostgreSQL integration tests, 19 Chromium browser tests, production build, types and formatting. Actual cloud provisioning/deployment remains pending Vercel account authentication; no live deployment URL or hosted-browser verification is claimed by this entry.


## Verified Vercel deployment — December 16, 2026

Production is live at https://plentiful.vercel.app under eshohet/plentiful, deployed from GitHub master on Node.js 24. A dedicated Neon Free database in iad1 was created, migrated, seeded and reconciled without altering the local database or other projects. A private session secret is configured in Vercel; no credentials are committed.

Actual live browser checks passed email sign-in with 00000, card-funded rewards, decline rollback, mixed retry, exact receipt replay, full reward funding, order reload/mobile layout, merchant confirmation and admin reconciliation. Three simulated purchases are isolated to a fictional hosting-verification customer; original named demo balances are preserved. The earlier deployment-pending entry is superseded by this verified result. Hosting does not change the mock-code/no-real-funds boundary or imply real email ownership verification.
