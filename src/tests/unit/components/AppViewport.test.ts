import { describe, expect, it } from "vitest";
import { appScreenHeight, overscrollColour, viewportContent } from "@/components/AppViewport";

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

describe("overscrollColour", () => {
  const blue = "rgb(11, 33, 89)";
  const app = { iosApp: true, barColour: blue, scrollY: 0, scrollRoom: 2000 };

  it("is the top bar's colour near the top of the page, so pulling down stretches the bar", () => {
    expect(overscrollColour(app)).toBe(blue);
    expect(overscrollColour({ ...app, scrollY: -60 })).toBe(blue);
    expect(overscrollColour({ ...app, scrollY: 1000 })).toBe(blue);
  });

  it("leaves the page's colour near the bottom, where the page bounces past its end", () => {
    expect(overscrollColour({ ...app, scrollY: 1001 })).toBeNull();
    expect(overscrollColour({ ...app, scrollY: 2040 })).toBeNull();
  });

  it("is the bar's colour on a page too short to scroll", () => {
    expect(overscrollColour({ ...app, scrollRoom: -20 })).toBe(blue);
  });

  it("is left alone in Safari, with no bar yet, or a see-through bar", () => {
    expect(overscrollColour({ ...app, iosApp: false })).toBeNull();
    expect(overscrollColour({ ...app, barColour: null })).toBeNull();
    expect(overscrollColour({ ...app, barColour: "rgba(0, 0, 0, 0)" })).toBeNull();
  });
});
