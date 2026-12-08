import { test as base, type BrowserContext } from "@playwright/test";

export * from "@playwright/test";

/** Marks the "Get the app" card as closed for the session in every page of this context. */
async function closeInstallCard(context: BrowserContext) {
  await context.addInitScript(() => {
    try {
      sessionStorage.setItem("alumni.install.dismissed", "1");
    } catch {
      // about:blank and opaque origins have no sessionStorage.
    }
  });
}

/**
 * Playwright's test, with the "Get the app" card already closed for the session: on phones it shows on every first
 * page (docs/design/install-app.md §3) and would cover what other tests tap. That holds for the test's own context
 * and for any it opens with browser.newContext() ("another device"). install.spec.ts tests the card itself and
 * imports Playwright directly.
 */
export const test = base.extend<object, object>({
  browser: [
    async ({ browser }, provide) => {
      const newContext = browser.newContext.bind(browser);
      browser.newContext = async (options) => {
        const context = await newContext(options);
        await closeInstallCard(context);
        return context;
      };
      await provide(browser);
    },
    { scope: "worker" },
  ],
  context: async ({ context }, provide) => {
    await closeInstallCard(context);
    await provide(context);
  },
});
