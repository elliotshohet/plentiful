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
      await use(id);
    } finally {
      await c.end();
    }
  },
  page: async ({ page, customerId }, use) => {
    await page.addInitScript(
      (id) => localStorage.setItem("plentiful-session-v2", id),
      customerId,
    );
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
