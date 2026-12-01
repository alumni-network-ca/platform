import { describe, expect, it } from "vitest";
import {
  answersOpen,
  dateBlock,
  eventIcs,
  eventState,
  isEventUrl,
  parseYears,
  placeLabel,
  placesLeft,
  whenLabel,
  yearsLabel,
} from "@/lib/events/events";

const now = new Date("2026-11-30T15:00:00Z");

describe("parseYears (the audience of a class reunion)", () => {
  it("reads single years, lists and ranges, sorted and without repeats", () => {
    expect(parseYears("2014")).toEqual([2014]);
    expect(parseYears("2016, 2014 2015")).toEqual([2014, 2015, 2016]);
    expect(parseYears("2013-2015, 2014")).toEqual([2013, 2014, 2015]);
  });
  it("refuses anything else", () => {
    expect(parseYears("")).toBeNull();
    expect(parseYears("14")).toBeNull();
    expect(parseYears("2015-2013")).toBeNull();
    expect(parseYears("1800")).toBeNull();
    expect(parseYears("1990-2030")).toBeNull();
    expect(parseYears("class of 2014")).toBeNull();
  });
});

describe("yearsLabel", () => {
  it("joins runs of three or more years with a dash", () => {
    expect(yearsLabel([2014])).toBe("2014");
    expect(yearsLabel([2014, 2016])).toBe("2014, 2016");
    expect(yearsLabel([2015, 2013, 2014])).toBe("2013–2015");
    expect(yearsLabel([2010, 2011, 2014])).toBe("2010, 2011, 2014");
  });
});

describe("event state and answers", () => {
  const future = { starts_at: "2026-12-17T00:00:00Z", ends_at: "2026-12-17T03:00:00Z" };
  it("calls a published event that has ended past", () => {
    expect(eventState({ status: "published", ends_at: "2026-11-01T00:00:00Z" }, now)).toBe("past");
    expect(eventState({ status: "published", ends_at: future.ends_at }, now)).toBe("published");
    expect(eventState({ status: "pending", ends_at: "2026-11-01T00:00:00Z" }, now)).toBe("pending");
  });
  it("takes answers on a published event until it starts", () => {
    expect(answersOpen({ status: "published", starts_at: future.starts_at }, now)).toBe(true);
    expect(answersOpen({ status: "published", starts_at: "2026-11-30T14:00:00Z" }, now)).toBe(
      false,
    );
    expect(answersOpen({ status: "cancelled", starts_at: future.starts_at }, now)).toBe(false);
  });
  it("counts places left from people going and their guests", () => {
    expect(placesLeft(null, { going: 3, guests: 2 })).toBeNull();
    expect(placesLeft(10, { going: 3, guests: 2 })).toBe(5);
    expect(placesLeft(4, { going: 3, guests: 2 })).toBe(0);
    expect(placesLeft(4, undefined)).toBe(4);
  });
});

describe("links", () => {
  it("allow https only, or nothing", () => {
    expect(isEventUrl("")).toBe(true);
    expect(isEventUrl("https://zoom.us/j/123")).toBe(true);
    expect(isEventUrl("http://zoom.us/j/123")).toBe(false);
    expect(isEventUrl("javascript:alert(1)")).toBe(false);
  });
});

describe("labels in the school's time zone", () => {
  it("writes one day with a time range", () => {
    // 7 p.m. to 11 p.m. in Montreal on June 12, 2027 (EDT, UTC-4).
    expect(whenLabel("2027-06-12T23:00:00Z", "2027-06-13T03:00:00Z", "en-CA")).toMatch(
      /^Sat\.?, Jun\.? 12, 2027 · 7:00 p\.m\. – 11:00 p\.m\.$/,
    );
  });
  it("names both days when the event runs overnight past one", () => {
    expect(whenLabel("2027-06-12T23:00:00Z", "2027-06-13T06:00:00Z", "en-CA")).toContain(
      "Jun 13, 2027 2:00 a.m.",
    );
  });
  it("gives the calendar leaf", () => {
    expect(dateBlock("2026-12-17T23:00:00Z", "en-CA")).toEqual({ month: "DEC", day: "17" });
  });
  it("joins the place and its address", () => {
    expect(placeLabel({ place_name: "Gym", place_address: "5555 Westbury" })).toBe(
      "Gym · 5555 Westbury",
    );
    expect(placeLabel({ place_name: null, place_address: null })).toBeNull();
  });
});

describe("eventIcs", () => {
  const event = {
    id: "0f1e2d3c-0000-4000-8000-000000000001",
    title: "Class of 2014, 12-year reunion; bring photos",
    description: "Drinks\nand stories",
    starts_at: "2027-06-12T23:00:00Z",
    ends_at: "2027-06-13T03:00:00Z",
    place_name: "Le Windsor",
    place_address: "1170 Peel St",
    online_url: null,
    status: "published" as const,
    updated_at: "2026-11-30T15:00:00Z",
  };
  const ics = eventIcs(
    event,
    "https://herzliah.alumninetwork.ca/posts/events/x",
    "herzliah.alumninetwork.ca",
  );
  it("writes UTC times and the page link", () => {
    expect(ics).toContain("DTSTART:20270612T230000Z\r\n");
    expect(ics).toContain("DTEND:20270613T030000Z\r\n");
    expect(ics).toContain("URL:https://herzliah.alumninetwork.ca/posts/events/x\r\n");
    expect(ics).toContain("UID:0f1e2d3c-0000-4000-8000-000000000001@herzliah.alumninetwork.ca");
  });
  it("escapes commas, semicolons and line breaks", () => {
    expect(ics).toContain("SUMMARY:Class of 2014\\, 12-year reunion\\; bring photos");
    expect(ics).toContain("Drinks\\nand stories");
  });
  it("uses CRLF and folds long lines at 75 octets", () => {
    for (const line of ics.split("\r\n"))
      expect(new TextEncoder().encode(line).length).toBeLessThanOrEqual(75);
    expect(ics.endsWith("END:VCALENDAR\r\n")).toBe(true);
  });
  it("marks a cancelled event", () => {
    expect(eventIcs({ ...event, status: "cancelled" }, "https://x.test/e", "x.test")).toContain(
      "STATUS:CANCELLED",
    );
  });
});
