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
await admin.query(`CREATE DATABASE "${database}"`);
url.pathname = "/" + database;
const server = spawn(
  process.execPath,
  ["node_modules/next/dist/bin/next", "start", "-H", "127.0.0.1", "-p", "3137"],
  {
    env: { ...process.env, DATABASE_URL: url.href },
    stdio: "inherit",
  },
);
const base = "http://127.0.0.1:3137";
let browser;
try {
  for (let i = 0; ; i++) {
    if (
      await fetch(base + "/api/data")
        .then((r) => r.ok)
        .catch(() => false)
    )
      break;
    if (i === 30 || server.exitCode !== null)
      throw new Error("Test server did not become ready");
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  browser = await chromium.launch(
    process.env.CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.CHROMIUM_EXECUTABLE }
      : {},
  );
  const page = await browser.newPage();
  await page.route("https://**/*", (route) => route.abort());
  await page.goto(base + "/checkout");
  await expect(
    page.getByRole("heading", { name: "Checkout", exact: true }),
  ).toBeVisible();
  await page.emulateMedia({ colorScheme: "dark" });
  await page.evaluate(() => localStorage.setItem("plentiful-theme", "dark"));
  await page.reload();
  await expect(page.locator("html")).toHaveAttribute("data-theme", "light");
  await expect(page.getByRole("combobox", { name: "Color theme" })).toHaveCount(
    0,
  );
  await expect(page.locator("header .wordmark-light")).toBeVisible();
  for (const width of [320, 390, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    for (const view of ["Activity", "Merchant view", "Discover"]) {
      await page.getByRole("button", { name: view, exact: true }).click();
      assert(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
        `${view} overflows at ${width}px`,
      );
    }
  }
  const overview = page.locator(".overview");
  await expect(overview).toHaveCSS("animation-name", "view-enter");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(overview).toHaveCSS("animation-name", "none");
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.addStyleTag({ content: "html { zoom: 2; }" });
  assert(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth + 2,
    ),
    "Checkout overflows at 200% CSS zoom",
  );
  await page.addStyleTag({ content: "html { zoom: 1; }" });
  await page.setViewportSize({ width: 320, height: 900 });
  const toggle = page.getByRole("switch");
  await toggle.focus();
  await page.keyboard.press("Space");
  await expect(toggle).toHaveAttribute("aria-checked", "true");
  await page.getByLabel("Reward credit to apply").fill("99");
  await expect(page.locator("#reward-error")).toContainText("up to $42.00");
  await page.getByLabel("Reward credit to apply").fill("20.00");
  await page.getByText("Demo options", { exact: true }).click();
  await page.getByLabel("Simulate a declined card").check();
  await page.getByRole("button", { name: "Pay $66.00 by card" }).click();
  await expect(page.locator(".payment-error")).toContainText(
    "Your rewards have not been used",
  );
  await expect(
    page.getByRole("button", { name: "Pay $66.00 by card" }),
  ).toBeEnabled();
  await page.getByRole("button", { name: "Use approved demo card" }).click();
  await page.getByRole("button", { name: "Pay $66.00 by card" }).click();
  await expect(
    page.getByRole("heading", { name: "Payment confirmed" }),
  ).toBeVisible();
  await expect(page.getByText("$19.80 earned", { exact: true })).toBeVisible();
  await page
    .getByRole("button", { name: "Merchant view", exact: true })
    .click();
  await expect(
    page.getByRole("row").filter({ hasText: "ST-1042" }),
  ).toContainText("$66.00");
  // Provide enough demo credit to exercise the fully funded path in this isolated DB.
  const fixture = new pg.Client({ connectionString: url.href });
  await fixture.connect();
  try {
    await fixture.query(
      "INSERT INTO reward_ledger (customer_id, amount, kind) VALUES ('alex', 3000, 'test_credit')",
    );
  } finally {
    await fixture.end();
  }
  await page.reload();
  await page.getByRole("button", { name: /Form Studio/ }).click();
  await page.getByRole("switch").click();
  await page.getByRole("button", { name: "Use max" }).click();
  await expect(
    page.getByText("No card charge or rewards earned."),
  ).toBeVisible();
  await expect(
    page.getByText("Simulated payment · No real charge"),
  ).toHaveCount(0);
  await page
    .getByRole("button", { name: "Pay with rewards", exact: true })
    .click();
  await expect(page.getByText("$0.00 earned", { exact: true })).toBeVisible();
  await page.goto(base);
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    assert(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "Storefront overflows",
    );
  }
  await page.getByLabel("Search merchants").fill("Daybreak");
  await page.getByRole("button", { name: "Explore Daybreak Coffee" }).click();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await expect(page.locator(".dialog-content")).toHaveCSS(
    "animation-name",
    "dialog-reveal",
  );
  await page.emulateMedia({ reducedMotion: "reduce" });
  await expect(page.locator(".dialog-content")).toHaveCSS(
    "animation-name",
    "none",
  );
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await page.getByRole("button", { name: /Alex Morgan/ }).click();
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "Sign out", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.getByLabel("Quantity", { exact: true }).selectOption("2");
  await page.getByLabel("Reward credit to apply").fill("10.00");
  await page.getByRole("button", { name: "Review payment" }).click();
  await page.getByLabel("Test payment result").selectOption("declined");
  await page.getByRole("button", { name: "Pay $26.00 by demo card" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toContainText(
    "credit is unchanged",
  );
  await page.getByLabel("Test payment result").selectOption("approved");
  await page.getByRole("button", { name: "Pay $26.00 by demo card" }).click();
  await expect(page.getByRole("dialog")).toContainText("$7.80");
  await expect(
    page.getByRole("heading", { name: "Purchase confirmed" }),
  ).toBeVisible();
  await page.getByRole("button", { name: "Continue shopping" }).click();
  await page.reload();
  await expect(page.getByRole("button", { name: /Alex.*39.80/ })).toBeVisible();
  await page.getByRole("button", { name: /Alex.*39.80/ }).click();
  await expect(page).toHaveURL(base + "/account");
  await page.getByRole("button", { name: "Orders", exact: true }).click();
  await page.getByRole("button", { name: /Daybreak Coffee/ }).click();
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
  await page.getByLabel("Apply available reward credit by default at checkout").check();
  await page.reload();
  await page.getByRole("button", { name: "Settings", exact: true }).click();
  await expect(page.getByLabel("Apply available reward credit by default at checkout")).toBeChecked();
  await page.getByRole("button", { name: "Wallet", exact: true }).click();
  await page.getByLabel("Default demo card").selectOption("weekend");
  await page.reload();
  await page.getByRole("button", { name: "Wallet", exact: true }).click();
  await expect(page.getByLabel("Default demo card")).toHaveValue("weekend");
  await page.setViewportSize({width:320,height:900});
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),"Account page overflows");
  await page.getByRole("button", { name: "Sign out", exact: true }).click();
  await page.getByRole("button", { name: /Jordan Lee/ }).click();
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await page.getByRole("button", { name: "Orders", exact: true }).click();
  await expect(
    page.getByRole("button", { name: /Daybreak Coffee/ }),
  ).toHaveCount(0);
  console.log(
    "Chromium passed: responsive layouts, keyboard toggle, validation, decline/retry, mixed payment, merchant confirmation, fully reward-funded checkout payment, storefront accounts, profile persistence, billing review, saved receipts, account isolation, and reduced-motion dialogs.",
  );
} finally {
  await browser?.close();
  if (server.exitCode === null) {
    const exited = new Promise((resolve) => server.once("exit", resolve));
    server.kill();
    await exited;
  }
  await admin.query(`DROP DATABASE "${database}" WITH (FORCE)`);
  await admin.end();
}
