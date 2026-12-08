import { describe, expect, it } from "vitest";
import {
  appScreenHeight,
  barOverscrollColour,
  overscrollEdge,
  viewportContent,
} from "@/components/AppViewport";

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

describe("overscrollEdge", () => {
  const page = { scrollY: 0, scrollRoom: 2000 };

  it("is the top near the top of the page, so pulling down stretches the bar", () => {
    expect(overscrollEdge(page)).toBe("top");
    expect(overscrollEdge({ ...page, scrollY: -60 })).toBe("top");
    expect(overscrollEdge({ ...page, scrollY: 1000 })).toBe("top");
  });

  it("is the bottom near the end, where the page bounces past its end in its own colour", () => {
    expect(overscrollEdge({ ...page, scrollY: 1001 })).toBe("bottom");
    expect(overscrollEdge({ ...page, scrollY: 2040 })).toBe("bottom");
  });

  it("is the top on a page too short to scroll", () => {
    expect(overscrollEdge({ ...page, scrollRoom: -20 })).toBe("top");
    expect(overscrollEdge({ scrollY: 0, scrollRoom: 0 })).toBe("top");
  });
});

describe("barOverscrollColour", () => {
  it("is the bar's painted colour", () => {
    expect(barOverscrollColour("rgb(11, 33, 89)")).toBe("rgb(11, 33, 89)");
  });

  it("is null with no bar yet or a see-through bar, leaving globals.css's brand colour", () => {
    expect(barOverscrollColour(null)).toBeNull();
    expect(barOverscrollColour("transparent")).toBeNull();
    expect(barOverscrollColour("rgba(0, 0, 0, 0)")).toBeNull();
  });
});
