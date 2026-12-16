# Hosting Plentiful on Vercel

## Active deployment

- Live application: https://plentiful.vercel.app
- Project: eshohet/plentiful, linked to elliotshohet/plentiful on GitHub
- Production branch: master; pushing it triggers Vercel deployment
- Runtime: Node.js 24; install with npm ci, build with npm run build
- Database: a dedicated Neon Free resource, plentiful-db, in iad1
- Schema: migrations 000–004 applied with the existing additive SQL runner, then idempotent sample seeding and read-only reconciliation
- Session secret: generated privately and stored only in Vercel production settings

Verified live on December 16, 2026: public storefront/readiness, email-code login, card payment and earned rewards, decline and retry, original receipt replay, credit-only payment, order reload/mobile layout, assigned merchant confirmation, and admin reconciliation. The verification customer hostingcheck20261216@example.test owns three simulated purchases; the named customer seed balances remain unchanged. No local purchases, balances, or archives were uploaded. Preview environments have no production database connection and need their own database/secret before use.

## Required resources

- A Vercel account/project with access to this repository.
- A separate hosted PostgreSQL database, such as a Vercel Marketplace Postgres integration. The local Docker database cannot be reached from Vercel.
- A unique, private BETTER_AUTH_SECRET with at least 32 characters.

Deploy only the simulated prototype. The sign-in code remains the requested, publicly known 00000 and no real funds or emails are used. Local purchases and balances are not uploaded automatically; a new hosted database gets the idempotent sample seed.

## Environment configuration

| Setting            | Hosted value                                                                                           |
| ------------------ | ------------------------------------------------------------------------------------------------------ |
| DATABASE_URL       | The hosted provider's PostgreSQL runtime connection URL, preferably its pooled TLS URL                 |
| BETTER_AUTH_SECRET | A new random value of at least 32 characters, stored as a Vercel environment variable                  |
| BETTER_AUTH_URL    | Optional explicit public HTTPS origin; otherwise derived from Vercel's exact production/deployment URL |
| AUTH_ISOLATED_TEST | Leave unset on hosted deployments                                                                      |

Do not upload the local `.env.local`: its localhost database/origin are development-only. Vercel builds reject a missing/local database URL, a local/non-HTTPS auth origin, or the development secret. Trusted origins are restricted to the configured origin and this project's exact Vercel URLs. Preview deployments select their own URL; production prefers its stable production domain. Each database pool is limited to two connections per hosted function instance; a provider-side pool is still recommended.

## Deployment sequence

1. Authenticate the Vercel CLI (`npx vercel login`) and link/create the Next.js project.
2. Connect a hosted PostgreSQL resource. Use a separate database for this prototype, not another application's database.
3. Set the project environment variables above before building. Keep production and preview data separate if previews will be used.
4. Run the existing SQL migration/seed commands against the hosted database from a trusted terminal. Export its URL securely; use the provider's direct/unpooled URL for migration if it requires that. Never paste credentials into the README or commit an environment file.

   ```sh
   npm run db:migrate
   npm run db:seed
   npm run db:reconcile
   ```

5. Deploy with the default Next.js settings and the repository's `npm run build` command. Prisma Client is generated during installation/build. Migrations never run in request handlers.
6. Check `/api/health`, then verify email-code sign-in, a simulated purchase and its order page, merchant confirmation and admin reporting on the live HTTPS origin.

Never run Prisma `db push`, reset schema, replace seeded balances, or expose the local Docker database to make deployment work. `.vercel/` and environment files must remain ignored. This guide describes deployment requirements; a live URL should only be recorded after an actual deployment and browser verification.
