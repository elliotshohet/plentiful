import { test, expect, openBill, selectIdentity } from "./fixtures";
for (const credit of ["0.00", "10.00", "36.00"]) {
  test(
    "recover committed response with " + credit + " credit after reload",
    async ({ page, customerId }) => {
      await openBill(page);
      await page.getByLabel("Reward credit to apply").fill(credit);
      await page.getByRole("button", { name: "Review payment" }).click();
      await page.route("**/api/checkout", async (route) => {
        const response = await route.fetch();
        expect(response.status()).toBe(200);
        await route.abort("failed");
      });
      await page
        .getByRole("button", { name: /Pay .*card|Pay with credit/ })
        .click();
      await expect(
        page.getByRole("button", { name: "Recover payment receipt" }),
      ).toBeVisible();
      await page.unroute("**/api/checkout");
      await page.reload();
      await page
        .getByRole("button", { name: "Recover payment receipt" })
        .click();
      await expect(
        page.getByRole("heading", { name: "Order confirmed" }),
      ).toBeVisible();
      const account = await (
        await page.request.get("/api/accounts/" + customerId)
      ).json();
      expect(account.summary.orders).toBe(1);
      expect(account.attempts).toHaveLength(1);
      expect(account.balance).toBe(
        4200 -
          Number(credit) * 100 +
          Math.floor((3600 - Number(credit) * 100) * 0.3),
      );
    },
  );
}
test("malformed success preserves reference and receipt survives wallet refresh failure", async ({
  page,
  customerId,
}) => {
  await openBill(page);
  await page.getByRole("button", { name: "Review payment" }).click();
  await page.route("**/api/checkout", async (route) => {
    await route.fetch();
    await route.fulfill({
      status: 200,
      contentType: "application/json",
      body: "not-json",
    });
  });
  await page.getByRole("button", { name: "Pay $36.00 by card" }).click();
  await expect(
    page.getByRole("button", { name: "Recover payment receipt" }),
  ).toBeVisible();
  await page.unroute("**/api/checkout");
  await page.route("**/api/accounts/" + customerId, (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({
        error: "Wallet unavailable",
        code: "UNAVAILABLE",
      }),
    }),
  );
  await page.route("**/api/session", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({
        error: "Wallet unavailable",
        code: "UNAVAILABLE",
      }),
    }),
  );
  await page.getByRole("button", { name: "Recover payment receipt" }).click();
  await expect(
    page.getByRole("heading", { name: "Order confirmed" }),
  ).toBeVisible();
  await expect(page.locator("#main-content").getByRole("alert")).toContainText(
    /Payment confirmed|Wallet unavailable/,
  );
});
test("decline retries once and editing cancels quotes without collectible bills", async ({
  page,
  customerId,
}) => {
  await openBill(page);
  await page.getByRole("button", { name: "Review payment" }).click();
  await page.getByRole("button", { name: "Edit bill" }).click();
  await page.getByRole("button", { name: "Review payment" }).click();
  await page.getByText("Payment testing", { exact: true }).click();
  await page.getByLabel("Test payment result").selectOption("declined");
  await page.getByRole("button", { name: "Pay $36.00 by card" }).click();
  await expect(page.getByRole("alert")).toContainText("credit is unchanged");
  await page.getByLabel("Test payment result").selectOption("approved");
  await page.getByRole("button", { name: "Pay $36.00 by card" }).click();
  await expect(
    page.getByRole("heading", { name: "Order confirmed" }),
  ).toBeVisible();
  const data = await (
    await page.request.get("/api/reports?kind=bills&customer=" + customerId)
  ).json();
  expect(
    data.rows.filter((b: { status: string }) => b.status === "pending"),
  ).toHaveLength(0);
  expect(
    data.rows.filter((b: { status: string }) => b.status === "paid"),
  ).toHaveLength(1);
  expect(
    data.rows.filter((b: { status: string }) => b.status === "cancelled"),
  ).toHaveLength(1);
});

test("mixed payment is accessible and confirms in the merchant workspace", async ({
  page,
  customerId,
}, testInfo) => {
  const { default: AxeBuilder } = await import("@axe-core/playwright");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await openBill(page);
  await page.getByLabel("Reward credit to apply").fill("10.00");
  await page.getByRole("button", { name: "Review payment" }).click();
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  await page.getByRole("button", { name: "Pay $26.00 by card" }).click();
  await expect(
    page.getByRole("heading", { name: "Order confirmed" }),
  ).toBeVisible();
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  await page.setViewportSize({ width: 320, height: 900 });
  await page.screenshot({
    path: testInfo.outputPath("mobile-receipt.png"),
    fullPage: true,
  });
  const account = await (
    await page.request.get("/api/accounts/" + customerId)
  ).json();
  const payment = account.purchases[0];
  expect(payment.card).toBe(2600);
  expect(payment.rewards).toBe(1000);
  expect(payment.earned).toBe(780);
  await page.getByRole("link", { name: "Continue shopping" }).click();
  await selectIdentity(page, "store-" + customerId);
  await page.goto("/merchant?q=" + payment.id);
  await expect(page.getByText(/1 of 1 matching records/)).toBeVisible();
  await expect(page.getByText("Paid", { exact: true })).toBeVisible();
});

for (const scenario of ["delayed", "lost-response"]) {
  test(
    "Demo tools " + scenario + " scenario is deterministic",
    async ({ page }) => {
      await openBill(page, "/?scenario=" + scenario);
      await page.getByRole("button", { name: "Review payment" }).click();
      await page.getByRole("button", { name: "Pay $36.00 by card" }).click();
      if (scenario === "delayed")
        await expect(
          page.getByRole("button", { name: "Processing payment…" }),
        ).toBeVisible();
      else {
        await expect(
          page.getByRole("button", { name: "Recover payment receipt" }),
        ).toBeVisible();
        await page
          .getByRole("button", { name: "Recover payment receipt" })
          .click();
      }
      await expect(
        page.getByRole("heading", { name: "Order confirmed" }),
      ).toBeVisible();
    },
  );
}
