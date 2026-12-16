# UI screenshots

Captured December 16, 2026 from the real Next.js production build using Playwright/Chromium, reduced motion, and the America/Los_Angeles browser timezone. These are application screenshots, not design mockups or generated store photographs.

| File                     | View                                                          |
| ------------------------ | ------------------------------------------------------------- |
| 01-marketplace.png       | Signed-out desktop storefront and rewards hero                |
| 02-sign-in.png           | Modal with User, Merchant and Admin email shortcuts           |
| 03-checkout.png          | $36 Daybreak bill: $10 credit, $26 card, $7.80 earned         |
| 04-order.png             | Persistent order confirmation with actual saved references    |
| 05-wallet.png            | Alex's $39.80 post-payment wallet and saved card              |
| 06-merchant.png          | Juniper confirming a customer purchase from the same database |
| 07-admin.png             | Operations overview after the captured sample purchases       |
| 08-mobile-order.png      | Order confirmation at 390px wide                              |
| 09-orders.png            | Alex's history after the Daybreak payment                     |
| 10-mobile-storefront.png | Signed-out storefront at 390px wide                           |

Desktop captures are 1440px wide; some use full-page height. Phone captures are 390px wide. Timestamps and IDs reflect the capture run. The merchant/admin screenshots include a second Juniper purchase so the assigned merchant has a payment to confirm.

To regenerate:

```sh
npm ci
npm run build
npx playwright install chromium
npm run docs:screenshots
```

Use `CHROMIUM_EXECUTABLE=/path/to/chrome` for an existing browser or `DOCS_PORT=3141` if 3140 is in use. The script needs PostgreSQL CREATEDB permission. It creates/seeds its own `plentiful_docs_*` database, makes simulated purchases through the UI, writes these files, closes its server/browser, and drops only that database. The ordinary local application database, purchases and balances remain unchanged.

No screen contains real payment data, production credentials or session tokens. The visible account emails and 00000 verification code are intentional fixture values.
