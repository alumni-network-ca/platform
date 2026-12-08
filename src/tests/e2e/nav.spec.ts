import { expect, test, type Page } from "./fixtures/test";
import { blockingViolations } from "./fixtures/a11y";
import { accounts } from "./fixtures/accounts";
import { addressOf, signInAs } from "./fixtures/session";

// The nav bar on every page (docs/design/nav-bar.md): what each nav role sees, the account menu's keyboard
// behaviour, and accessibility with the menu open. tests/unit/lib/auth/nav.test.ts covers every role's mapping in
// detail.

/** The platform console's address: admin.localhost, a label swap of the base URL like a school's. */
const admin = (baseURL: string, path = "/") => addressOf(baseURL, "admin", path);
const accountButton = (page: Page) =>
  page.getByRole("banner").getByRole("button", { name: /^Account menu for/ });
/**
 * Each menu item's label, without its chip. "Install the app" depends on the device and browser, not the role:
 * install.spec.ts covers it.
 */
const menuItems = (page: Page) =>
  page
    .getByRole("menu")
    .getByRole("menuitem")
    .evaluateAll((items) =>
      items
        .map((item) => item.firstElementChild?.textContent)
        .filter((label) => label !== "Install the app"),
    );
// The role pill beside the account button: its text is the role.
const pill = (page: Page) =>
  page.getByRole("banner").getByText(/^(Reviewer|School admin|Platform admin)$/);
const mainNav = (page: Page) => page.getByRole("navigation", { name: "Main" });
/** The main links by accessible name (a phone tab shows a short label; its name is the full one). */
/** Waits for the nav first: it streams in after the first-load splash (Suspense), and evaluateAll doesn't wait. */
const navLinks = async (page: Page) => {
  await expect(mainNav(page).getByRole("link").first()).toBeVisible();
  return mainNav(page)
    .getByRole("link")
    .evaluateAll((links) => links.map((a) => a.getAttribute("aria-label") ?? a.textContent));
};
const isPhone = (page: Page) => (page.viewportSize()?.width ?? 1280) <= 720;

