import { describe, expect, it } from "vitest";
import { appScreenHeight, viewportContent } from "@/components/AppViewport";

// An iPhone 15: 393 × 852 points.
const iphone = { width: 393, height: 852 };
const base = { ios: true, standalone: true, portrait: true, screen: iphone };

describe("appScreenHeight", () => {
  it("is the real screen height in an installed iPhone app, whatever the window reports", () => {
    expect(appScreenHeight(base)).toBe(852);
  });

  it("follows the orientation, even when the screen size doesn't turn with it", () => {
    expect(appScreenHeight({ ...base, portrait: false })).toBe(393);
    expect(appScreenHeight({ ...base, screen: { width: 852, height: 393 } })).toBe(852);
  });

  it("is null in Safari and on other systems, which keep bottom-pinned bars", () => {
    expect(appScreenHeight({ ...base, standalone: false })).toBeNull();
    expect(appScreenHeight({ ...base, ios: false })).toBeNull();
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
