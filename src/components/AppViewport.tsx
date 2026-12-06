"use client";

import { useEffect, useState } from "react";

/** The largest gap we trust: about a status bar. Anything bigger is another cause (a keyboard, a split view). */
const MAX_GAP = 80;

/**
 * How much shorter than the screen an installed iPhone app reports its window: with a see-through status bar, iOS
 * often reports the viewport short by about the status bar, so anything pinned to the bottom sits too high. Only
 * for iOS running from the Home Screen; 0 everywhere else.
 */
export function iosGap(input: {
  ios: boolean;
  standalone: boolean;
  portrait: boolean;
  screen: { width: number; height: number };
  innerHeight: number;
}): number {
  if (!input.ios || !input.standalone) return 0;
  const { width, height } = input.screen;
  const screenHeight = input.portrait ? Math.max(width, height) : Math.min(width, height);
  const gap = screenHeight - input.innerHeight;
  return gap > 0 && gap <= MAX_GAP ? gap : 0;
}

/** Added to the viewport tag in the installed app only: an app's screens don't pinch or double-tap zoom. */
const NO_ZOOM = ["maximum-scale=1", "user-scalable=no"];

/**
 * The viewport tag's content for this display: the server's tag as is in a browser tab, where zoom stays allowed
 * (WCAG 1.4.4); without zoom in the installed app (docs/design/nav-bar.md §2a).
 */
export function viewportContent(base: string, installed: boolean): string {
  const kept = base
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part && !/^(maximum-scale|minimum-scale|user-scalable)=/.test(part));
  return (installed ? [...kept, ...NO_ZOOM] : kept).join(", ");
}

const isIos = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (navigator.platform === "MacIntel" && navigator.maxTouchPoints > 1);
const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

/**
 * Fits the installed app to the real screen (docs/design/nav-bar.md §2a): sets --ios-gap on <html>, which the tab
 * bar subtracts from its offset. `?viewport` on any address shows what the phone reports, to check the fit on a
 * real device; it shows sizes only, never anything about the person.
 */
export function AppViewport() {
  const [readout, setReadout] = useState<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    const debug = new URLSearchParams(window.location.search).has("viewport");
    const probe = document.createElement("div");
    if (debug) {
      probe.style.cssText =
        "position:fixed;visibility:hidden;padding:env(safe-area-inset-top) env(safe-area-inset-right) env(safe-area-inset-bottom) env(safe-area-inset-left)";
      document.body.append(probe);
    }
    let timer = 0;
    const meta = document.querySelector<HTMLMetaElement>('meta[name="viewport"]');
    const base = meta?.content ?? "";
    // iOS ignores user-scalable=no for pinching; cancelling its gesture events is what stops it.
    const noPinch = (event: Event) => event.preventDefault();
    const fit = () => {
      const installed = isStandalone();
      if (meta) meta.content = viewportContent(base, installed);
      root.classList.toggle("installed-app", installed);
      if (installed && isIos()) document.addEventListener("gesturestart", noPinch);
      else document.removeEventListener("gesturestart", noPinch);
      const gap = iosGap({
        ios: isIos(),
        standalone: isStandalone(),
        portrait: window.matchMedia("(orientation: portrait)").matches,
        screen: window.screen,
        innerHeight: window.innerHeight,
      });
      // Only an installed iPhone needs it: everywhere else <html> keeps just the school's theme (ADR 0019).
      if (gap) root.style.setProperty("--ios-gap", `${gap}px`);
      else root.style.removeProperty("--ios-gap");
      root.classList.toggle("ios-app", isIos() && isStandalone());
      if (debug) {
        const inset = getComputedStyle(probe);
        const mode = ["fullscreen", "standalone", "minimal-ui", "browser"].find(
          (m) => window.matchMedia(`(display-mode: ${m})`).matches,
        );
        setReadout(
          [
            `mode ${mode}${isIos() ? " (iOS)" : ""}`,
            `screen ${screen.width}x${screen.height}`,
            `window ${window.innerWidth}x${window.innerHeight}`,
            `safe t${inset.paddingTop} b${inset.paddingBottom} l${inset.paddingLeft} r${inset.paddingRight}`,
            `--ios-gap ${gap}px`,
          ].join("\n"),
        );
      }
    };
    const later = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(fit, 300);
    };
    fit();
    window.addEventListener("resize", fit);
    window.addEventListener("orientationchange", later);
    return () => {
      window.removeEventListener("resize", fit);
      window.removeEventListener("orientationchange", later);
      window.clearTimeout(timer);
      document.removeEventListener("gesturestart", noPinch);
      if (meta) meta.content = base;
      probe.remove();
    };
  }, []);

  if (!readout) return null;
  return (
    <pre
      aria-hidden="true"
      className="pointer-events-none fixed top-1/2 left-2 z-[300] m-0 rounded-lg bg-black/75 px-2.5 py-2 font-mono text-xs text-white"
    >
      {readout}
    </pre>
  );
}
