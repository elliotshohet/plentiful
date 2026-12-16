import AxeBuilder from "@axe-core/playwright";
import { test, expect, selectIdentity } from "./fixtures";
test("responsive workspaces, keyboard navigation, local fonts, and accessibility", async ({
  page,
  customerId,
}) => {
  for (const route of [
    "/",
    "/account",
    "/orders",
    "/merchant",
    "/admin",
    "/demo",
    "/about",
    "/faq",
    "/contact",
  ]) {
    await selectIdentity(
      page,
      route === "/admin"
        ? "admin-demo"
        : route === "/merchant"
          ? "merchant-demo"
          : customerId,
    );
    await page.goto(route);
    await expect(page.locator("h1")).toBeVisible();
    for (const width of [320, 768, 1440]) {
      await page.setViewportSize({ width, height: 900 });
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth,
        ),
      ).toBe(true);
    }
    if (route === "/admin")
      await expect(
        page.getByRole("heading", { name: "Overview", exact: true }),
      ).toBeVisible();
    await page.emulateMedia({ reducedMotion: "reduce" });
    const results = await new AxeBuilder({ page })
      .withTags(["wcag2a", "wcag2aa", "wcag21aa"])
      .analyze();
    expect(
      results.violations.map((v) => ({
        id: v.id,
        nodes: v.nodes
          .slice(0, 3)
          .map((n) => ({ target: n.target, reason: n.failureSummary })),
        count: v.nodes.length,
      })),
      route,
    ).toEqual([]);
  }
  await page.setViewportSize({ width: 320, height: 900 });
  await page.goto("/");
  await page.getByRole("button", { name: "Open navigation" }).click();
  await page.getByRole("link", { name: "Account", exact: true }).last().click();
  await expect(page).toHaveURL(/\/account/);
  await page.goto("/");
  await page.keyboard.press("Tab");
  await expect(
    page.getByRole("link", { name: "Skip to main content" }),
  ).toBeFocused();
  await page.keyboard.press("Enter");
  await expect(page.locator("#main-content")).toBeFocused();
  // A 320 CSS-pixel viewport models 1280px at 400% browser zoom;
  // additionally exercise 200% text sizing without distorting media queries.
  await page.setViewportSize({ width: 320, height: 900 });
  await page.addStyleTag({ content: "html{font-size:200%}" });
  const zoomLayout = await page.evaluate(() => ({
    fits: document.documentElement.scrollWidth <= innerWidth,
    overflow: Array.from(document.querySelectorAll("body *"))
      .filter(
        (el) =>
          el.getBoundingClientRect().right > innerWidth + 1 &&
          el.getBoundingClientRect().width > 0,
      )
      .slice(0, 8)
      .map((el) => ({
        tag: el.tagName,
        class: el.className,
        right: el.getBoundingClientRect().right,
      })),
  }));
  expect(zoomLayout.fits, JSON.stringify(zoomLayout.overflow)).toBe(true);
});
test("account sections and filters survive reload and Back, failed saves stay unsaved", async ({
  page,
}) => {
  await page.goto("/account?section=Profile");
  await page.getByLabel("Display name").fill("Unsaved Name");
  await page.route("**/api/accounts/*", (route) =>
    route.request().method() === "PATCH"
      ? route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({
            error: "Save unavailable",
            code: "UNAVAILABLE",
          }),
        })
      : route.continue(),
  );
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.locator("#account-error")).toContainText(
    "Save unavailable",
  );
  await expect(page.getByRole("status")).toContainText("not saved");
  await page.unroute("**/api/accounts/*");
  await page.getByRole("button", { name: "Save profile" }).click();
  await expect(page.getByRole("status")).toContainText("Changes saved");
  await page.reload();
  await expect(page.getByLabel("Display name")).toHaveValue("Unsaved Name");
  await page.getByRole("button", { name: "Wallet", exact: true }).click();
  await page.goBack();
  await expect(page.getByLabel("Display name")).toBeVisible();
});
test("admin server search, scopes, receipt, and query-backed sections", async ({
  page,
}) => {
  await selectIdentity(page, "admin-demo");
  await page.goto("/admin?section=Payments");
  await page.getByLabel("Search payments").fill("demo-st");
  await expect(page.getByText(/1 of 1 matching records/)).toBeVisible();
  await page.getByRole("button", { name: "View receipt" }).click();
  await expect(page.getByRole("dialog")).toContainText("demo-st");
  await page.getByRole("button", { name: "Continue shopping" }).click();
  await page.reload();
  await expect(page.getByLabel("Search payments")).toHaveValue("demo-st");
  await page.getByRole("button", { name: "Customers", exact: true }).click();
  await expect(page.getByLabel("Search customers")).toHaveValue("");
  await page.getByLabel("Search customers").fill("no-such-account");
  await expect(page.getByText("No records match these filters.")).toBeVisible();
});

test("account switching discards delayed responses from the prior account", async ({
  page,
}) => {
  await page.goto("/account?section=Profile");
  await expect(page.getByLabel("Display name")).toHaveValue("Demo Customer");
  let release!: () => void, started!: () => void;
  const held = new Promise<void>((r) => {
      release = r;
    }),
    requested = new Promise<void>((r) => {
      started = r;
    });
  let captured = false;
  await page.route("**/api/session", async (route) => {
    if (captured) {
      await route.continue();
      return;
    }
    captured = true;
    const response = await route.fetch();
    started();
    await held;
    await route.fulfill({ response }).catch(() => {});
  });
  await page.evaluate(() => window.dispatchEvent(new Event("focus")));
  await requested;
  await selectIdentity(page, "jordan");
  await expect(page.getByLabel("Display name")).toHaveValue("Jordan Lee");
  release();
  await expect(page.getByLabel("Display name")).toHaveValue("Jordan Lee");
});

test("Demo tools selects the empty persona and labels synthetic attention", async ({
  page,
}) => {
  await selectIdentity(page, "newcomer");
  await page.goto("/account");
  await expect(
    page.getByText("Taylor Chen", { exact: true }).first(),
  ).toBeVisible();
  await expect(page.getByText("$0.00", { exact: true }).first()).toBeVisible();
  await expect(
    page
      .getByRole("region", { name: "Orders", exact: true })
      .getByText("No records match these filters."),
  ).toBeVisible();
  await selectIdentity(page, "admin-demo");
  await page.goto("/admin?scenario=attention");
  await expect(page.getByText(/synthetic/i).first()).toBeVisible();
});
