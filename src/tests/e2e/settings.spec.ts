import { expect, test } from "./fixtures/test";
import { blockingViolations } from "./fixtures/a11y";
import { accounts } from "./fixtures/accounts";
import { signInAs } from "./fixtures/session";

// The settings page (docs/design/settings.md): reached from the account menu, its rows open the settings screens
// and those screens lead back to it.

const main = (page: import("@playwright/test").Page) => page.getByRole("main");
const accountButton = (page: import("@playwright/test").Page) =>
  page.getByRole("banner").getByRole("button", { name: /^Account menu for/ });

test("an alumnus opens Settings from the menu, and each screen leads back", async ({
  page,
  context,
  baseURL,
}) => {
  await signInAs(context, baseURL!, accounts.alumni);
  await page.goto("/directory");
  await accountButton(page).click();
  await page.getByRole("menuitem", { name: "Settings" }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(main(page).getByRole("heading", { level: 1, name: "Settings" })).toBeVisible();
  for (const name of ["Alerts and messages", "Sign-in", "Privacy and data"]) {
    await expect(main(page).getByRole("heading", { level: 2, name })).toBeVisible();
  }
  expect(await blockingViolations(page)).toEqual([]);

  await main(page)
    .getByRole("link", { name: /^Notifications/ })
    .click();
  await expect(page).toHaveURL(/\/notifications\/settings$/);
  await main(page).getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page).toHaveURL(/\/settings$/);

  await main(page)
    .getByRole("link", { name: /^Password/ })
    .click();
  await expect(page).toHaveURL(/\/account\/password$/);
  await main(page).getByRole("link", { name: "Settings", exact: true }).click();
  await expect(page).toHaveURL(/\/settings$/);
  await expect(main(page).getByRole("link", { name: /^Delete my profile/ })).toHaveAttribute(
    "href",
    "/me/delete",
  );
});

test("staff see notifications and sign-in only", async ({ page, context, baseURL }) => {
  await signInAs(context, baseURL!, accounts.admin);
  await page.goto("/settings");
  await expect(main(page).getByRole("link", { name: /^Notifications/ })).toBeVisible();
  await expect(main(page).getByRole("link", { name: /^Messages/ })).toHaveCount(0);
  await expect(main(page).getByRole("heading", { level: 2, name: "Privacy and data" })).toHaveCount(
    0,
  );
  expect(await blockingViolations(page)).toEqual([]);
});
