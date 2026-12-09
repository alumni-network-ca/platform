import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { SPLASH_DONE_MS, SPLASH_HEAD_START_MAX_MS, SPLASH_SCRIPT } from "@/lib/pwa/splash-script";

const run = () => new Function(SPLASH_SCRIPT)();
const fill = () => document.querySelector<HTMLElement>("[data-app-splash-fill]")!;
const booted = () => document.documentElement.hasAttribute("data-booted");
const readyMarker = () => {
  const span = document.createElement("span");
  span.setAttribute("data-app-ready", "");
  return span;
};

describe("the splash script", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    document.documentElement.removeAttribute("data-booted");
    document.body.innerHTML =
      '<div data-app-splash><span class="app-splash-bar"><span data-app-splash-fill></span></span></div>';
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("starts the bar where the time already waited puts it, up to a limit", () => {
    vi.spyOn(performance, "now").mockReturnValue(1234.4);
    run();
    expect(fill().style.animationDelay).toBe("-1234ms");

    vi.spyOn(performance, "now").mockReturnValue(60_000);
    run();
    expect(fill().style.animationDelay).toBe(`-${SPLASH_HEAD_START_MAX_MS}ms`);
  });

  it("waits while the bar is still in React's hidden holding area", async () => {
    run();
    const held = document.createElement("div");
    held.hidden = true;
    const ready = readyMarker();
    held.append(ready);
    document.body.append(held);
    await Promise.resolve(); // the MutationObserver's turn
    vi.advanceTimersByTime(SPLASH_DONE_MS);
    expect(booted()).toBe(false);
    expect(fill().style.width).toBe("");
  });

  it("fills the bar and puts the splash away for good once the bar is on the page", async () => {
    run();
    const ready = readyMarker();
    document.body.append(ready);
    await Promise.resolve();
    expect(fill().style.width).toBe("100%");
    expect(fill().style.animation).toContain("none");
    expect(booted()).toBe(false);
    vi.advanceTimersByTime(SPLASH_DONE_MS);
    expect(booted()).toBe(true);
  });

  it("does nothing once the app has started", () => {
    document.documentElement.setAttribute("data-booted", "");
    run();
    expect(fill().style.animationDelay).toBe("");
  });
});
