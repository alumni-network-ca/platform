import { expect, test } from "@playwright/test";
import { adminClient } from "@scripts/lib/supabase-admin.ts";
import { blockingViolations } from "./fixtures/a11y";
import { accounts } from "./fixtures/accounts";
import { HERZLIAH, onboardedAlumnus } from "./fixtures/alumni";
import { signInAs, stack } from "./fixtures/session";

// Notifications (docs/design/notifications.md, ADR 0025): the bell, the list and the settings. Who gets which
// notification is tested in the database (19_notifications.test.sql); here, what a person sees and does.

/** A fresh onboarded alumnus with two notifications, as the database would have written them. */
async function alumnusWithNews() {
  const { email, client } = await onboardedAlumnus("Nora", "Belle");
  const {
    data: { user },
  } = await client.auth.getUser();
  const admin = adminClient(stack);
  const { error } = await admin.from("notifications").insert([
    {
      institution_id: HERZLIAH,
      user_id: user!.id,
      type: "post_published",
      title: "Spring gala tickets",
      body: "New post from the school.",
      link: "/posts",
      visible_at: new Date(Date.now() - 3 * 60 * 60 * 1000).toISOString(),
    },
    {
      institution_id: HERZLIAH,
      user_id: user!.id,
      type: "event_published",
      title: "New event: Class of 2014 reunion",
      body: "Open it to see the details and answer.",
      link: "/home",
      visible_at: new Date().toISOString(),
    },
  ]);
  if (error) throw new Error(`Could not write notifications: ${error.message}`);
  return email;
}

test("an alumnus sees the bell, opens a notification and marks the rest read", async ({
  page,
  context,
  baseURL,
}) => {
  const email = await alumnusWithNews();
  await signInAs(context, baseURL!, email);
  await page.goto("/home");

  const bell = page.getByRole("link", { name: "Notifications, 2 unread" });
  await expect(bell).toBeVisible();
  await bell.click();
  await expect(page).toHaveURL(/\/notifications$/);
  await expect(page.getByRole("heading", { level: 1, name: "Notifications" })).toBeVisible();
  const rows = page.locator("[data-notifications] a");
  await expect(rows).toHaveCount(2);
  await expect(rows.first()).toContainText("New event: Class of 2014 reunion");
  await expect(rows.nth(1)).toContainText("3 h ago");
  expect(await blockingViolations(page)).toEqual([]);

  // Opening one marks it read and goes to its page.
  await rows.first().click();
  await expect(page).toHaveURL(/\/home$/);
  await expect(page.getByRole("link", { name: "Notifications, 1 unread" })).toBeVisible();

  await page.goto("/notifications");
  await page.getByRole("button", { name: "Mark all as read" }).click();
  await expect(page.getByRole("button", { name: "Mark all as read" })).toHaveCount(0);
  await expect(page.getByRole("link", { name: "Notifications", exact: true })).toBeVisible();
});

test("settings: an alumnus's switches stick, and a device can be removed", async ({
  page,
  context,
  baseURL,
}) => {
  const email = await alumnusWithNews();
  await signInAs(context, baseURL!, email);
  const admin = adminClient(stack);
  const { data: users } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const userId = users.users.find((u) => u.email === email)!.id;
  await admin.from("push_subscriptions").insert({
    institution_id: HERZLIAH,
    user_id: userId,
    endpoint: `https://push.test/${userId}`,
    p256dh: "B".repeat(87),
    auth: "a".repeat(22),
    label: "Android · Chrome",
  });

  await page.goto("/notifications/settings");
  await expect(
    page.getByRole("heading", { level: 1, name: "Notification settings" }),
  ).toBeVisible();
  const toggle = (name: string) => page.getByRole("switch", { name, exact: true });
  const pref = (column: "push" | "email") =>
    expect.poll(async () => {
      const { data } = await admin
        .from("notification_preferences")
        .select(column)
        .eq("user_id", userId)
        .eq("type", "post_published")
        .maybeSingle();
      return (data as Record<string, boolean | null> | null)?.[column];
    });
  // Defaults (ADR 0025): school news by email but not push; events both; staff types not shown, and an alumnus's
  // types all have an email.
  await expect(toggle("School news and fundraisers: Push")).toHaveAttribute(
    "aria-checked",
    "false",
  );
  await expect(toggle("School news and fundraisers: Email")).toHaveAttribute(
    "aria-checked",
    "true",
  );
  await expect(toggle("New events for you: Push")).toHaveAttribute("aria-checked", "true");
  await expect(toggle("New events for you: Email")).toHaveAttribute("aria-checked", "true");
  await expect(page.getByRole("switch", { name: /^Sign-ups waiting for review/ })).toHaveCount(0);
  expect(await blockingViolations(page)).toEqual([]);

  await toggle("School news and fundraisers: Push").click();
  await toggle("School news and fundraisers: Email").click();
  await pref("push").toBe(true);
  await pref("email").toBe(false);
  await page.reload();
  await expect(toggle("School news and fundraisers: Push")).toHaveAttribute("aria-checked", "true");
  await expect(toggle("School news and fundraisers: Email")).toHaveAttribute(
    "aria-checked",
    "false",
  );

  await page.getByRole("button", { name: "Remove Android · Chrome" }).click();
  await expect(page.getByText("No device gets notifications yet.")).toBeVisible();
});

