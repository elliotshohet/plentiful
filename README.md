# Plentiful

A local-shopping prototype with 20 fictional merchants and 40 offers. The marketplace includes mock sign-in, a bill review flow, saved demo cards, reward credit, receipts, a wallet, and profile settings. All payments are simulations.

## Local setup

Use Node.js 22.9+ and Docker Compose.

```sh
npm ci
cp .env.example .env.local
docker compose up -d
npm run db:seed
npm run dev
```

Open http://localhost:3000. A production-mode local run uses `npm run build` followed by `npm start`.

The PostgreSQL checkout also runs at `/checkout`. Its default connection is `postgresql://gather:gather@localhost:5432/gather`. Next.js loads .env.local. Standalone seed and test scripts use the default connection or an exported DATABASE_URL. Seed setup is idempotent. Docker's gather_data volume preserves existing PostgreSQL transactions.

## Demo accounts

Choose **Sign in**, or select an offer to open the account dialog. Choose an account to fill its email and demo password, then submit.

| Account | Email | Password | Starting credit |
| --- | --- | --- | --- |
| Alex Morgan | alex@example.test | plentiful-demo | $42.00 |
| Jordan Lee | jordan@example.test | plentiful-demo | $36.00 |

Each account has a seeded purchase, two fictional saved cards, and separate profile, transaction, and reward records. Profile settings support a display name, email, and preset avatar. Changing the email changes the demo sign-in email in this browser. Wallet settings select the default card. Sign out and choose the other account to demonstrate isolation.

Guest balances are labeled through the sign-in action and use sample data. All storefront merchants and reviews are fictional.

## Purchase walkthrough

1. Sign in as Alex and open Daybreak Coffee.
2. Choose the $18 coffee tasting flight and quantity 2.
3. Apply $10 in reward credit, then choose **Review payment**.
4. The bill is $36, the card pays $26, and earned credit is $7.80.
5. Select **Decline payment** and submit. The error confirms credit is unchanged. The declined attempt appears in the account's payment attempts.
6. Choose **Approve payment** and retry. A receipt records the line item, quantity, timestamp, reference, funding split, and earned credit.
7. Close the receipt and inspect Wallet and Purchases. Alex's balance is now $39.80.
8. Reload to confirm persistence. Purchase history can reopen receipts.
9. For full credit funding, select a lower-priced offer and choose **Use max**. The review shows no card charge and zero additional credit earned.

Demo prices include applicable taxes, with no additional fees. Quantity is limited to 1–5. No card number, bank account, or real payment processor is used.

## Architecture and tradeoffs

- Next.js App Router, React, TypeScript, Tailwind CSS v4, local shadcn-style UI components, Radix dialog primitives, and Lucide icons. The design uses the official Plentiful wordmark and Outfit font in a fixed light theme.
- Storefront mock accounts use browser local storage under versioned Plentiful keys. This keeps the expanded account experience self-contained. Sessions and purchases persist in the same browser. Clearing site data resets these accounts. Existing older demo keys are left intact.
- This is a mock account selector and credential check. It provides no server-side authentication or access protection. Use fictional credentials locally.
- Storefront balances are derived from opening credit plus earned credit minus redemptions. Money uses integer cents. Rewards are floor(card-funded cents × 30 / 100). Credit-funded portions earn zero.
- A local Web Lock serializes storefront payments across tabs, and each reviewed purchase has a stable reference. Repeated submissions with the same reference return the saved result. A changed balance requires bill review again.
- Successful purchases and attempts are saved together in one local-storage account document. Storage errors surface in the checkout. Declines append an attempt without changing the balance.
- The original PostgreSQL flow at /checkout retains its two merchants, transaction records, and append-only reward ledger. Customer and bill row locks, a unique bill payment, and a database transaction prevent double payments and overspending.
- Storefront account records and PostgreSQL checkout records are separate demo datasets. The storefront does not send financial requests to the PostgreSQL route.
- No booking, POS integration, merchant bank settlement, real funds, authentication service, or deployment is included. Refunds and uploaded avatars are future work.
- A production implementation would unify accounts and purchases in PostgreSQL, add real authorization, use versioned schema migrations, and replace the mock processor. Current local-storage records can be edited by the browser user.

## Verification

```sh
npm test
npm run test:integration
npm run build
npx playwright install chromium
npm run test:ui
```

Integration tests require PostgreSQL. They exercise the actual checkout route for failure rollback, repeat submissions, and concurrent credit spending. They restore their temporary records.

Browser checks start a production server on port 3137 with a temporary PostgreSQL database. The configured role needs permission to create databases. Set CHROMIUM_EXECUTABLE to an installed Chromium binary if needed. Tests check responsive layouts, reduced motion, light-only appearance, PostgreSQL checkout, storefront sign-in, quantity and credit calculations, decline/retry, receipt reopening, profile edits, persistence, and account switching. The temporary database is removed after the run.

## Source map

- app/marketplace/page.tsx — public storefront, account integration, purchase entry.
- components/marketplace/account-panel.tsx — sign-in, wallet, history, and profile.
- components/marketplace/purchase-flow.tsx — bill, review, simulated payment, and receipt.
- lib/mock-accounts.ts — local records, mock account seed, balance, and idempotency.
- app/checkout/page.tsx and app/api/checkout/route.ts — PostgreSQL checkout demonstration.
- lib/db.ts — PostgreSQL schema bootstrap, seed, and read queries.
- lib/rewards.ts — shared reward calculation.
- components/ui — local shared controls and accessible Radix modal.

## Tools and time

OpenAI Codex assisted with design, implementation, documentation, and verification. Dependencies are listed in package.json and pinned in package-lock.json. The logo came from https://plentifultechnologies.com/. Google Fonts supplies Outfit. Lucide supplies interface icons. No real customer or card data is used.

This project has been expanded through multiple interactive sessions beyond the original assessment brief. Total active human time has not been instrumented. Earlier session estimates were rough and should be reconciled with the candidate's own time log before submission or invoicing. Keep the assessment's four-hour limit in mind when deciding which version to submit.

## Interaction design

Dialogs fade and scale into place, billing steps use a short entrance, processing displays a spinner, and receipts animate the confirmation check. Reduced-motion preferences disable animation and transitions. Radix handles focus trapping and escape dismissal. Processing temporarily prevents dialog dismissal and duplicate submission.

## Account and billing screen

Click the header balance to navigate to /account. The page supports direct links and reloads. It opens on Orders, with reopenable receipts and payment-attempt history. Profile edits the display name, email, and avatar. Wallet chooses the default demo card and shows earned, used, and available credit. Settings persists the default reward-redemption preference and an illustrative local-shop-updates preference. No messages are sent. Signed-out visitors can select and sign in to a demo account on the same screen.
