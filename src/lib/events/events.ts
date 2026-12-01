// Events and reunions (EPIC-EVT; ADR 0023, docs/design/reunions.md): the rules the pages share. Pure, so they are
// unit-tested; the database enforces the same rules (the events table's checks and its functions).
import type { Enums, Tables } from "@/lib/database";
import { SCHOOL_TIME_ZONE, isHttpsUrl } from "@/lib/posts/posts";

export type EventRow = Tables<"events">;
export type EventKind = Enums<"event_kind">;
export type EventStatus = Enums<"event_status">;
export type EventAudience = Enums<"event_audience">;
export type RsvpAnswer = Enums<"rsvp_answer">;

export const EVENT_LIMITS = {
  title: 160,
  description: 2000,
  placeName: 120,
  placeAddress: 240,
  url: 2000,
  capacity: 10000,
  guests: 5,
  note: 280,
  reason: 1000,
  years: 20,
} as const;

export const EVENT_COLUMNS =
  "id, institution_id, kind, title, description, starts_at, ends_at, place_name, place_address, online_url, ticket_url, capacity, audience, audience_years, status, review_reason, reviewed_at, submitted_at, published_at, edited_after_review, cancelled_at, cancel_message, notified_at, created_by, created_at, updated_at";

/** Links on an event (online meeting, tickets): the fundraising rule, https and a host name (POST-01). */
export const isEventUrl = (value: string) => value === "" || isHttpsUrl(value);

/** Where an event stands for the people who see it. "Past" is a published event that has ended. */
export type EventState = EventStatus | "past";

export function eventState(event: Pick<EventRow, "status" | "ends_at">, now: Date): EventState {
  if (event.status === "published" && new Date(event.ends_at) <= now) return "past";
  return event.status;
}

/** Answers are open on a published event until it starts (rsvp_event). */
export const answersOpen = (event: Pick<EventRow, "status" | "starts_at">, now: Date) =>
  event.status === "published" && new Date(event.starts_at) > now;

/** Places left: capacity less the people going and their guests; null when there is no limit. */
export function placesLeft(
  capacity: number | null,
  counts: { going: number; guests: number } | undefined,
): number | null {
  if (capacity === null) return null;
  return Math.max(0, capacity - (counts ? counts.going + counts.guests : 0));
}

/** Graduation years typed as "2014, 2015-2017": distinct, sorted, 1900–2100; null when the text is not that. */
export function parseYears(text: string): number[] | null {
  const years = new Set<number>();
  for (const part of text.split(/[,\s]+/).filter(Boolean)) {
    const range = /^(\d{4})(?:-(\d{4}))?$/.exec(part);
    if (!range) return null;
    const from = Number(range[1]);
    const to = Number(range[2] ?? range[1]);
    if (from < 1900 || to > 2100 || to < from || to - from > EVENT_LIMITS.years) return null;
    for (let y = from; y <= to; y++) years.add(y);
  }
  const list = [...years].sort((a, b) => a - b);
  return list.length && list.length <= EVENT_LIMITS.years ? list : null;
}

/** "2014", "2014, 2016", "2014–2016": the class years an event is for, as people read them. */
export function yearsLabel(years: number[]): string {
  const sorted = [...years].sort((a, b) => a - b);
  const runs: string[] = [];
  for (let i = 0; i < sorted.length;) {
    let j = i;
    while (j + 1 < sorted.length && sorted[j + 1] === sorted[j]! + 1) j++;
    runs.push(j - i >= 2 ? `${sorted[i]}–${sorted[j]}` : sorted.slice(i, j + 1).join(", "));
    i = j + 1;
  }
  return runs.join(", ");
}

/** "Sat, Jun 12, 2027 · 7:00 – 11:00 p.m.", in the school's zone; a second date when it ends on another day. */
export function whenLabel(startsAt: string, endsAt: string, lang: string): string {
  const start = new Date(startsAt);
  const end = new Date(endsAt);
  const day = new Intl.DateTimeFormat(lang, {
    weekday: "short",
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: SCHOOL_TIME_ZONE,
  });
  const time = new Intl.DateTimeFormat(lang, { timeStyle: "short", timeZone: SCHOOL_TIME_ZONE });
  const sameDay = day.format(start) === day.format(end);
  return sameDay
    ? `${day.format(start)} · ${time.format(start)} – ${time.format(end)}`
    : `${day.format(start)} ${time.format(start)} – ${day.format(end)} ${time.format(end)}`;
}

/** The date block on cards: "JUN" and "12", in the school's zone. */
export function dateBlock(startsAt: string, lang: string): { month: string; day: string } {
  const date = new Date(startsAt);
  return {
    month: new Intl.DateTimeFormat(lang, { month: "short", timeZone: SCHOOL_TIME_ZONE })
      .format(date)
      .replace(".", "")
      .toLocaleUpperCase(lang),
    day: new Intl.DateTimeFormat(lang, { day: "numeric", timeZone: SCHOOL_TIME_ZONE }).format(date),
  };
}

/** The place line: "Le Windsor · 1170 Peel St", or null for an online-only event. */
export function placeLabel(event: Pick<EventRow, "place_name" | "place_address">): string | null {
  const parts = [event.place_name, event.place_address].filter((p): p is string => !!p?.trim());
  return parts.length ? parts.join(" · ") : null;
}

// ---- Calendar file (.ics, RFC 5545)

const icsDate = (iso: string) =>
  new Date(iso)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");

/** Escapes text for an .ics property value. */
const icsText = (text: string) =>
  text.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Folds a content line at 75 octets, as the format asks. */
function fold(line: string): string {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const out: string[] = [];
  let current = "";
  let size = 0;
  for (const char of line) {
    const width = new TextEncoder().encode(char).length;
    if (size + width > (out.length ? 74 : 75)) {
      out.push(current);
      current = "";
      size = 0;
    }
    current += char;
    size += width;
  }
  out.push(current);
  return out.join("\r\n ");
}

/**
 * One event as an .ics file. Times are written in UTC (the …Z form), which every calendar shows in the reader's own
 * zone, so the school's zone needs no VTIMEZONE block. The link goes back to the event page.
 */
export function eventIcs(
  event: Pick<
    EventRow,
    | "id"
    | "title"
    | "description"
    | "starts_at"
    | "ends_at"
    | "place_name"
    | "place_address"
    | "online_url"
    | "status"
    | "updated_at"
  >,
  link: string,
  host: string,
): string {
  const location = placeLabel(event) ?? event.online_url ?? "";
  const description = [event.description.trim(), link].filter(Boolean).join("\n\n");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Alumni Network//Events//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "BEGIN:VEVENT",
    `UID:${event.id}@${host}`,
    `DTSTAMP:${icsDate(event.updated_at)}`,
    `DTSTART:${icsDate(event.starts_at)}`,
    `DTEND:${icsDate(event.ends_at)}`,
    `SUMMARY:${icsText(event.title)}`,
    `DESCRIPTION:${icsText(description)}`,
    ...(location ? [`LOCATION:${icsText(location)}`] : []),
    `URL:${link}`,
    `STATUS:${event.status === "cancelled" ? "CANCELLED" : "CONFIRMED"}`,
    "END:VEVENT",
    "END:VCALENDAR",
  ];
  return lines.map(fold).join("\r\n") + "\r\n";
}
