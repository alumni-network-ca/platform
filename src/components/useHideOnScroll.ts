"use client";

import { useEffect, useLayoutEffect, type RefObject } from "react";

/** The phone layout of the nav bar (matches its max-[720px] classes). */
const PHONE = "(max-width: 720px)";
/** No scroll event for this long means the page has come to rest (iOS keeps firing them through momentum). */
const REST_MS = 140;

/**
 * How far the bar is tucked away (0 showing, 1 tucked) after the page scrolled from `prevY` to `y`: it moves with
 * the page, pixel for pixel, the way Safari's and native apps' bars do, instead of switching at a threshold. It never
 * leaves the content near the top: within its own travel of the top it is at most as tucked as the page has scrolled.
 * `travel` is how far it moves (its height less the status-bar strip it leaves in place).
 */
export function trackProgress(progress: number, prevY: number, y: number, travel: number): number {
  if (travel <= 0 || y <= 0) return 0;
  const cap = Math.min(1, y / travel);
  return Math.min(cap, Math.max(0, progress + (y - prevY) / travel));
}

/**
 * Where a half-tucked bar settles once the page comes to rest, so it is never left hanging: in the direction of the
 * last scroll unless it only just started moving that way (a small scroll back does not pop it out, a nudge down does
 * not hide it). Near the top it settles where the page put it, attached to the content.
 */
export function settleProgress(
  progress: number,
  direction: "up" | "down",
  y: number,
  travel: number,
): number {
  if (travel <= 0 || y <= 0) return 0;
  const cap = Math.min(1, y / travel);
  if (progress <= 0 || progress >= cap) return progress;
  if (direction === "down") return progress > cap * 0.25 ? cap : 0;
  return progress < cap * 0.75 ? 0 : cap;
}

/**
 * On a phone-width page, tucks the bar away as the page scrolls down and brings it back as it scrolls up
 * (docs/design/nav-bar.md §2). The bar follows the finger, then glides to fully shown or tucked when the page comes
 * to rest. It marks the bar `data-bar-tucks` while it may tuck, and writes its `--bar-hide` (0 to 1) and
 * `data-bar-settle` (the glide is on) straight to the element, once per frame, without re-rendering (globals.css
 * moves it). Never tucks while focus or an open menu is inside the bar.
 */
export function useHideOnScroll(
  ref: RefObject<HTMLElement | null>,
  enabled: boolean,
  resetKey: string,
) {
  // A new page starts with the bar showing, without a glide.
  useLayoutEffect(() => {
    const bar = ref.current;
    if (!bar) return;
    bar.removeAttribute("data-bar-settle");
    bar.style.setProperty("--bar-hide", "0");
  }, [ref, resetKey]);

  useEffect(() => {
    const bar = ref.current;
    if (!enabled || !bar) return;
    const phone = window.matchMedia(PHONE);
    // The status-bar strip the bar leaves in place (env() is only readable through layout).
    const probe = document.createElement("div");
    probe.style.cssText =
      "position:fixed;top:0;left:0;width:0;visibility:hidden;pointer-events:none;height:env(safe-area-inset-top)";
    document.body.append(probe);

    let progress = 0;
    let lastY = Math.max(0, window.scrollY);
    let direction: "up" | "down" = "down";
    let travel = 0;
    let frame = 0;
    let restTimer = 0;

    const measure = () => {
      travel = bar.offsetHeight - probe.offsetHeight;
    };
    const paint = (settle: boolean) => {
      bar.toggleAttribute("data-bar-settle", settle);
      bar.style.setProperty("--bar-hide", String(progress));
    };
    // A conversation is a fixed screen (components/messages/Conversation.tsx): it never scrolls, so the bar stays.
    // iOS nudges the page to show the caret as you type; following that slid the bar on every letter.
    const blocked = () =>
      !phone.matches ||
      document.querySelector(".chat-screen") !== null ||
      bar.matches(":focus-within") ||
      bar.querySelector('[aria-expanded="true"]') !== null;
    const pageY = () =>
      Math.min(
        Math.max(0, window.scrollY),
        Math.max(0, document.documentElement.scrollHeight - window.innerHeight),
      );

    const rest = () => {
      restTimer = 0;
      const y = pageY();
      const settled = blocked() ? 0 : settleProgress(progress, direction, y, travel);
      if (settled === progress) return;
      progress = settled;
      paint(true);
    };

    const update = () => {
      frame = 0;
      // Rubber-banding past either end is not a scroll: clamp to the page.
      const y = pageY();
      if (bar.hasAttribute("data-bar-settle")) {
        // Caught mid-glide: carry on from where the bar is on screen, not where it was heading.
        const shown = new DOMMatrixReadOnly(getComputedStyle(bar).transform).m42;
        if (travel > 0) progress = Math.min(1, Math.max(0, -shown / travel));
      }
      if (blocked()) {
        lastY = y;
        if (progress !== 0) {
          progress = 0;
          paint(true);
        }
        return;
      }
      if (y !== lastY) direction = y > lastY ? "down" : "up";
      progress = trackProgress(progress, lastY, y, travel);
      lastY = y;
      paint(false);
      window.clearTimeout(restTimer);
      restTimer = window.setTimeout(rest, REST_MS);
    };

    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const onResize = () => {
      measure();
      if (!phone.matches && progress !== 0) {
        progress = 0;
        paint(false);
      }
      lastY = pageY();
    };
    // Focus or the account menu moving into the bar brings it back.
    const onFocus = () => {
      if (progress !== 0) {
        progress = 0;
        paint(true);
      }
    };

    measure();
    bar.setAttribute("data-bar-tucks", "");
    window.addEventListener("scroll", onScroll, { passive: true });
    window.addEventListener("resize", onResize);
    phone.addEventListener("change", onResize);
    bar.addEventListener("focusin", onFocus);
    const sizes = new ResizeObserver(measure);
    sizes.observe(bar);
    return () => {
      window.removeEventListener("scroll", onScroll);
      window.removeEventListener("resize", onResize);
      phone.removeEventListener("change", onResize);
      bar.removeEventListener("focusin", onFocus);
      sizes.disconnect();
      if (frame) cancelAnimationFrame(frame);
      window.clearTimeout(restTimer);
      probe.remove();
      bar.removeAttribute("data-bar-tucks");
      bar.removeAttribute("data-bar-settle");
      bar.style.setProperty("--bar-hide", "0");
    };
  }, [ref, enabled]);
}
