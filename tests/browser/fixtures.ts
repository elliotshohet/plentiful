import { test as base, expect } from "@playwright/test";
import pg from "pg";
import { randomUUID } from "node:crypto";
export const test = base.extend<{ customerId: string }>({
  customerId: async ({}, use) => {
    const id = "browser-" + randomUUID(),
      c = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await c.connect();
    try {
      await c.query(
        "INSERT INTO customers(id,name,email) VALUES ($1,'Demo Customer',$2)",
        [id, id + "@example.test"],
      );
      await c.query(
        "INSERT INTO reward_ledger(customer_id,amount,kind) VALUES ($1,4200,'opening')",
        [id],
      );
      await c.query(
        "INSERT INTO customers(id,name,email,role,merchant_id) VALUES ($1,'Coffee Merchant',$2,'merchant','merchant-17')",
        ["store-" + id, "store-" + id + "@example.test"],
      );
      await use(id);
    } finally {
      await c.end();
    }
  },
  page: async ({ page, customerId }, use) => {
    await emailSignIn(page, customerId + "@example.test");
    await use(page);
  },
});
export { expect };
export async function openBill(
  page: import("@playwright/test").Page,
  url = "/",
) {
  await page.goto(url);
  await expect(page.getByRole("button", { name: /Demo.*42.00/ })).toBeVisible();
  await page.getByLabel("Search merchants").fill("Daybreak");
  await page.getByRole("button", { name: "Explore Daybreak Coffee" }).click();
  await page.getByLabel("Quantity", { exact: true }).selectOption("2");
}

export async function emailSignIn(
  page: import("@playwright/test").Page,
  email: string,
) {
  const origin = "http://127.0.0.1:3137";
  const sent = await page.request.post(
    "/api/auth/email-otp/send-verification-otp",
    { headers: { Origin: origin }, data: { email, type: "sign-in" } },
  );
  expect(sent.ok(), await sent.text()).toBe(true);
  const signed = await page.request.post("/api/auth/sign-in/email-otp", {
    headers: { Origin: origin },
    data: { email, otp: "00000" },
  });
  expect(signed.ok(), await signed.text()).toBe(true);
  const current = await page.request.get("/api/session");
  expect(current.ok(), await current.text()).toBe(true);
}
export async function selectIdentity(
  page: import("@playwright/test").Page,
  id: string,
) {
  await page.request.post("/api/auth/sign-out", {
    headers: { Origin: "http://127.0.0.1:3137" },
  });
  if (id) {
    const c = new pg.Client({ connectionString: process.env.DATABASE_URL });
    await c.connect();
    try {
      const { rows } = await c.query(
        "SELECT email FROM customers WHERE id=$1",
        [id],
      );
      if (!rows[0]) throw new Error("Unknown fixture identity");
      await emailSignIn(page, rows[0].email);
    } finally {
      await c.end();
    }
  }
  if (page.url() !== "about:blank")
    await page.evaluate(() =>
      window.dispatchEvent(
        new StorageEvent("storage", { key: "plentiful-session-v2" }),
      ),
    );
}
