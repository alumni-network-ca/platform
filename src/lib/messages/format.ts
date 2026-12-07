// Messages (ADR 0026, docs/design/messages.md): how rows read on screen. Pure, so they are unit-tested.
import type { Database } from "@/lib/database.types";
import { SCHOOL_TIME_ZONE as timeZone } from "@/lib/posts/posts";
import { format, type Locale, type translations } from "@/lib/i18n";

type Fns = Database["public"]["Functions"];
export type ConversationRow = Fns["list_conversations"]["Returns"][number];
export type ConversationHeader = Fns["get_conversation"]["Returns"][number];
export type MessageRow = Fns["get_messages"]["Returns"][number];
export type MessageContact = Database["public"]["Enums"]["message_contact"];
export type MessagesStrings = (typeof translations)[Locale]["messages"];

export const MAX_MESSAGE = 4000;
/** The counter shows from this many characters (spec §3). */
export const COUNTER_FROM = 3800;
/** Pages refetch this often when no live update arrives (ADR 0026: Realtime off, or a blocked socket). */
export const REFRESH_MS = 15_000;
export const CONTACT_CHOICES: readonly MessageContact[] = ["nobody", "school", "alumni"];

/** Local calendar day, as YYYY-MM-DD, in the school's time zone. */
export function dayKey(at: Date): string {
  return at.toLocaleDateString("en-CA", { timeZone });
}

/** "Today", "Yesterday", then "Mon 2 Dec" (with the year when it isn't this year). */
export function dayLabel(at: Date, now: Date, locale: Locale, t: MessagesStrings): string {
  const day = dayKey(at);
  if (day === dayKey(now)) return t.today;
  if (day === dayKey(new Date(now.getTime() - 86_400_000))) return t.yesterday;
  return at.toLocaleDateString(locale === "fr" ? "fr-CA" : "en-CA", {
    timeZone,
    weekday: "short",
    day: "numeric",
    month: "short",
    ...(at.getFullYear() === now.getFullYear() ? {} : { year: "numeric" }),
  });
}

export function timeLabel(at: Date, locale: Locale): string {
  return at.toLocaleTimeString(locale === "fr" ? "fr-CA" : "en-CA", {
    timeZone,
    hour: "numeric",
    minute: "2-digit",
  });
}

/** The inbox's "when": the time today, "Yesterday", then the date. */
export function inboxWhen(at: Date, now: Date, locale: Locale, t: MessagesStrings): string {
  const day = dayKey(at);
  if (day === dayKey(now)) return timeLabel(at, locale);
  return dayLabel(at, now, locale, t);
}

/** A line the app wrote in a group ("Dana created the group"). */
export function systemLine(event: string, name: string | null, t: MessagesStrings): string {
  const who = name || t.formerMember;
  const key = event as keyof MessagesStrings["system"];
  return key in t.system ? format(t.system[key], { name: who }) : "";
}

/** The inbox row's second line: the last message, "You: …", or a group's last system line. */
export function previewText(
  row: Pick<ConversationRow, "last_body" | "last_mine" | "last_system">,
  t: MessagesStrings,
): string {
  if (row.last_system)
    return systemLine(row.last_system, null, t).replace(t.formerMember, t.someone);
  if (row.last_body == null) return t.deleted;
  const firstLine = row.last_body.split("\n")[0]!.slice(0, 140);
  return row.last_mine ? format(t.you, { text: firstLine }) : firstLine;
}

/** Initials for an avatar, from a name ("Dana Levy" → "DL"). */
export function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  return ((parts[0]![0] ?? "") + (parts.length > 1 ? (parts.at(-1)![0] ?? "") : "")).toUpperCase();
}

/** Which error to show for a failed call (the database's error codes, ADR 0026). */
export function errorKey(code: string | undefined, message = ""): keyof MessagesStrings["errors"] {
  if (code === "54000" && /too many/.test(message)) return "rate";
  if (code === "22023" && /4000/.test(message)) return "tooLong";
  if (code === "42501") return "forbidden";
  return "failed";
}

/** A pause this long starts a new time heading on a laptop (spec §3), like Messages on a Mac. */
export const TIME_BREAK_MS = 15 * 60_000;

/**
 * The thread, oldest first, with what to draw around each message (spec §3):
 * - `newDay`: a day heading ("Today", "Mon 2 Dec");
 * - `timeBreak`: a time heading on a laptop: a new day, or 15 minutes since the message before;
 * - `startsRun` / `endsRun`: messages from one sender with no heading between them sit close together; the first
 *   carries the sender's name in groups, the last the bubble's tail.
 */
export function thread(messages: readonly MessageRow[]) {
  const sorted = [...messages].sort(
    (a, b) => a.created_at.localeCompare(b.created_at) || a.id.localeCompare(b.id),
  );
  const rows = sorted.map((message, index) => {
    const before = sorted[index - 1];
    const at = new Date(message.created_at);
    const newDay = !before || dayKey(new Date(before.created_at)) !== dayKey(at);
    const timeBreak =
      newDay || at.getTime() - new Date(before!.created_at).getTime() >= TIME_BREAK_MS;
    const sameSender =
      !!before &&
      !timeBreak &&
      !before.system_event &&
      !message.system_event &&
      before.sender_id === message.sender_id &&
      before.sent_as_school === message.sent_as_school;
    return { message, newDay, timeBreak, startsRun: !sameSender, endsRun: true };
  });
  rows.forEach((row, index) => {
    const next = rows[index + 1];
    row.endsRun = !next || next.startsRun;
  });
  return rows;
}

/** Merges a fresh page into what is on screen: newer rows replace older copies of the same message. */
export function mergeMessages(current: readonly MessageRow[], incoming: readonly MessageRow[]) {
  const byId = new Map(current.map((m) => [m.id, m]));
  for (const m of incoming) byId.set(m.id, m);
  return [...byId.values()];
}
