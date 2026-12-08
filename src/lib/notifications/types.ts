// Which notification types a person can receive here, for the settings page (docs/design/notifications.md §3), and
// how a notification's time reads. Pure, so they are unit-tested.
import type { Enums } from "@/lib/database";
import { format, type translations } from "@/lib/i18n";

export type NotificationType = Enums<"notification_type">;

/** In the order the settings page lists them. */
export const NOTIFICATION_TYPES: readonly NotificationType[] = [
  "event_published",
  "event_changed",
  "event_cancelled",
  "event_reminder",
  "event_reviewed",
  "event_rsvp",
  "post_published",
  "event_pending",
  "access_received",
  "message_received",
  "message_request",
  "message_report",
];

/**
 * The types this person can get: alumni get events and posts; school admins also get events to review and answers
 * to their own events; whoever decides sign-ups gets those. Mirrors who the database notifies (ADR 0025).
 */
export function typesFor(who: {
  alumnus: boolean;
  permissions: readonly string[];
  /** The school's message switches (ADR 0026); message types only show while messages are on. */
  messages?: { enabled: boolean; alumni: boolean };
}): NotificationType[] {
  const manages = who.permissions.includes("events.manage");
  return NOTIFICATION_TYPES.filter((type) => {
    switch (type) {
      case "message_received":
        return !!who.messages?.enabled;
      case "message_request":
        return !!who.messages?.alumni && who.alumnus;
      case "message_report":
        return !!who.messages?.enabled && who.permissions.includes("messages.moderate");
      case "event_pending":
        return manages;
      case "access_received":
        return who.permissions.includes("requests.decide");
      case "event_rsvp":
        return who.alumnus || manages;
      default:
        return who.alumnus;
    }
  });
}

type Strings = (typeof translations)[keyof typeof translations]["notifications"];

/** "Just now", "5 min ago", "3 h ago", "Yesterday", then the date in the reader's language. */
export function whenLabel(at: Date, now: Date, locale: "en" | "fr", t: Strings): string {
  const minutes = Math.floor((now.getTime() - at.getTime()) / 60_000);
  if (minutes < 1) return t.justNow;
  if (minutes < 60) return format(t.minutesAgo, { count: minutes });
  if (minutes < 24 * 60) return format(t.hoursAgo, { count: Math.floor(minutes / 60) });
  if (minutes < 48 * 60) return t.yesterday;
  return at.toLocaleDateString(locale === "fr" ? "fr-CA" : "en-CA", {
    day: "numeric",
    month: "long",
    ...(at.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  });
}

/** "iPhone · Safari": how a device is listed in the settings, from its user agent. No other detail is kept. */
export function deviceLabel(userAgent: string, maxTouchPoints = 0): string {
  const ua = userAgent;
  const system = /iPhone|iPod/.test(ua)
    ? "iPhone"
    : /iPad/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1)
      ? "iPad"
      : /Android/.test(ua)
        ? "Android"
        : /Macintosh|Mac OS X/.test(ua)
          ? "Mac"
          : /Windows/.test(ua)
            ? "Windows"
            : /CrOS/.test(ua)
              ? "ChromeOS"
              : /Linux/.test(ua)
                ? "Linux"
                : null;
  const browser = /EdgA?\/|EdgiOS/.test(ua)
    ? "Edge"
    : /SamsungBrowser/.test(ua)
      ? "Samsung Internet"
      : /Firefox|FxiOS/.test(ua)
        ? "Firefox"
        : /OPR\//.test(ua)
          ? "Opera"
          : /Chrome|CriOS/.test(ua)
            ? "Chrome"
            : /Safari/.test(ua)
              ? "Safari"
              : null;
  return [system, browser].filter(Boolean).join(" · ");
}

/**
 * Where to unblock notifications once someone said no (docs/design/notifications.md §3): the installed app on an
 * iPhone or iPad is in the system's Settings, on Android in the app's info; a browser tab in the site's settings.
 */
export function unblockWhere(
  userAgent: string,
  maxTouchPoints: number,
  standalone: boolean,
): "ios-app" | "android-app" | "browser" {
  if (!standalone) return "browser";
  if (/iPhone|iPad|iPod/.test(userAgent) || (/Macintosh/.test(userAgent) && maxTouchPoints > 1))
    return "ios-app";
  return /Android/.test(userAgent) ? "android-app" : "browser";
}

/** A path on this site, the only kind of link a notification may follow; `//host` and `/\host` would leave it. */
export function isSitePath(link: string) {
  return /^\/(?![/\\])/.test(link);
}

/**
 * The notification type an email belongs to, so it can carry "Stop emails like this"; null for account and access
 * emails, which always go out. Mirrors public.notification_type_of_email (ADR 0025 amendment).
 */
export function emailNotificationType(templateKey: string): NotificationType | null {
  switch (templateKey) {
    case "event_published":
    case "event_changed":
    case "event_cancelled":
    case "event_reminder":
    case "post_published":
      return templateKey;
    case "event_approved":
    case "event_rejected":
      return "event_reviewed";
    default:
      return null;
  }
}

/** The page an email's "Stop emails like this" opens, and where it (and one-click mail apps) post. */
export function unsubscribePaths(token: string, type: NotificationType) {
  return {
    page: `/email/unsubscribe/${token}/${type}`,
    action: `/api/email/unsubscribe/${token}/${type}`,
  };
}
