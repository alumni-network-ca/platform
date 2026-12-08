"use client";

import { useEffect, useState } from "react";

/**
 * The real screen height of an installed iPhone app, in CSS pixels, for its orientation; null everywhere else.
 * Bottom-pinned bars there are placed from the top of the screen with it (globals.css, `[data-ios-app]`): with a
 * see-through status bar the page starts at the very top of the screen, but iOS reports the window's height short,
 * late or not at all after a launch or a navigation, so anything pinned with `bottom` sat too high or half off
 * the screen. The screen's own size is always right.
 */
export function appScreenHeight(input: {
  ios: boolean;
  standalone: boolean;
  portrait: boolean;
  screen: { width: number; height: number };
}): number | null {
  if (!input.ios || !input.standalone) return null;
  const { width, height } = input.screen;
  return input.portrait ? Math.max(width, height) : Math.min(width, height);
}

/**
 * The colour the installed iPhone app paints past the page's edges when it is pulled beyond them (rubber-banding):
 * the top bar's colour while the top of the page is the nearer edge, so pulling down stretches the bar like in a
 * Safari tab; the page's own colour near the bottom. Null leaves the page's colour (globals.css). The installed app
 * ignores content drawn above the page, so the bar's own stretch (NavBar) shows only in Safari.
 */
export function overscrollColour(input: {
  iosApp: boolean;
  barColour: string | null;
  scrollY: number;
  scrollRoom: number;
}): string | null {
  const { iosApp, barColour, scrollY, scrollRoom } = input;
  if (!iosApp || !barColour || barColour === "transparent" || barColour === "rgba(0, 0, 0, 0)")
    return null;
  return scrollY <= Math.max(scrollRoom, 0) / 2 ? barColour : null;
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
 * Fits the installed app to the real screen (docs/design/nav-bar.md §2a): keeps --app-screen-h and `data-ios-app` on <html> right
 * (lib/pwa/ios-app-script.ts sets them first, before the first paint),
 * which place the tab bar and the floating cards from the top of the screen. `?viewport` on any address shows what the phone reports, to check the fit on a
 * real device; it shows sizes only, never anything about the person.
 */
export function AppViewport() {
  const [readout, setReadout] = useState<string | null>(null);

  useEffect(() => {
    const root = document.documentElement;
    // The app has started: the first-load splash never comes back (globals.css, `[data-app-splash]`).
    root.setAttribute("data-booted", "");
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
      const screenHeight = appScreenHeight({
        ios: isIos(),
        standalone: installed,
        portrait: window.matchMedia("(orientation: portrait)").matches,
        screen: window.screen,
      });
      // Only an installed iPhone needs it: everywhere else <html> keeps just the school's theme (ADR 0019).
      if (screenHeight) root.style.setProperty("--app-screen-h", `${screenHeight}px`);
      else root.style.removeProperty("--app-screen-h");
      root.toggleAttribute("data-ios-app", screenHeight !== null);
      paintOverscroll();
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
            `--app-screen-h ${screenHeight ?? "-"}`,
          ].join("\n"),
        );
      }
    };
    let painted: string | null = null;
    const paintOverscroll = () => {
      const bar = document.querySelector<HTMLElement>("[data-top-bar]");
      const colour = overscrollColour({
        iosApp: root.hasAttribute("data-ios-app"),
        barColour: bar ? getComputedStyle(bar).backgroundColor : null,
        scrollY: window.scrollY,
        scrollRoom: root.scrollHeight - window.innerHeight,
      });
      if (colour === painted) return;
      painted = colour;
      if (colour) root.style.backgroundColor = colour;
      else root.style.removeProperty("background-color");
    };
    let scrollFrame = 0;
    const onScroll = () => {
      if (!scrollFrame)
        scrollFrame = requestAnimationFrame(() => {
          scrollFrame = 0;
          paintOverscroll();
        });
    };
    const later = () => {
      window.clearTimeout(timer);
      timer = window.setTimeout(fit, 300);
    };
    fit();
    window.addEventListener("resize", fit);
    window.addEventListener("orientationchange", later);
    // Coming back to the app (from the background or the back-forward cache).
    window.addEventListener("pageshow", fit);
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      if (scrollFrame) cancelAnimationFrame(scrollFrame);
      root.style.removeProperty("background-color");
      window.removeEventListener("pageshow", fit);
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
