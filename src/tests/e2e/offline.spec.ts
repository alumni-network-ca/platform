import { expect, test } from "@playwright/test";
import { accounts } from "./fixtures/accounts";
import { signInAs } from "./fixtures/session";

// The service worker (ADR 0024) runs on production builds only, which is what CI tests; `npm run dev` skips it.
// With no connection, a page opens the school's offline page, never a stored copy of the page.

test.skip(!process.env.CI, "the service worker runs on production builds (CI) only");

test("with no connection the app opens its offline page, reloads when back, and stores nothing private", async ({
  page,
  context,
  baseURL,
}) => {
  await signInAs(context, baseURL!, accounts.alumni);
  await page.goto("/directory");
  await page.evaluate(() => navigator.serviceWorker.ready);
  // The first load happened before the worker took over: load once more under its control.
  await page.reload();
  await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

  const stored = await page.evaluate(async () => {
    const urls: string[] = [];
    for (const name of await caches.keys())
      for (const request of await (await caches.open(name)).keys()) urls.push(request.url);
    return urls.map((url) => new URL(url).pathname);
  });
  expect(stored).toContain("/api/app/offline");
  for (const pathname of stored)
    expect(pathname).toMatch(/^\/(api\/app\/(offline|icon\/192)|_next\/static\/)/);

  await context.setOffline(true);
  await page.goto("/me");
  await expect(page.getByRole("heading", { name: "You’re offline" })).toBeVisible();
  await expect(page).toHaveTitle("Herzliah Alumni");
  await expect(page.getByText(/Alumni Network|Welcome back/)).toHaveCount(0);

  await expect(page.getByRole("button", { name: "Try again" })).toBeVisible();

  // Back online, the page reloads by itself.
  await context.setOffline(false);
  await expect(page.getByRole("heading", { name: "You’re offline" })).toHaveCount(0);
  await expect(page).toHaveURL(/\/me$/);
});
