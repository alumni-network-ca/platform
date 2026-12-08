import { describe, expect, it } from "vitest";
import { settleProgress, trackProgress } from "@/components/useHideOnScroll";

// A two-row staff bar on a phone: 110px tall less a 47px status-bar strip.
const travel = 63;

describe("trackProgress", () => {
  it("follows the page pixel for pixel, not all at once", () => {
    expect(trackProgress(0, 400, 410, travel)).toBeCloseTo(10 / travel);
    expect(trackProgress(0.5, 400, 390, travel)).toBeCloseTo(0.5 - 10 / travel);
  });

  it("stops at fully tucked and fully shown", () => {
    expect(trackProgress(0.9, 400, 600, travel)).toBe(1);
    expect(trackProgress(0.1, 600, 400, travel)).toBe(0);
  });

  it("stays attached to the content near the top, as if it scrolled with the page", () => {
    expect(trackProgress(0, 0, 20, travel)).toBeCloseTo(20 / travel);
    expect(trackProgress(1, 31, 30, travel)).toBeCloseTo(30 / travel);
  });

  it("is fully shown at the top of the page, including overscroll", () => {
    expect(trackProgress(0.6, 50, 0, travel)).toBe(0);
    expect(trackProgress(0.6, 0, -30, travel)).toBe(0);
  });
});

describe("settleProgress", () => {
  it("finishes a downward scroll tucked, and an upward one shown", () => {
    expect(settleProgress(0.4, "down", 500, travel)).toBe(1);
    expect(settleProgress(0.6, "up", 500, travel)).toBe(0);
  });

  it("ignores a nudge: a little down stays shown, a little up stays tucked", () => {
    expect(settleProgress(0.1, "down", 500, travel)).toBe(0);
    expect(settleProgress(0.9, "up", 500, travel)).toBe(1);
  });

  it("leaves a bar that is already fully shown, fully tucked or attached near the top where it is", () => {
    expect(settleProgress(0, "down", 500, travel)).toBe(0);
    expect(settleProgress(1, "up", 500, travel)).toBe(1);
    expect(settleProgress(30 / travel, "down", 30, travel)).toBeCloseTo(30 / travel);
  });

  it("is shown at the top of the page", () => {
    expect(settleProgress(0.5, "down", 0, travel)).toBe(0);
  });
});