test.describe("phone tab bar (nav-bar.md §2a)", () => {
  test.beforeEach(({ page }) => {
    test.skip(!isPhone(page), "the floating tab bar is for phones");
  });
  const tabBar = (page: Page) => page.locator("[data-tab-bar]");

  test("an alumnus: a one-row top bar and the floating tabs, usable by keyboard and axe-clean", async ({
    page,
    context,
    baseURL,
  }) => {
    await signInAs(context, baseURL!, accounts.alumni);
    await page.goto("/directory");
    const header = page.getByRole("banner");
    // The top bar keeps the brand and the account button; its links moved to the tab bar.
    await expect(header.getByRole("link", { name: "Directory" })).toHaveCount(0);
    await expect(accountButton(page)).toBeVisible();
    const headerBox = (await header.boundingBox())!;
    expect(headerBox.height).toBeLessThanOrEqual(72);

    await expect(tabBar(page)).toBeVisible();
    await expect(tabBar(page)).toHaveAttribute("aria-label", "Main");
    const current = mainNav(page).getByRole("link", { name: "Directory" });
    await expect(current).toHaveAttribute("aria-current", "page");
    await expect(current).toContainText("Directory");
    // The News & events tab shows its short label once current; its name stays the full one.
    await expect(mainNav(page).getByRole("link", { name: "News & events" })).toBeVisible();

    // Every tab is a full touch target, and the pill keeps 16px from each edge of the screen.
    const width = page.viewportSize()!.width;
    for (const tab of await mainNav(page).getByRole("link").all()) {
      const box = (await tab.boundingBox())!;
      expect(box.height).toBeGreaterThanOrEqual(44);
      expect(box.width).toBeGreaterThanOrEqual(44);
    }
    const pill = (await tabBar(page).boundingBox())!;
    expect(pill.x).toBeGreaterThanOrEqual(16);
    expect(pill.x + pill.width).toBeLessThanOrEqual(width - 16);
    expect(pill.y + pill.height).toBeLessThanOrEqual(page.viewportSize()!.height - 10);
    expect(await blockingViolations(page)).toEqual([]);

    // Keyboard: Tab walks the tabs in order, Enter opens one, and it becomes the current tab.
    const tabs = mainNav(page).getByRole("link");
    const count = await tabs.count();
    await tabs.first().focus();
    for (let i = 1; i < count; i++) {
      await page.keyboard.press("Tab");
      await expect(tabs.nth(i)).toBeFocused();
    }
    const me = mainNav(page).getByRole("link", { name: "Me", exact: true });
    await expect(me).toBeFocused();
    await page.keyboard.press("Enter");
    await expect(page).toHaveURL(/\/me$/);
    await expect(me).toHaveAttribute("aria-current", "page");
    await expect(current).not.toHaveAttribute("aria-current");
  });

  test("it stays put on scroll, leaves room for the last content, and hides while typing", async ({
    page,
    context,
    baseURL,
  }) => {
    await signInAs(context, baseURL!, accounts.alumni);
    await page.goto("/directory");
    const padding = await page.evaluate(() =>
      parseFloat(getComputedStyle(document.body).paddingBottom),
    );
    expect(padding).toBeGreaterThanOrEqual(88);
    await page.evaluate(() =>
      window.scrollTo({ top: document.body.scrollHeight, behavior: "instant" }),
    );
    await expect(tabBar(page)).toBeInViewport({ ratio: 1 });

    const search = page.getByRole("searchbox", { name: "Search alumni" });
    await search.focus();
    await expect(tabBar(page)).toBeHidden();
    await search.blur();
    await expect(tabBar(page)).toBeVisible();
  });

  test("installed iPhone app: the bar sits from the screen's height, fully on screen, on short and long pages", async ({
    page,
    context,
    baseURL,
  }) => {
    await signInAs(context, baseURL!, accounts.alumni);
    for (const path of ["/notifications", "/directory"]) {
      await page.goto(path);
      // What AppViewport sets on an installed iPhone (the test browser isn't one): the screen's real height.
      await page.evaluate(() => {
        document.documentElement.setAttribute("data-ios-app", "");
        document.documentElement.style.setProperty("--app-screen-h", `${window.innerHeight}px`);
      });
      // Measure once the bar is there (it streams in after the splash) and has finished rising in.
      await expect(tabBar(page)).toBeVisible();
      await page.evaluate(() =>
        Promise.all(
          document
            .getAnimations()
            .filter((a) => a.effect?.getComputedTiming().iterations !== Infinity)
            .map((a) => a.finished.catch(() => undefined)),
        ),
      );
      await expect(tabBar(page)).toBeInViewport({ ratio: 1 });
      const box = (await tabBar(page).boundingBox())!;
      const height = page.viewportSize()!.height;
      // 10px from the bottom without a home indicator; never past it.
      expect(Math.round(height - (box.y + box.height))).toBe(10);
    }
  });

  test("installed iPhone app: placed from the screen before any app script runs", async ({
    page,
    context,
    baseURL,
  }, info) => {
    test.skip(info.project.name !== "mobile");
    await signInAs(context, baseURL!, accounts.alumni);
    // An installed iPhone app, as the head script sees it; the app's own scripts never load, so only the head
    // script can have placed the bar.
    await page.addInitScript(() => {
      Object.defineProperty(navigator, "userAgent", {
        get: () => "Mozilla/5.0 (iPhone; CPU iPhone OS 18_0)",
      });
      Object.defineProperty(navigator, "standalone", { get: () => true });
    });
    await page.route(/\/_next\/static\/chunks\/.*\.js/, (route) => route.abort());
    await page.goto("/notifications");
    const placed = await page.evaluate(() => ({
      marked: document.documentElement.hasAttribute("data-ios-app"),
      height: document.documentElement.style.getPropertyValue("--app-screen-h"),
      screen: Math.max(screen.width, screen.height),
    }));
    expect(placed.marked).toBe(true);
    expect(placed.height).toBe(`${placed.screen}px`);
  });

  test("staff without the directory: a one-row top bar, no tab bar, the role as a shield", async ({
    page,
    context,
    baseURL,
  }) => {
    await signInAs(context, baseURL!, accounts.admin);
    await page.goto("/admin");
    const header = page.getByRole("banner");
    expect((await header.boundingBox())!.height).toBeLessThanOrEqual(72);
    // A lone Admin tab isn't worth a bar: the logo leads to /admin and the admin sub-navigation shows the count.
    await expect(tabBar(page)).toHaveCount(0);
    await expect(header.getByRole("link", { name: /^Admin/ })).toHaveCount(0);
    await expect(header.getByText("School admin")).toHaveAttribute("class", /sr-only/);
    await expect(accountButton(page)).toBeVisible();
    expect(await blockingViolations(page)).toEqual([]);
  });

  test("an applicant gets no tab bar", async ({ page, context, baseURL }) => {
    await signInAs(context, baseURL!, accounts.pending);
    await page.goto("/account/pending");
    await expect(tabBar(page)).toHaveCount(0);
  });
});

