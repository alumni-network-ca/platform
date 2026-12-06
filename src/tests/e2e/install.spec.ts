import { expect, test, type BrowserContext, type Page } from "@playwright/test";
import { blockingViolations } from "./fixtures/a11y";
import { accounts } from "./fixtures/accounts";
import { addressOf, signInAs } from "./fixtures/session";

// Installing the app (docs/design/install-app.md): each address's manifest and icons, and the install card with
// the steps of the person's own browser. lib/pwa/install.ts is unit-tested for every browser; here, the real page.

const IPHONE_SAFARI_26 =
  "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1";

/** A device that has visited on three separate days: the card is due. */
async function seasoned(context: BrowserContext, memory: object = {}) {
  await context.addInitScript(
    (stored) => {
      if (!localStorage.getItem("alumni.install"))
        localStorage.setItem("alumni.install", JSON.stringify(stored));
    },
    {
      days: ["2026-12-01", "2026-12-02", "2026-12-03"],
      dismissedAt: null,
      dismissals: 0,
      ...memory,
    },
  );
}
const card = (page: Page) => page.locator("[data-install-card]");

test.describe("app manifest and icons", () => {
  test("each school is its own app; the root site is Alumni Network", async ({
    page,
    request,
    baseURL,
  }) => {
    const herzliah = await request.get("/api/app/manifest");
    expect(herzliah.headers()["content-type"]).toContain("application/manifest+json");
    expect(await herzliah.json()).toMatchObject({
      name: "Herzliah Alumni",
      short_name: "Herzliah",
      display: "standalone",
      start_url: "/",
      theme_color: "#0B2159",
    });
    const testSchool = await request.get(addressOf(baseURL!, "test-school", "/api/app/manifest"));
    expect((await testSchool.json()).name).toBe("Test School Alumni");
    const root = await request.get(addressOf(baseURL!, null, "/api/app/manifest"));
    expect((await root.json()).name).toBe("Alumni Network");

    for (const variant of ["192", "512", "maskable", "apple"]) {
      const icon = await request.get(`/api/app/icon/${variant}`);
      expect(icon.status()).toBe(200);
      expect(icon.headers()["content-type"]).toBe("image/png");
    }
    expect((await request.get("/api/app/icon/huge")).status()).toBe(404);

    await page.goto("/");
    await expect(page.locator('link[rel="manifest"]')).toHaveAttribute("href", "/api/app/manifest");
    await expect(page.locator('link[rel="apple-touch-icon"]')).toHaveAttribute(
      "href",
      "/api/app/icon/apple",
    );
    await expect(page.locator('meta[name="theme-color"]')).toHaveAttribute("content", "#0B2159");
    await expect(page.locator('meta[name="viewport"]')).toHaveAttribute(
      "content",
      /viewport-fit=cover/,
    );
  });
});

test.describe("install card on an Android phone", () => {
  test.beforeEach(({ isMobile }) => test.skip(!isMobile, "the card is for phones and tablets"));

  test("after a few visits: Chrome's menu steps, and Not now is remembered", async ({
    page,
    context,
    baseURL,
  }) => {
    await seasoned(context);
    await signInAs(context, baseURL!, accounts.alumni);
    await page.goto("/home");
    await expect(card(page)).toContainText("Get the Herzliah Alumni app");
    // Above the floating tab bar, once it has risen in.
    await expect(async () => {
      const box = (await card(page).boundingBox())!;
      const bar = (await page.locator("[data-tab-bar]").boundingBox())!;
      expect(box.y + box.height).toBeLessThanOrEqual(bar.y);
    }).toPass();
    expect(await blockingViolations(page)).toEqual([]);

    await card(page).getByRole("button", { name: "Show me how" }).click();
    const guide = page.getByRole("dialog", { name: "Add Herzliah Alumni to your Home Screen" });
    await expect(guide.getByRole("listitem")).toHaveText([
      /Tap the menu .* at the top right\./,
      /Tap Add to Home screen or Install app\.$/,
      /Tap Install\.$/,
    ]);
    await expect(guide.getByRole("img", { name: "Menu" })).toBeVisible();
    expect(await blockingViolations(page)).toEqual([]);
    await page.keyboard.press("Escape");
    await expect(guide).toHaveCount(0);

    // The guide closed the card for this visit; on the next one it is back until Not now.
    await page.reload();
    await card(page).getByRole("button", { name: "Not now" }).click();
    await expect(card(page)).toHaveCount(0);
    await page.reload();
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(card(page)).toHaveCount(0);

    // The account menu still offers it.
    await page
      .getByRole("banner")
      .getByRole("button", { name: /^Account menu for/ })
      .click();
    await page.getByRole("menuitem", { name: "Install the app" }).click();
    await expect(guide).toBeVisible();
  });

  test("not on a first visit, and never for an applicant", async ({ page, context, baseURL }) => {
    await signInAs(context, baseURL!, accounts.alumni);
    await page.goto("/home");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(card(page)).toHaveCount(0);

    await seasoned(context);
    await signInAs(context, baseURL!, accounts.pending);
    await page.goto("/account/pending");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(card(page)).toHaveCount(0);
  });
});

test.describe("install card on an iPhone", () => {
  test.use({ userAgent: IPHONE_SAFARI_26 });
  test.beforeEach(({ isMobile }) => test.skip(!isMobile, "the card is for phones and tablets"));

  test("Safari on iOS 26: Share, Add to Home Screen, Open as Web App", async ({
    page,
    context,
    baseURL,
  }) => {
    await seasoned(context);
    await signInAs(context, baseURL!, accounts.alumni);
    await page.goto("/directory");
    await card(page).getByRole("button", { name: "Show me how" }).click();
    const guide = page.getByRole("dialog", { name: "Add Herzliah Alumni to your Home Screen" });
    await expect(guide.getByRole("listitem")).toHaveText([
      /Tap Share .* in Safari's toolbar\. Don't see it\? Tap .* first, then Share\./,
      /Scroll down and tap Add to Home Screen\./,
      /Keep Open as Web App on, then tap Add\.$/,
    ]);
    await expect(guide.getByRole("img", { name: "Share" })).toBeVisible();
    // An installed iPhone app has its own sign-in.
    await expect(guide).toContainText("The app keeps its own sign-in");
    expect(await blockingViolations(page)).toEqual([]);
  });

  test("inside the installed app: no card", async ({ page, context, baseURL }) => {
    await seasoned(context);
    await context.addInitScript(() =>
      Object.defineProperty(navigator, "standalone", { get: () => true }),
    );
    await signInAs(context, baseURL!, accounts.alumni);
    await page.goto("/home");
    await expect(page.getByRole("heading", { level: 1 })).toBeVisible();
    await expect(card(page)).toHaveCount(0);
    await page
      .getByRole("banner")
      .getByRole("button", { name: /^Account menu for/ })
      .click();
    await expect(page.getByRole("menuitem", { name: "Install the app" })).toHaveCount(0);
  });
});
