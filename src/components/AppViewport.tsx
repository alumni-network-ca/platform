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
 * Which edge of the page the installed iPhone app should colour for when it is pulled past it (rubber-banding): the
 * top while it is the nearer edge, so pulling down stretches the top bar like in a Safari tab; the bottom near the
 * end, where the page's own colour shows. A page too short to scroll counts as the top. globals.css paints <html>
 * with the bar's colour from the first frame and switches to the page colour on `data-overscroll-bottom`.
 */
export function overscrollEdge(input: { scrollY: number; scrollRoom: number }): "top" | "bottom" {
  const { scrollY, scrollRoom } = input;
  return scrollY <= Math.max(scrollRoom, 0) / 2 ? "top" : "bottom";
}

/** The top bar's painted colour, or null while there is no bar yet or it is see-through (globals.css keeps the brand colour). */
export function barOverscrollColour(barColour: string | null): string | null {
  if (!barColour || barColour === "transparent" || barColour === "rgba(0, 0, 0, 0)") return null;
  return barColour;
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
    // The installed app ignores content drawn above the page, so the bar's own stretch (NavBar) shows only in
    // Safari: there, <html>'s colour is what fills a pull past the top. globals.css paints it the brand colour from
    // the first frame (the bar isn't there yet on a full load: the splash stands in for it until it streams in);
    // this keeps it the bar's exact colour and switches to the page colour near the bottom.
    let bar: HTMLElement | null = null;
    let painted: string | null = null;
    const paintOverscroll = () => {
      if (!root.hasAttribute("data-ios-app")) {
        root.style.removeProperty("--overscroll-top");
        root.removeAttribute("data-overscroll-bottom");
        painted = null;
        return;
      }
      if (!bar?.isConnected) bar = document.querySelector<HTMLElement>("[data-top-bar]");
      const colour = barOverscrollColour(bar ? getComputedStyle(bar).backgroundColor : null);
      if (colour !== painted) {
        painted = colour;
        if (colour) root.style.setProperty("--overscroll-top", colour);
        else root.style.removeProperty("--overscroll-top");
      }
      const edge = overscrollEdge({
        scrollY: window.scrollY,
        scrollRoom: root.scrollHeight - window.innerHeight,
      });
      root.toggleAttribute("data-overscroll-bottom", edge === "bottom");
    };
    // The bar streams in after the splash and changes colour when the theme does (platform console): repaint when
    // the page's markup or the bar's class changes, not only on the next scroll.
    let changeFrame = 0;
    const observer = new MutationObserver((records) => {
      // Typing in a text box rewrites its text (React keeps a textarea's default value in step): not a page change,
      // and repainting on each letter was wasted work while typing a message.
      if (records.every((r) => r.target instanceof HTMLTextAreaElement)) return;
      if (!changeFrame)
        changeFrame = requestAnimationFrame(() => {
          changeFrame = 0;
          paintOverscroll();
        });
    });
    observer.observe(document.body, {
      childList: true,
      subtree: true,
      attributes: true,
      attributeFilter: ["class"],
    });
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
      observer.disconnect();
      if (changeFrame) cancelAnimationFrame(changeFrame);
      root.style.removeProperty("--overscroll-top");
      root.removeAttribute("data-overscroll-bottom");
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
