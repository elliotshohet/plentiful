import { randomUUID } from "node:crypto";
import AxeBuilder from "@axe-core/playwright";
import { test, expect, selectIdentity, emailSignIn } from "./fixtures";
test("email modal returns to checkout, then opens a persistent order page", async ({
  page,
}) => {
  await page.emulateMedia({ reducedMotion: "reduce" });
  await selectIdentity(page, "");
  await page.goto("/");
  await page.getByLabel("Search merchants").fill("Daybreak");
  await page.getByRole("button", { name: "Explore Daybreak Coffee" }).click();
  await expect(page.getByRole("dialog")).toContainText("Your bill");
  await expect(page.getByLabel("Email address")).toHaveCount(0);
  await page
    .getByLabel("Product or service", { exact: true })
    .selectOption("1");
  await page.getByLabel("Quantity", { exact: true }).selectOption("2");
  await page.getByRole("button", { name: "Continue to checkout" }).click();
  await expect(page.getByRole("dialog")).toContainText("Welcome to Plentiful");
  await expect(page.getByRole("tab")).toHaveCount(0);
  await expect(page.getByLabel("Email address")).toHaveValue(
    "alex@example.test",
  );
  await page.getByRole("button", { name: "Close dialog", exact: true }).click();
  await expect(page.getByLabel("Quantity", { exact: true })).toHaveValue("2");
  await page.getByRole("button", { name: "Continue to checkout" }).click();
  const email = "shopper." + randomUUID() + "@example.test";
  await page.getByLabel("Email address").fill(email);
  await page.getByRole("button", { name: "Continue with email" }).click();
  await page.getByLabel("Verification code").fill("11111");
  await page.getByRole("button", { name: "Verify & continue" }).click();
  await expect(page.getByRole("dialog").getByRole("alert")).toBeVisible();
  await page.getByLabel("Verification code").fill("00000");
  await page.getByRole("button", { name: "Verify & continue" }).click();
  await expect(
    page.getByRole("button", { name: "Review payment" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/:\d+\/$/);
  await expect(page.getByLabel("Verification code")).toHaveCount(0);
  await expect(
    page.getByLabel("Product or service", { exact: true }),
  ).toHaveValue("1");
  await expect(page.getByLabel("Quantity", { exact: true })).toHaveValue("2");
  await page.getByRole("button", { name: "Review payment" }).click();
  await page.getByRole("button", { name: "Pay $37.00 by card" }).click();
  await expect(
    page.getByRole("heading", { name: "Order confirmed" }),
  ).toBeVisible();
  await expect(page).toHaveURL(/\/orders\/[^/?]+$/);
  const url = page.url(),
    id = url.split("/").at(-1)!;
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Order confirmed" }),
  ).toBeVisible();
  for (const width of [320, 768, 1440]) {
    await page.setViewportSize({ width, height: 900 });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  }
  expect(
    (
      await new AxeBuilder({ page })
        .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
        .analyze()
    ).violations,
  ).toEqual([]);
  await page.getByRole("link", { name: "All orders" }).click();
  await expect(
    page.getByRole("heading", { name: "Your orders" }),
  ).toBeVisible();
  await page.getByRole("link", { name: "View order" }).click();
  await expect(page).toHaveURL(url);
  await emailSignIn(page, "another." + randomUUID() + "@example.test");
  expect((await page.request.get("/api/orders/" + id)).status()).toBe(404);
});
