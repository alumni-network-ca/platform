import { describe, expect, it } from "vitest";
import { translations } from "@/lib/i18n";
import {
  deviceLabel,
  emailNotificationType,
  isSitePath,
  NOTIFICATION_TYPES,
  typesFor,
  unblockWhere,
  unsubscribePaths,
  whenLabel,
} from "@/lib/notifications/types";
import { alertsDue } from "@/components/AlertsPrompt";

const NOW = new Date("2026-12-06T15:00:00Z");
const t = translations.en.notifications;

describe("typesFor", () => {
  it("alumni get events and posts, never staff types", () => {
    expect(typesFor({ alumnus: true, permissions: [] })).toEqual([
      "event_published",
      "event_changed",
      "event_cancelled",
      "event_reminder",
      "event_reviewed",
      "event_rsvp",
      "post_published",
    ]);
  });
  it("a reviewer gets sign-ups only; a school admin also events to review and answers", () => {
    expect(typesFor({ alumnus: false, permissions: ["requests.read", "requests.decide"] })).toEqual(
      ["access_received"],
    );
    expect(typesFor({ alumnus: false, permissions: ["events.manage", "requests.decide"] })).toEqual(
      ["event_rsvp", "event_pending", "access_received"],
    );
  });
  it("message types show only while the school has messages on (ADR 0026)", () => {
    const off = typesFor({ alumnus: true, permissions: [] });
    expect(off).not.toContain("message_received");
    const schoolOnly = typesFor({
      alumnus: true,
      permissions: [],
      messages: { enabled: true, alumni: false },
    });
    expect(schoolOnly).toContain("message_received");
    expect(schoolOnly).not.toContain("message_request");
    expect(
      typesFor({ alumnus: true, permissions: [], messages: { enabled: true, alumni: true } }),
    ).toContain("message_request");
    const moderator = typesFor({
      alumnus: false,
      permissions: ["messages.moderate"],
      messages: { enabled: true, alumni: true },
    });
    expect(moderator).toEqual(["message_received", "message_report"]);
  });
  it("every type has a label in both languages", () => {
    for (const type of NOTIFICATION_TYPES) {
      expect(translations.en.notifications.types[type]).toBeTruthy();
      expect(translations.fr.notifications.types[type]).toBeTruthy();
    }
  });
});

describe("whenLabel", () => {
  it.each([
    [NOW, "Just now"],
    [new Date("2026-12-06T14:55:00Z"), "5 min ago"],
    [new Date("2026-12-06T12:00:00Z"), "3 h ago"],
    [new Date("2026-12-05T12:00:00Z"), "Yesterday"],
  ])("%s reads %s", (at, label) => expect(whenLabel(at, NOW, "en", t)).toBe(label));
  it("then the date, with the year only when it isn't this one", () => {
    expect(whenLabel(new Date("2026-11-20T12:00:00Z"), NOW, "en", t)).toMatch(/November 20/);
    expect(
      whenLabel(new Date("2025-11-20T12:00:00Z"), NOW, "fr", translations.fr.notifications),
    ).toMatch(/20 novembre 2025/);
  });
});

describe("deviceLabel", () => {
  it.each([
    [
      "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1",
      0,
      "iPhone · Safari",
    ],
    [
      "Mozilla/5.0 (Linux; Android 14; Pixel 7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36",
      5,
      "Android · Chrome",
    ],
    [
      "Mozilla/5.0 (Linux; Android 14; SM-S911B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/26.0 Chrome/122.0.0.0 Mobile Safari/537.36",
      5,
      "Android · Samsung Internet",
    ],
    [
      "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15",
      5,
      "iPad · Safari",
    ],
    [
      "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36 Edg/131.0.0.0",
      0,
      "Windows · Edge",
    ],
    [
      "Mozilla/5.0 (X11; Linux x86_64; rv:133.0) Gecko/20100101 Firefox/133.0",
      0,
      "Linux · Firefox",
    ],
  ])("%s", (ua, touch, label) => expect(deviceLabel(ua, touch)).toBe(label));
});

describe("alertsDue", () => {
  const day = 24 * 60 * 60 * 1000;
  it("until two dismissals, 30 days apart", () => {
    expect(alertsDue({ dismissedAt: null, dismissals: 0 }, NOW.getTime())).toBe(true);
    expect(alertsDue({ dismissedAt: NOW.getTime() - 10 * day, dismissals: 1 }, NOW.getTime())).toBe(
      false,
    );
    expect(alertsDue({ dismissedAt: NOW.getTime() - 31 * day, dismissals: 1 }, NOW.getTime())).toBe(
      true,
    );
    expect(alertsDue({ dismissedAt: NOW.getTime() - 99 * day, dismissals: 2 }, NOW.getTime())).toBe(
      false,
    );
  });
});

describe("isSitePath", () => {
  it("follows paths on this site only", () => {
    expect(isSitePath("/events/1")).toBe(true);
    expect(isSitePath("/")).toBe(true);
    for (const away of [
      "//evil.test",
      "/\\evil.test",
      "https://evil.test",
      "javascript:alert(1)",
      "events",
    ])
      expect(isSitePath(away)).toBe(false);
  });
});

describe("emailNotificationType", () => {
  it("maps notification emails to their type, and leaves account emails alone (they always go out)", () => {
    expect(emailNotificationType("event_reminder")).toBe("event_reminder");
    expect(emailNotificationType("post_published")).toBe("post_published");
    expect(emailNotificationType("event_approved")).toBe("event_reviewed");
    expect(emailNotificationType("event_rejected")).toBe("event_reviewed");
    for (const key of ["access_approved", "welcome", "staff_invitation", "annual_confirmation"])
      expect(emailNotificationType(key)).toBeNull();
  });

  it("links the page and the one-click endpoint", () => {
    expect(unsubscribePaths("tok", "event_published")).toEqual({
      page: "/email/unsubscribe/tok/event_published",
      action: "/api/email/unsubscribe/tok/event_published",
    });
  });
});

describe("unblockWhere", () => {
  const iphone =
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_1 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Mobile/15E148 Safari/604.1";
  const ipadAsMac =
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.1 Safari/605.1.15";
  const android =
    "Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36";
  it("the installed app on an iPhone or iPad is unblocked in the system's Settings", () => {
    expect(unblockWhere(iphone, 5, true)).toBe("ios-app");
    expect(unblockWhere(ipadAsMac, 5, true)).toBe("ios-app");
  });
  it("the installed app on Android is unblocked from the app's info", () => {
    expect(unblockWhere(android, 5, true)).toBe("android-app");
  });
  it("a browser tab, or an installed app on a computer, uses the site settings", () => {
    expect(unblockWhere(android, 5, false)).toBe("browser");
    expect(unblockWhere(ipadAsMac, 0, true)).toBe("browser");
  });
});
