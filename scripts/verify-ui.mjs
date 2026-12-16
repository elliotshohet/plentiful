import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { chromium, expect } from "@playwright/test";
import pg from "pg";

const url = new URL(
  process.env.DATABASE_URL ??
    "postgresql://gather:gather@localhost:5432/gather",
);
const admin = new pg.Client({ connectionString: url.href });
await admin.connect();
const database = "plentiful_browser_" + process.pid;
let browser, server;
try {
  await admin.query(`CREATE DATABASE "${database}"`);
  url.pathname = "/" + database;
  server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "-H",
      "127.0.0.1",
      "-p",
      "3137",
    ],
    { env: { ...process.env, DATABASE_URL: url.href }, stdio: "inherit" },
  );
  const base = "http://127.0.0.1:3137";
  for (let i = 0; ; i++) {
    if (
      await fetch(base + "/api/accounts")
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    if (i === 40 || server.exitCode !== null)
      throw new Error("Test server did not become ready.");
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  browser = await chromium.launch(
    process.env.CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.CHROMIUM_EXECUTABLE }
      : {},
  );
  const page = await browser.newPage();
  await page.route("https://**/*", (route) => route.abort());
  await page.goto(base);
  await page.emulateMedia({ colorScheme: "dark" });
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "Storefront overflows at " + width,
    );
  }
  await page.setViewportSize({ width: 390, height: 900 });
  await page.getByLabel("Search merchants").fill("Daybreak");
  await page.getByRole("button", { name: "Explore Daybreak Coffee" }).click();
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator(".dialog-content")).toHaveCSS(
    "animation-name",
    "none",
  );
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(page.locator(".dialog-content")).toHaveCSS(
    "animation-name",
    "dialog-reveal",
  );
  await page.getByRole("button", { name: /Alex Morgan/ }).click();
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Sign out", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.getByLabel("Quantity", { exact: true }).selectOption("2");
  await page.getByLabel("Reward credit to apply").fill("999");
  await expect(
    page.getByRole("button", { name: "Review payment" }),
  ).toBeDisabled();
  await page.getByLabel("Reward credit to apply").fill("10.00");
  await page.getByRole("button", { name: "Review payment" }).click();
  await page.getByLabel("Test payment result").selectOption("declined");
  await page.getByRole("button", { name: "Pay $26.00 by demo card" }).click();
  await expect(page.getByRole("alert")).toContainText("credit is unchanged");
  await page.getByLabel("Test payment result").selectOption("approved");
  const paidResponse = page.waitForResponse(
    (r) => r.url().endsWith("/api/checkout") && r.ok(),
  );
  await page.getByRole("button", { name: "Pay $26.00 by demo card" }).click();
  const receipt = (await (await paidResponse).json()).receipt;
  await expect(
    page.getByRole("heading", { name: "Purchase confirmed" }),
  ).toBeVisible();
  await expect(page.getByRole("dialog")).toContainText("$7.80");
  await page.getByRole("button", { name: "Continue shopping" }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: /Alex.*39.80/ })).toBeVisible();

  // The merchant sees the exact same bill and payment, including funding split.
  const merchant = await browser.newPage();
  await merchant.goto(base + "/merchant");
  await merchant.getByRole("button", { name: "Refresh", exact: true }).click();
  const billCard = merchant
    .locator("article")
    .filter({ hasText: receipt.billId });
  await billCard.locator("summary").click();
  await expect(billCard).toContainText(receipt.id);
  await expect(billCard).toContainText("Card $26.00");
  await expect(billCard).toContainText("Credit $10.00");
  for (const width of [320, 768, 1440]) {
    await merchant.setViewportSize({ width, height: 900 });
    assert(
      await merchant.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "Merchant view overflows",
    );
  }
  await merchant.close();

  // Lose an actual committed success response, reload, recover the saved intent.
  await page.getByLabel("Search merchants").fill("Daybreak");
  await page.getByRole("button", { name: "Explore Daybreak Coffee" }).click();
  await page.getByRole("button", { name: "Review payment" }).click();
  await page.route("**/api/checkout", async (route) => {
    const committed = await route.fetch();
    assert.equal(committed.status(), 200);
    await route.abort("failed");
  });
  await page.getByRole("button", { name: "Pay $18.00 by demo card" }).click();
  await expect(page.getByRole("alert")).toBeVisible();
  await page.unroute("**/api/checkout");
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Review your payment" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Pay $18.00 by demo card" }).click();
  await expect(
    page.getByRole("heading", { name: "Purchase confirmed" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Continue shopping" }).click();
  const accountAfterLost = await (
    await page.request.get(base + "/api/accounts/alex")
  ).json();
  assert.equal(
    accountAfterLost.purchases.filter((p) => p.merchant === "Daybreak Coffee")
      .length,
    2,
  );

  // A fully credit-funded purchase earns zero.
  await page.getByLabel("Search merchants").fill("Daybreak");
  await page.getByRole("button", { name: "Explore Daybreak Coffee" }).click();
  await page.getByRole("button", { name: "Use max" }).click();
  await page.getByRole("button", { name: "Review payment" }).click();
  await expect(
    page.getByText(
      "Fully funded with credit. No card charge or additional rewards.",
    ),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "Pay with credit", exact: true })
    .click();
  await expect(
    page.getByRole("heading", { name: "Purchase confirmed" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Continue shopping" }).click();
  await page.getByRole("button", { name: /Alex.*27.20/ }).click();
  await expect(page).toHaveURL(base + "/account");
  await expect(
    page.getByRole("heading", { name: "Past orders" }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: /Daybreak Coffee/ })
    .first()
    .click();
  await expect(
    page.getByRole("heading", { name: "Purchase confirmed" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Continue shopping" }).click();
  await page.getByRole("button", { name: "Profile", exact: true }).click();
  await page.getByLabel("Display name").fill("Avery Morgan");
  await page.getByLabel("Email", { exact: true }).fill("avery@example.test");
  await page.getByLabel("Avatar", { exact: true }).selectOption("🌙");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByRole("status")).toContainText("Changes saved");
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await page
    .getByLabel("Apply available reward credit by default at checkout")
    .check();
  await expect(page.getByRole("status")).toContainText("Changes saved");
  await page.reload();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(
    page.getByLabel("Apply available reward credit by default at checkout"),
  ).toBeChecked();
  await page.getByRole("button", { name: "Wallet", exact: true }).click();
  await page.getByLabel("Default demo card").selectOption("weekend");
  await expect(page.getByRole("status")).toContainText("Changes saved");
  await page.reload();
  await page.getByRole("button", { name: "Wallet", exact: true }).click();
  await expect(page.getByLabel("Default demo card")).toHaveValue("weekend");
  await page.setViewportSize({ width: 320, height: 900 });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
    "Account page overflows",
  );
  await page.getByRole("button", { name: "Orders", exact: true }).click();
  await page.getByRole("button", { name: /Sunday Table.*Review bill/ }).click();
  await expect(page.getByLabel("Quantity", { exact: true })).toBeDisabled();
  await page.getByRole("button", { name: "Review payment" }).click();
  await page.getByRole("button", { name: "Pay $58.80 by demo card" }).click();
  await expect(
    page.getByRole("heading", { name: "Purchase confirmed" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Continue shopping" }).click();
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.getByRole("button", { name: /Jordan Lee/ }).click();
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("button", { name: "Orders", exact: true }).click();
  await expect(
    page.getByRole("button", { name: /Daybreak Coffee/ }),
  ).toHaveCount(0);
  const reconciliation = await (
    await page.request.get(base + "/api/merchants")
  ).json();
  assert.deepEqual(reconciliation.reconciliation, []);
  assert.deepEqual(reconciliation.negativeBalances, []);
  console.log(
    "Chromium passed: responsive storefront/account/merchant, reduced motion, server checkout, decline/retry, committed-response loss and reload recovery, credit-only funding, canonical receipts, profiles, settings, account isolation, and reconciliation.",
  );
} finally {
  await browser?.close();
  if (server && server.exitCode === null) {
    const exited = new Promise((resolve) => server.once("exit", resolve));
    server.kill();
    await exited;
  }
  await admin.query(`DROP DATABASE IF EXISTS "${database}" WITH (FORCE)`);
  await admin.end();
}
