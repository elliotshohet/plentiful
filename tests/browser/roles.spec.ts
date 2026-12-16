import AxeBuilder from "@axe-core/playwright";
import { test, expect, selectIdentity } from "./fixtures";
for (const [role, label, email, path, heading] of [
  ["customer", "User", "alex@example.test", "/", "Shop local."],
  [
    "merchant",
    "Merchant",
    "merchant@example.test",
    "/merchant",
    "Merchant payments",
  ],
  ["admin", "Admin", "admin@example.test", "/admin", "Admin dashboard"],
] as const) {
  test(
    role + " quick account uses modal sign-in and prefilled code",
    async ({ page }, testInfo) => {
      await selectIdentity(page, "");
      await page.goto("/");
      await page.getByRole("button", { name: "Sign in", exact: true }).click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await page
        .getByRole("group", { name: "Choose account" })
        .getByRole("button", { name: label, exact: true })
        .click();
      await expect(page.getByLabel("Email address")).toHaveValue(email);
      await page.setViewportSize({ width: 320, height: 900 });
      await page.emulateMedia({ reducedMotion: "reduce" });
      expect(
        (
          await new AxeBuilder({ page })
            .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
            .analyze()
        ).violations,
      ).toEqual([]);
      await page.screenshot({
        path: testInfo.outputPath(role + "-login.png"),
        fullPage: true,
      });
      await page.getByRole("button", { name: "Continue with email" }).click();
      await expect(page.getByLabel("Verification code")).toHaveValue("00000");
      await page.getByRole("button", { name: "Verify & continue" }).click();
      await expect(page).toHaveURL(
        new RegExp(path === "/" ? ":\\d+/$" : path + "(?:\\?|$)"),
      );
      await expect(page.getByRole("heading", { level: 1 })).toContainText(
        heading,
      );
      if (role === "merchant") {
        await expect(page.getByLabel("Merchant", { exact: true })).toHaveValue(
          "merchant-1",
        );
        await page.goto("/admin");
        await expect(page).toHaveURL(/\/merchant$/);
      } else if (role === "customer") {
        await page.goto("/admin");
        await expect(page).toHaveURL(/:\d+\/$/);
      } else {
        await page.goto("/");
        await expect(page).toHaveURL(/\/admin$/);
      }
      await page
        .getByRole("banner")
        .getByRole("button", { name: "Sign out", exact: true })
        .click();
      await expect(page.getByRole("dialog")).toBeVisible();
      await expect(page.getByLabel("Email address")).toHaveValue(
        "alex@example.test",
      );
    },
  );
}
test("guest protected pages open the sign-in modal with the matching account", async ({
  page,
}) => {
  await selectIdentity(page, "");
  await page.goto("/merchant");
  await expect(page).toHaveURL(/signin=merchant/);
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.getByLabel("Email address")).toHaveValue(
    "merchant@example.test",
  );
  await page.getByRole("button", { name: "Close dialog" }).click();
  await page.goto("/admin");
  await expect(page.getByRole("dialog")).toContainText("Admin sign in");
  await expect(page.getByLabel("Email address")).toHaveValue(
    "admin@example.test",
  );
});
test("account sign-in is a dismissible modal and the storefront lists ten stores", async ({
  page,
}) => {
  await selectIdentity(page, "");
  await page.goto("/account");
  await expect(page.getByRole("dialog")).toBeVisible();
  await expect(page.locator(".store-card")).toHaveCount(10);
  for (const name of ["User", "Merchant", "Admin"])
    await expect(
      page
        .getByRole("group", { name: "Choose account" })
        .getByRole("button", { name, exact: true }),
    ).toBeVisible();
  await page.getByRole("button", { name: "Close dialog" }).click();
  await expect(page.getByRole("dialog")).toHaveCount(0);
  await expect(page.getByRole("heading", { level: 1 })).toContainText(
    "Get 30% back.",
  );

  await expect(
    page.getByRole("button", { name: "Sign in", exact: true }),
  ).toHaveCount(1);
});