test("staff get the bell and their own types; applicants get neither", async ({
  page,
  context,
  baseURL,
}) => {
  await signInAs(context, baseURL!, accounts.admin);
  await page.goto("/notifications/settings");
  await expect(
    page.getByRole("switch", { name: "Events waiting for your review: Push" }),
  ).toBeVisible();
  await expect(
    page.getByRole("switch", { name: "Sign-ups waiting for review: Push" }),
  ).toBeVisible();
  // Staff types have no email: a dash instead of a switch.
  await expect(
    page.getByRole("switch", { name: "Sign-ups waiting for review: Email" }),
  ).toHaveCount(0);
  await expect(
    page
      .locator('[data-type="access_received"]')
      .getByRole("img", { name: "No email for this one" }),
  ).toBeVisible();
  await expect(page.getByRole("switch", { name: /^New events for you/ })).toHaveCount(0);
  await expect(page.locator("[data-bell]")).toBeVisible();

  await context.clearCookies();
  await signInAs(context, baseURL!, accounts.pending);
  await page.goto("/notifications");
  await expect(page).not.toHaveURL(/\/notifications/);
  await expect(page.locator("[data-bell]")).toHaveCount(0);
});

test("'Stop emails like this' from an email: opening changes nothing, one tap stops that type", async ({
  page,
  request,
  baseURL,
}) => {
  const email = await alumnusWithNews();
  const admin = adminClient(stack);
  const { data: users } = await admin.auth.admin.listUsers({ perPage: 1000 });
  const userId = users.users.find((u) => u.email === email)!.id;
  const { data: token } = await admin.rpc("notification_email_token", {
    p_inst: HERZLIAH,
    p_user: userId,
  });
  const choice = async (type: "post_published" | "event_reminder") => {
    const { data } = await admin.rpc("notification_email_link", { p_token: token!, p_type: type });
    return data?.[0]?.email;
  };

  // Signed out, as from a mail app.
  await page.goto(`/email/unsubscribe/${token}/post_published`);
  await expect(page.getByRole("heading", { name: "Stop these emails?" })).toBeVisible();
  await expect(page.getByText("“School news and fundraisers”")).toBeVisible();
  expect(await blockingViolations(page)).toEqual([]);
  expect(await choice("post_published")).toBe(true);

  await page.getByRole("button", { name: "Stop these emails" }).click();
  await expect(
    page.getByRole("heading", { name: /won’t get these emails any more/ }),
  ).toBeVisible();
  expect(await choice("post_published")).toBe(false);
  await expect(page.getByRole("link", { name: "All notification settings" })).toBeVisible();

  // A mail app's one-click unsubscribe (RFC 8058) for another type.
  const oneClick = await request.post(`${baseURL}/api/email/unsubscribe/${token}/event_reminder`, {
    headers: { "content-type": "application/x-www-form-urlencoded" },
    data: "List-Unsubscribe=One-Click",
  });
  expect(oneClick.status()).toBe(200);
  expect(await choice("event_reminder")).toBe(false);

  // A broken link says so, and changes nothing.
  await page.goto(`/email/unsubscribe/00000000-0000-4000-8000-000000000000/post_published`);
  await expect(
    page.getByRole("heading", { name: "This link doesn’t work any more" }),
  ).toBeVisible();
});
