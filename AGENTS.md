# Working on Plentiful

## Product scope

Plentiful is a local marketplace prototype. All purchases, accounts, cards, and rewards are mocked. Preserve the official wordmark, Outfit typography, responsive light-only design, Tailwind CSS, Next.js, TypeScript, and PostgreSQL checkout.

Use existing components under components/ui. The Modal uses Radix Dialog for focus trapping, escape dismissal, and accessible titles. Prevent dismissal during processing.

## Accounting invariants

Use integer cents and lib/rewards.ts. Earn 30% only on card-funded cents, rounded down. Credit-funded amounts earn zero. Validate redemption against both current balance and bill total. Keep retries idempotent and decline paths free of balance changes.

The storefront uses lib/mock-accounts.ts with versioned local-storage keys. Preserve existing account records and profile changes. Serialize checkout writes with the existing Web Lock and re-read the account before committing. Preserve a stable purchase reference on retries. Account email changes must remain unique.

The PostgreSQL demonstration at /checkout is separate. Preserve its customer lock, bill lock, unique bill-payment constraint, and atomic ledger writes. Do not reset the Docker volume or user data as part of routine verification.

## Setup and checks

Run npm ci, docker compose up -d, npm run db:seed, and npm run dev. See README.md for credentials and DATABASE_URL behavior.

Run npm test for accounting checks. Run npm run test:integration with PostgreSQL for atomicity, retry, and concurrency. For UI changes, build with npm run build then run npm run test:ui. Browser checks create and remove a separate PostgreSQL database, require CREATEDB permission, and can use CHROMIUM_EXECUTABLE.

Keep documentation accurate when changing mock accounts, routes, storage behavior, or test coverage. Disclose browser verification only when executed. Never collect real payment details or introduce real payment integrations for this prototype.
