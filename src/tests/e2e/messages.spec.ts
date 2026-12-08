import { expect, test, type Page } from "@playwright/test";
import { adminClient } from "@scripts/lib/supabase-admin";
import { accounts } from "./fixtures/accounts";
import { blockingViolations } from "./fixtures/a11y";
import { addressOf, signInAs, stack } from "./fixtures/session";

// Messages (ADR 0026, docs/design/messages.md): the school turns them on, an alumnus writes to the school and a
// school admin answers from the school inbox. Runs at the second school, so Herzliah's tests are not affected. Who
// may read and send what is tested in the database (21_messages.test.sql, 22_message_reach.test.sql).
const school = "aaaaaaaa-0000-4000-8000-000000000002";
const alumnus = "11111111-1111-4111-8111-000000000005";

async function cleanup() {
  const admin = adminClient(stack);
  for (const { error } of [
    await admin.from("conversations").delete().eq("institution_id", school),
    await admin.from("message_settings").delete().eq("institution_id", school),
    await admin
      .from("notifications")
      .delete()
      .eq("institution_id", school)
      .in("type", ["message_received", "message_request", "message_report"]),
  ])
    if (error) throw new Error(`Could not clean up messages: ${error.message}`);
}

/** Types into the composer once the page is hydrated (text typed before that is reset), so Send is enabled. */
async function compose(page: Page, text: string) {
  const field = page.getByRole("textbox", { name: "Message" });
  await expect(async () => {
    await field.fill(text);
    await expect(page.getByRole("button", { name: "Send" })).toBeEnabled({ timeout: 1000 });
  }).toPass({ timeout: 20_000 });
}

/** Sets the school's Messages switch from School settings (which also refreshes the cached config). */
async function setMessages(page: Page, site: (path: string) => string, on: boolean) {
  await page.goto(site("/admin/settings"));
  const toggle = page.getByRole("switch", { name: "Messages", exact: true });
  await expect(toggle).toBeVisible();
  if ((await toggle.isChecked()) === on) return;
  await toggle.click();
  if (!on) await page.getByRole("button", { name: "Turn off" }).click();
  await expect(page.getByText("Saved.")).toBeVisible();
}

test("an alumnus messages the school and a school admin replies", async ({
  page,
  context,
  baseURL,
}, testInfo) => {
  // One school-wide switch and inbox: run once, not in the desktop and phone projects at the same time.
  test.skip(testInfo.project.name !== "desktop", "shares the second school's messages switch");
  test.setTimeout(150_000);
  const site = (path: string) => addressOf(baseURL!, "test-school", path);
  const hello = `Hello from the class of 2015 ${crypto.randomUUID().slice(0, 6)}`;
  const reply = `Thanks for writing! ${crypto.randomUUID().slice(0, 6)}`;
  await cleanup();
  try {
    await signInAs(context, site("/"), accounts.testSchoolAdmin);
    await setMessages(page, site, true);

    // The alumnus sees Messages, chooses who can reach them, and writes to the school.
    await context.clearCookies();
    await signInAs(context, site("/"), accounts.testSchoolAlumni);
    await page.goto(site("/home"));
    await page.getByRole("link", { name: "Messages", exact: true }).click();
    await expect(page.getByRole("heading", { level: 1, name: "Messages" })).toBeVisible();
    await expect(page.getByRole("radio", { name: /Nobody/ })).toBeChecked();
    await page.getByRole("radio", { name: /Only the school/ }).check();
    expect(await blockingViolations(page)).toEqual([]);
    await page.getByRole("button", { name: "Save" }).click();
    // The first-visit card goes once a choice is saved (spec §6a).
    await expect(page.getByRole("heading", { name: "Can people message you?" })).toHaveCount(0);

    // "Message the school" is in the inbox's "New" menu (spec §2).
    await page.getByRole("button", { name: "New", exact: true }).click();
    await page.getByRole("menuitem", { name: "Message the school" }).click();
    await expect(page).toHaveURL(/\/messages\/[0-9a-f-]{36}$/);
    await compose(page, hello);
    await page.getByRole("button", { name: "Send" }).click();
    const log = page.getByRole("log", { name: "Conversation" });
    await expect(log.getByText(hello)).toBeVisible();
    await expect(page.getByText("Sending…")).toHaveCount(0);
    expect(await blockingViolations(page)).toEqual([]);

    // The school admin finds it in the school inbox and answers.
    await context.clearCookies();
    await signInAs(context, site("/"), accounts.testSchoolAdmin);
    await page.goto(site("/messages?box=school"));
    await page
      .getByRole("main")
      .getByRole("link", { name: /Other School/ })
      .click();
    await expect(page.getByRole("log", { name: "Conversation" }).getByText(hello)).toBeVisible();
    await compose(page, reply);
    await page.getByRole("textbox", { name: "Message" }).press("Enter");
    await expect(page.getByRole("log", { name: "Conversation" }).getByText(reply)).toBeVisible();
    await expect(page.getByText("Sending…")).toHaveCount(0);

    // The alumnus sees one unread conversation, and the reply signed by the school.
    await context.clearCookies();
    await signInAs(context, site("/"), accounts.testSchoolAlumni);
    await page.goto(site("/home"));
    await page.getByRole("link", { name: "Messages, 1 unread conversations" }).click();
    await expect(page).toHaveURL(/\/messages$/);
    await page
      .getByRole("main")
      .getByRole("link", { name: /Test School/ })
      .click();
    await expect(page.getByRole("log", { name: "Conversation" }).getByText(reply)).toBeVisible();
    const { count } = await adminClient(stack)
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("user_id", alumnus)
      .eq("type", "message_received");
    expect(count).toBe(1);
  } finally {
    await context.clearCookies();
    await signInAs(context, site("/"), accounts.testSchoolAdmin);
    await setMessages(page, site, false).catch(() => undefined);
    await cleanup();
  }
});