test.describe("nav bar", () => {
  test("on a phone a multi-row bar tucks away on scroll down; an alumnus's one-row bar stays put", async ({
    page,
    context,
    baseURL,
  }) => {
    const phone = (page.viewportSize()?.width ?? 1280) <= 720;
    const header = page.getByRole("banner");
    const scrollTo = async (y: number) => {
      await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
      await page.waitForTimeout(350); // the slide takes 200ms
    };
    // Make sure there is room to scroll whatever the page holds.
    const roomToScroll = () =>
      page.evaluate(() => {
        const spacer = document.createElement("div");
        spacer.style.height = "3000px";
        document.body.append(spacer);
      });

    await signInAs(context, baseURL!, accounts.pending);
    await page.goto("/account/pending");
    await roomToScroll();
    await scrollTo(0);
    await expect(header).toBeInViewport({ ratio: 1 });
    await scrollTo(800);
    if (phone) await expect(header).not.toBeInViewport();
    else await expect(header).toBeInViewport({ ratio: 1 });
    await scrollTo(700);
    await expect(header).toBeInViewport({ ratio: 1 });

    await context.clearCookies();
    await signInAs(context, baseURL!, accounts.alumni);
    await page.goto("/directory");
    await roomToScroll();
    await scrollTo(800);
    await expect(header).toBeInViewport({ ratio: 1 });
  });

  test("a signed-out visitor sees the brand, the language switch and sign-in", async ({ page }) => {
    await page.goto("/");
    const header = page.getByRole("banner");
    await expect(header.getByRole("link", { name: /^Herzliah Alumni Network/ })).toBeVisible();
    await expect(header.getByRole("link", { name: "Sign in" })).toHaveAttribute("href", "/login");
    await expect(header.getByRole("link", { name: "Join now" })).toHaveAttribute("href", "/join");
    await expect(mainNav(page)).toHaveCount(0);
    await expect(accountButton(page)).toHaveCount(0);
    await expect(pill(page)).toHaveCount(0);
    expect(await blockingViolations(page)).toEqual([]);

    await header.getByRole("button", { name: "FR · Français" }).click();
    await expect(header.getByRole("link", { name: "Se connecter" })).toBeVisible();
    await expect(
      header.getByRole("link", { name: /^Réseau des anciens de Herzliah/ }),
    ).toBeVisible();
  });

  test("an alumnus: Home, Directory and News & events, no pill, and a keyboard menu", async ({
    page,
    context,
    baseURL,
  }) => {
    await signInAs(context, baseURL!, accounts.alumni);
    await page.goto("/directory");
    // Every active alumnus may plan a reunion there, so News & events is always linked (EVT-08).
    // On a phone they are the floating tab bar's tabs, with Me at the end (nav-bar.md §2a).
    expect(await navLinks(page)).toEqual(
      isPhone(page)
        ? ["Home", "Directory", "News & events", "Me"]
        : ["Home", "Directory", "News & events"],
    );
    await expect(mainNav(page).getByRole("link", { name: "Directory" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await expect(pill(page)).toHaveCount(0);

    const button = accountButton(page);
    await button.focus();
    await page.keyboard.press("Enter");
    await expect(button).toHaveAttribute("aria-expanded", "true");
    await expect(page.getByRole("menuitem", { name: "My profile" })).toBeFocused();
    expect(await menuItems(page)).toEqual([
      "My profile",
      "Edit profile",
      "Who can see me",
      "Email and sign-in",
      "Notifications",
      "Language",
      "Download my data",
      "Contact the alumni office",
      "Privacy policy and terms",
      "Sign out",
    ]);
    await expect(page.getByText(/^Class of \d{4} · Verified graduate$/)).toBeVisible();
    expect(await blockingViolations(page)).toEqual([]);

    await page.keyboard.press("ArrowDown");
    await expect(page.getByRole("menuitem", { name: "Edit profile" })).toBeFocused();
    await page.keyboard.press("End");
    await expect(page.getByRole("menuitem", { name: "Sign out" })).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(page.getByRole("menu")).toHaveCount(0);
    await expect(button).toBeFocused();

    await button.click();
    // A click in the page margin, below the open menu.
    await page.mouse.click(2, page.viewportSize()!.height - 2);
    await expect(page.getByRole("menu")).toHaveCount(0);

    await button.click();
    await page.getByRole("menuitem", { name: "My profile" }).click();
    await expect(page).toHaveURL(/\/me$/);
    await expect(page.getByRole("menu")).toHaveCount(0);
  });

  test("the menu stays inside the window", async ({ page, context, baseURL }) => {
    await signInAs(context, baseURL!, accounts.alumni);
    await page.goto("/directory");
    await accountButton(page).click();
    // The panel around the menu: the account summary and the menu itself.
    const box = await page.getByRole("menu").locator("..").boundingBox();
    const width = page.viewportSize()!.width;
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(width);
  });

  test("an applicant: their request, no links and no pill", async ({ page, context, baseURL }) => {
    await signInAs(context, baseURL!, accounts.pending);
    await page.goto("/account/pending");
    await expect(mainNav(page)).toHaveCount(0);
    await expect(pill(page)).toHaveCount(0);
    await accountButton(page).click();
    await expect(page.getByText("Request pending with Herzliah")).toBeVisible();
    expect(await menuItems(page)).toEqual([
      "My request",
      "Edit my request",
      "Language",
      "Withdraw my request",
      "Sign out",
    ]);
    await expect(page.getByRole("menuitem", { name: /^My request/ })).toContainText("Pending");
  });

  test("a reviewer: the Admin link with pending sign-ups, and a read-only roster", async ({
    page,
    context,
    baseURL,
  }) => {
    await signInAs(context, baseURL!, accounts.reviewer);
    await page.goto("/admin");
    await expect(pill(page)).toHaveText("Reviewer");
    // On a phone a lone Admin link isn't drawn (nav-bar.md §2a): the logo leads there.
    if (!isPhone(page))
      await expect(mainNav(page).getByRole("link", { name: /^Admin.*pending/ })).toHaveAttribute(
        "aria-current",
        "page",
      );
    await accountButton(page).click();
    await expect(page.getByRole("group", { name: "Admin" })).toBeVisible();
    expect(await menuItems(page)).toEqual([
      "Dashboard",
      "Approvals",
      "Alumni",
      "Audit log",
      "Two-factor and sign-in",
      "Notifications",
      "Language",
      "Sign out",
    ]);
    await expect(page.getByRole("menuitem", { name: /^Alumni/ })).toContainText("Read-only");
    expect(await blockingViolations(page)).toEqual([]);
  });

  test("a school admin: every admin page", async ({ page, context, baseURL }) => {
    await signInAs(context, baseURL!, accounts.admin);
    await page.goto("/admin");
    await expect(pill(page)).toHaveText("School admin");
    await accountButton(page).click();
    await expect(page.getByText("Herzliah High School", { exact: true })).toBeVisible();
    expect(await menuItems(page)).toEqual([
      "Dashboard",
      "Approvals",
      "Alumni",
      "School posts",
      "Staff",
      "School page",
      "School settings",
      "Audit log",
      "Two-factor and sign-in",
      "Notifications",
      "Language",
      "Sign out",
    ]);
  });

  test("a platform admin on the console: its links, and every school", async ({
    page,
    context,
    baseURL,
  }) => {
    await signInAs(context, admin(baseURL!), accounts.system);
    await page.goto(admin(baseURL!, "/"));
    await expect(pill(page)).toHaveText("Platform admin");
    const links = await navLinks(page);
    expect([links[0], links.at(-1)]).toEqual(["Schools", "Health"]);
    await expect(mainNav(page).getByRole("link", { name: "Schools" })).toHaveAttribute(
      "aria-current",
      "page",
    );
    await accountButton(page).click();
    await expect(page.getByText("All schools", { exact: true })).toBeVisible();
    const open = page.getByRole("group", { name: "Open a school" });
    await expect(open.getByRole("menuitem", { name: /^Herzliah High School/ })).toBeVisible();
    await expect(open.getByRole("menuitem", { name: /^Test School/ })).toBeVisible();
    expect(await blockingViolations(page)).toEqual([]);

    await page.getByRole("menuitem", { name: /^Support access/ }).click();
    await expect(page).toHaveURL(admin(baseURL!, "/support"));
    await expect(mainNav(page).getByRole("link", { name: /^Support/ })).toHaveAttribute(
      "aria-current",
      "page",
    );
  });

  test("a platform admin with a support grant sees the platform bar at that school", async ({
    page,
    context,
    baseURL,
  }) => {
    await signInAs(context, admin(baseURL!), accounts.system);
    await page.goto(admin(baseURL!, "/support?school=test-school"));
    const reason = `Nav bar check ${Date.now().toString(36)}`;
    await page.getByLabel("Reason (required; the school sees this)").fill(reason);
    await page.getByRole("button", { name: "Open grant" }).click();
    const grant = page.locator("[data-grant]", { hasText: reason });
    await expect(grant).toContainText("Active: Test School");
    try {
      const testSchool = addressOf(baseURL!, "test-school");
      await signInAs(context, testSchool, accounts.system);
      await page.goto(addressOf(baseURL!, "test-school", "/account/platform"));
      await expect(pill(page)).toHaveText("Platform admin");
      await expect(mainNav(page).getByRole("link", { name: "Schools" })).toHaveAttribute(
        "href",
        admin(baseURL!, "/"),
      );
    } finally {
      await page.goto(admin(baseURL!, "/support"));
      await grant.getByRole("button", { name: "End now" }).click();
      await expect(grant).toHaveCount(0);
    }
  });
});
