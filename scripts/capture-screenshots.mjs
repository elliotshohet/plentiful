import pg from "pg";
import { spawn } from "node:child_process";
import { mkdir } from "node:fs/promises";
import { chromium, expect } from "@playwright/test";

// Capture actual UI against fresh fixtures, never the developer's financial data.
const source = new URL(
  process.env.DATABASE_URL ??
    "postgresql://gather:gather@localhost:5432/gather",
);
const admin = new pg.Client({ connectionString: source.href });
const database = "plentiful_docs_" + process.pid;
const port = Number(process.env.DOCS_PORT ?? 3140);
if (!Number.isInteger(port) || port < 1024 || port > 65535)
  throw new Error("Invalid DOCS_PORT");
const origin = "http://127.0.0.1:" + port;
const output = "docs/screenshots";
let created = false,
  server,
  browser;
async function command(args, env) {
  const child = spawn(process.execPath, args, { env, stdio: "inherit" });
  const code = await new Promise((resolve) => child.once("exit", resolve));
  if (code !== 0) throw new Error("Screenshot setup failed with " + code);
}
await admin.connect();
try {
  await admin.query(`CREATE DATABASE "${database}"`);
  created = true;
  source.pathname = "/" + database;
  const env = {
    ...process.env,
    DATABASE_URL: source.href,
    BETTER_AUTH_URL: origin,
    AUTH_ISOLATED_TEST: "1",
    LOG_LEVEL: "silent",
  };
  await command(["--import", "tsx", "scripts/seed.ts"], env);
  server = spawn(
    process.execPath,
    [
      "node_modules/next/dist/bin/next",
      "start",
      "--hostname",
      "127.0.0.1",
      "--port",
      String(port),
    ],
    { env, stdio: "inherit" },
  );
  let ready = false;
  for (let i = 0; i < 60; i++) {
    if (server.exitCode !== null)
      throw new Error("Screenshot server exited; choose an unused DOCS_PORT");
    try {
      const response = await fetch(origin + "/api/health");
      if (response.ok) {
        await new Promise((r) => setTimeout(r, 100));
        if (server.exitCode !== null)
          throw new Error("Screenshot port already in use");
        ready = true;
        break;
      }
    } catch {}
    await new Promise((r) => setTimeout(r, 500));
  }
  if (!ready) throw new Error("Screenshot server did not become ready");
  await mkdir(output, { recursive: true });
  browser = await chromium.launch({
    headless: true,
    ...(process.env.CHROMIUM_EXECUTABLE
      ? { executablePath: process.env.CHROMIUM_EXECUTABLE }
      : {}),
  });
  const context = await browser.newContext({
    viewport: { width: 1440, height: 1000 },
    deviceScaleFactor: 1,
    reducedMotion: "reduce",
    timezoneId: "America/Los_Angeles",
  });
  const page = await context.newPage();
  const go = (path) => page.goto(origin + path);
  const shot = (name, fullPage = false) =>
    page.screenshot({
      path: output + "/" + name + ".png",
      fullPage,
      animations: "disabled",
    });
  async function signOut() {
    await page
      .getByRole("banner")
      .getByRole("button", { name: "Sign out", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toBeVisible();
  }
  async function signIn(label) {
    await page
      .getByRole("group", { name: "Choose account" })
      .getByRole("button", { name: label, exact: true })
      .click();
    await page.getByRole("button", { name: "Continue with email" }).click();
    await expect(page.getByLabel("Verification code")).toHaveValue("00000");
    await page.getByRole("button", { name: "Verify & continue" }).click();
    await expect(page.getByRole("dialog")).toHaveCount(0);
  }
  async function offer(name) {
    await go("/");
    await page.getByLabel("Search merchants").fill(name);
    await page.getByRole("button", { name: "Explore " + name }).click();
    await expect(page.getByRole("dialog")).toContainText("Your bill");
  }
  await go("/");
  await expect(page.locator(".store-card")).toHaveCount(10);
  await shot("01-marketplace");
  await page.getByRole("button", { name: "Sign in", exact: true }).click();
  await expect(page.getByRole("dialog")).toBeVisible();
  await shot("02-sign-in");
  await signIn("User");
  await offer("Daybreak Coffee");
  await page.getByLabel("Quantity", { exact: true }).selectOption("2");
  await page.getByLabel("Reward credit to apply").fill("10.00");
  await page.getByRole("button", { name: "Review payment" }).click();
  await expect(
    page.getByRole("button", { name: "Pay $26.00 by card" }),
  ).toBeVisible();
  await shot("03-checkout");
  await page.getByRole("button", { name: "Pay $26.00 by card" }).click();
  await expect(
    page.getByRole("heading", { name: "Order confirmed" }),
  ).toBeVisible();
  await expect(
    page.getByRole("link", { name: "Rewards $39.80", exact: true }),
  ).toBeVisible();
  await shot("04-order", true);
  await page.setViewportSize({ width: 390, height: 1000 });
  await shot("08-mobile-order", true);
  await page.setViewportSize({ width: 1440, height: 1000 });
  await go("/account?section=Wallet");
  await expect(page.getByLabel("Default card", { exact: true })).toBeVisible();
  await shot("05-wallet", true);
  await go("/orders");
  await expect(page.getByRole("link", { name: "View order" })).toHaveCount(3);
  await shot("09-orders", true);
  // Give the seeded merchant a real UI-generated, simulated purchase to confirm.
  await offer("Juniper Hair Co.");
  await page.getByRole("button", { name: "Review payment" }).click();
  await page.getByRole("button", { name: "Pay $78.00 by card" }).click();
  await expect(
    page.getByRole("heading", { name: "Order confirmed" }),
  ).toBeVisible();
  const reference = page.url().split("/").at(-1);
  await signOut();
  await signIn("Merchant");
  await expect(
    page.getByRole("heading", { name: "Merchant payments" }),
  ).toBeVisible();
  await go("/merchant?q=" + encodeURIComponent(reference));
  await expect(page.getByText(/1 of 1 matching records/)).toBeVisible();
  await expect(page.getByText("Paid", { exact: true })).toBeVisible();
  await shot("06-merchant", true);
  await signOut();
  await signIn("Admin");
  await expect(
    page.getByRole("heading", { name: "Overview", exact: true }),
  ).toBeVisible();
  await shot("07-admin", true);
  await signOut();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await go("/");
  await page.setViewportSize({ width: 390, height: 1000 });
  await expect(page.locator(".store-card")).toHaveCount(10);
  await shot("10-mobile-storefront");
  console.log(
    "Captured ten real UI screenshots in " +
      output +
      " using an isolated database.",
  );
} finally {
  await browser?.close();
  if (server && server.exitCode === null) {
    const stopped = new Promise((resolve) => server.once("exit", resolve));
    server.kill("SIGTERM");
    await Promise.race([
      stopped,
      new Promise((resolve) => setTimeout(resolve, 5000)),
    ]);
    if (server.exitCode === null) {
      server.kill("SIGKILL");
      await stopped;
    }
  }
  if (created) await admin.query(`DROP DATABASE "${database}" WITH (FORCE)`);
  await admin.end();
}
