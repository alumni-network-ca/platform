import { expect, test } from "@playwright/test";
import { adminClient } from "@scripts/lib/supabase-admin";
import { accounts } from "./fixtures/accounts";
import { blockingViolations } from "./fixtures/a11y";
import { addressOf, signInAs, stack } from "./fixtures/session";

// Events and reunions (EVT-09; docs/design/reunions.md): an alumnus plans a class reunion, a school admin reviews it,
// and an admin's event takes answers, a calendar file, the organizer's list and a cancellation. Runs at the second
// school, so Herzliah's tests are not affected; isolation between schools and audiences is in 18_events.test.sql.
const school = "aaaaaaaa-0000-4000-8000-000000000002";

async function cleanup(titles: string[]) {
  await adminClient(stack).from("events").delete().eq("institution_id", school).in("title", titles);
}

test("an alumnus plans a class reunion and a school admin approves it", async ({
  page,
  context,
  baseURL,
}) => {
  test.setTimeout(120_000);
  const title = `E2E reunion ${crypto.randomUUID().slice(0, 8)}`;
  const site = (path: string) => addressOf(baseURL!, "test-school", path);
  try {
    await signInAs(context, site("/"), accounts.testSchoolAlumni);
    await page.goto(site("/posts"));
    await expect(page.getByRole("link", { name: "News & events", exact: true })).toBeVisible();
    await page.getByRole("link", { name: "Plan a reunion" }).click();
    await expect(page.getByRole("heading", { name: "Plan a class reunion" })).toBeVisible();
    // The audience is preset to the alumnus's own class.
    await expect(page.getByRole("textbox", { name: /^Years/ })).toHaveValue("2015");
    await page.getByLabel("Title").fill(title);
    await page.getByLabel("Place").fill("Le Windsor");
    await page.getByLabel("Description").fill("Drinks and stories.");
    expect(await blockingViolations(page)).toEqual([]);
    await page.getByRole("button", { name: "Send for review" }).click();
    await expect(page.getByText("Sent for review.")).toBeVisible();
    await expect(page.getByText(/Waiting for .* to review/)).toBeVisible();

    // The school admin finds it waiting and approves it.
    await context.clearCookies();
    await signInAs(context, site("/"), accounts.testSchoolAdmin);
    await page.goto(site("/admin/posts?kind=review"));
    await page.getByRole("link", { name: title }).click();
    await expect(page.getByRole("heading", { name: "Decision" })).toBeVisible();
    await page.getByLabel("Email the audience when it goes live").uncheck();
    await page.getByRole("button", { name: "Approve and publish" }).click();
    await expect(page.getByText("Approved and published.")).toBeVisible();

    // The organizer sees it live, with the organizer card.
    await context.clearCookies();
    await signInAs(context, site("/"), accounts.testSchoolAlumni);
    await page.goto(site("/posts?kind=event"));
    await page.getByRole("link", { name: title }).first().click();
    await expect(page.getByText("You're organizing this")).toBeVisible();
    await expect(page.getByRole("link", { name: "Manage event" })).toBeVisible();
  } finally {
    await cleanup([title]);
  }
});

test("an alumnus answers a school event; the admin sees the answer and cancels", async ({
  page,
  context,
  baseURL,
}) => {
  test.setTimeout(120_000);
  const title = `E2E party ${crypto.randomUUID().slice(0, 8)}`;
  const site = (path: string) => addressOf(baseURL!, "test-school", path);
  try {
    await signInAs(context, site("/"), accounts.testSchoolAdmin);
    await page.goto(site("/admin/posts/events/new"));
    await page.getByLabel("Title").fill(title);
    await page.getByLabel("Place").fill("School gym");
    await page.getByText("More options").click();
    await page.getByLabel(/^Capacity/).fill("50");
    await page.getByRole("button", { name: "Publish", exact: true }).click();
    await expect(page.getByText("Published. Alumni in the audience can see it now.")).toBeVisible();

    await context.clearCookies();
    await signInAs(context, site("/"), accounts.testSchoolAlumni);
    await page.goto(site("/posts"));
    await expect(page.getByRole("heading", { name: "Coming up" })).toBeVisible();
    await page
      .getByRole("link", { name: new RegExp(title) })
      .first()
      .click();
    await page.getByText("Going", { exact: true }).click();
    await page.getByLabel("Guests you're bringing").selectOption("2");
    await page.getByRole("button", { name: "Save my answer" }).click();
    await expect(page.getByText("Answer saved.")).toBeVisible();
    await expect(page.getByRole("heading", { name: "You're going" })).toBeVisible();
    expect(await blockingViolations(page)).toEqual([]);

    const calendar = await page.request.get(
      await page
        .getByRole("link", { name: "Add to calendar" })
        .getAttribute("href")
        .then((h) => site(h!)),
    );
    expect(calendar.headers()["content-type"]).toContain("text/calendar");
    expect(await calendar.text()).toContain(`SUMMARY:${title}`);

    // The admin sees the answer (the alumnus's profile is visible, so their name shows) and cancels the event.
    await context.clearCookies();
    await signInAs(context, site("/"), accounts.testSchoolAdmin);
    const { data: event } = await adminClient(stack)
      .from("events")
      .select("id")
      .eq("institution_id", school)
      .eq("title", title)
      .single();
    await page.goto(site(`/posts/events/${event!.id}/manage`));
    await expect(page.getByRole("cell", { name: "Other School" })).toBeVisible();
    await page.getByRole("button", { name: "Cancel event" }).click();
    await page.getByRole("alertdialog").getByRole("button", { name: "Cancel event" }).click();
    await expect(
      page.getByText("Cancelled. Everyone who answered going or maybe was emailed."),
    ).toBeVisible();
    const { count } = await adminClient(stack)
      .from("email_outbox")
      .select("id", { count: "exact", head: true })
      .eq("subject_id", event!.id)
      .eq("template_key", "event_cancelled");
    expect(count).toBe(1);
  } finally {
    await cleanup([title]);
  }
});
