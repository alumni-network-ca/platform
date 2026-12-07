import { describe, expect, it } from "vitest";
import { translations } from "@/lib/i18n";
import {
  dayLabel,
  errorKey,
  inboxWhen,
  initials,
  mergeMessages,
  previewText,
  systemLine,
  thread,
  type MessageRow,
} from "@/lib/messages/format";

const t = translations.en.messages;
const NOW = new Date("2026-12-07T17:00:00Z"); // 12:00 in Montreal

function row(id: string, at: string, over: Partial<MessageRow> = {}): MessageRow {
  return {
    id,
    created_at: at,
    body: `message ${id}`,
    deleted: false,
    edited_at: null as unknown as string,
    mine: false,
    sender_id: "a",
    sender_name: "Dana",
    sent_as_school: false,
    system_event: null as unknown as string,
    system_user_name: null as unknown as string,
    ...over,
  };
}

describe("messages format", () => {
  it("labels days in the school's time zone", () => {
    expect(dayLabel(new Date("2026-12-07T05:30:00Z"), NOW, "en", t)).toBe("Today");
    // 03:00 UTC on the 7th is still the 6th in Montreal.
    expect(dayLabel(new Date("2026-12-07T03:00:00Z"), NOW, "en", t)).toBe("Yesterday");
    expect(dayLabel(new Date("2026-12-01T15:00:00Z"), NOW, "en", t)).toMatch(/Dec/);
    expect(dayLabel(new Date("2025-12-01T15:00:00Z"), NOW, "en", t)).toMatch(/2025/);
  });

  it("shows the time today and the day before that in the inbox", () => {
    expect(inboxWhen(new Date("2026-12-07T14:02:00Z"), NOW, "en", t)).toMatch(/9:02/);
    expect(inboxWhen(new Date("2026-12-06T14:02:00Z"), NOW, "en", t)).toBe("Yesterday");
  });

  it("writes system lines, with a former member when the name is gone", () => {
    expect(systemLine("created", "Dana", t)).toBe("Dana created the group");
    expect(systemLine("left", null, t)).toBe("Former member left");
    expect(systemLine("unknown", "Dana", t)).toBe("");
  });

  it("previews the first line, mine with You:, deleted and system rows", () => {
    expect(
      previewText({ last_body: "Hi\nthere", last_mine: false, last_system: null as never }, t),
    ).toBe("Hi");
    expect(previewText({ last_body: "Hi", last_mine: true, last_system: null as never }, t)).toBe(
      "You: Hi",
    );
    expect(
      previewText({ last_body: null as never, last_mine: false, last_system: null as never }, t),
    ).toBe(t.deleted);
    expect(
      previewText({ last_body: null as never, last_mine: false, last_system: "joined" }, t),
    ).toBe("Someone joined");
  });

  it("makes initials", () => {
    expect(initials("Dana Levy")).toBe("DL");
    expect(initials("Class of 1988 reunion")).toBe("CR");
    expect(initials("  ")).toBe("?");
  });

  it("maps database errors to messages", () => {
    expect(errorKey("54000", "too many messages")).toBe("rate");
    expect(errorKey("22023", "a message is at most 4000 characters")).toBe("tooLong");
    expect(errorKey("42501")).toBe("forbidden");
    expect(errorKey(undefined)).toBe("failed");
  });

  it("orders the thread, with day and time headings and runs per sender", () => {
    const rows = [
      row("3", "2026-12-07T15:01:00Z", { sender_id: "b", sender_name: "Avi" }),
      row("1", "2026-12-06T15:00:00Z"),
      row("2", "2026-12-07T15:00:00Z"),
      row("4", "2026-12-07T15:02:00Z", { sender_id: "b", sender_name: "Avi" }),
      row("5", "2026-12-07T15:20:00Z", { sender_id: "b", sender_name: "Avi" }),
    ];
    expect(
      thread(rows).map((r) => [r.message.id, r.newDay, r.timeBreak, r.startsRun, r.endsRun]),
    ).toEqual([
      ["1", true, true, true, true],
      ["2", true, true, true, true],
      ["3", false, false, true, false],
      ["4", false, false, false, true],
      // 18 minutes later: a time heading, so a new run although the sender is the same.
      ["5", false, true, true, true],
    ]);
  });

  it("merges a fresh page over what is on screen", () => {
    const merged = mergeMessages(
      [row("1", "2026-12-07T15:00:00Z"), row("2", "2026-12-07T15:01:00Z")],
      [row("2", "2026-12-07T15:01:00Z", { body: "edited" }), row("3", "2026-12-07T15:02:00Z")],
    );
    expect(merged.map((m) => m.id)).toEqual(["1", "2", "3"]);
    expect(merged[1]!.body).toBe("edited");
  });
});
