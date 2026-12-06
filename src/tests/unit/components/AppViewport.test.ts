import { describe, expect, it } from "vitest";
import { iosGap, viewportContent } from "@/components/AppViewport";

// An iPhone 15: 393 × 852 points, status bar ≈ 59.
const iphone = { width: 393, height: 852 };
const base = { ios: true, standalone: true, portrait: true, screen: iphone, innerHeight: 852 };

describe("iosGap", () => {
  it("is the missing status-bar height in an installed iPhone app", () => {
    expect(iosGap({ ...base, innerHeight: 793 })).toBe(59);
  });

  it("is 0 when the window fills the screen", () => {
    expect(iosGap(base)).toBe(0);
  });

  it("is 0 in Safari and on other systems", () => {
    expect(iosGap({ ...base, standalone: false, innerHeight: 700 })).toBe(0);
    expect(iosGap({ ...base, ios: false, innerHeight: 793 })).toBe(0);
  });

  it("measures against the screen's height for the orientation", () => {
    expect(iosGap({ ...base, portrait: false, innerHeight: 373 })).toBe(20);
  });

  it("ignores gaps far bigger than a status bar (a keyboard, a split view)", () => {
    expect(iosGap({ ...base, innerHeight: 500 })).toBe(0);
  });
});

describe("viewportContent", () => {
  const server = "width=device-width, initial-scale=1, viewport-fit=cover";

  it("keeps zoom in a browser tab (WCAG 1.4.4)", () => {
    expect(viewportContent(server, false)).toBe(server);
  });

  it("turns zoom off in the installed app", () => {
    expect(viewportContent(server, true)).toBe(`${server}, maximum-scale=1, user-scalable=no`);
  });

  it("never stacks the zoom settings, and gives zoom back on leaving the app", () => {
    const app = viewportContent(server, true);
    expect(viewportContent(app, true)).toBe(app);
    expect(viewportContent(app, false)).toBe(server);
  });
});
