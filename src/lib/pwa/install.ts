// Which install steps to show on this device (docs/design/install-app.md). Pure, so every browser is unit-tested;
// components/InstallPrompt.tsx reads the browser and draws the result.
//
// Sources for the steps (checked 2026-12-06): Apple's "Open as Web App" guide for Safari on iOS 26 (Share, Add to
// Home Screen, Open as Web App on by default); iOS 16.4+ lets Chrome, Edge and Firefox add to the Home Screen from
// their Share sheet; Chrome on Android installs from its ⋮ menu or the beforeinstallprompt event; Firefox for
// Android lists "Install" in its menu for sites with a manifest; Safari on macOS 14+ has File → Add to Dock.

/**
 * - `prompt`: the browser can install in one tap (beforeinstallprompt); show an Install button.
 * - `ios-safari` / `ios-safari-legacy`: Safari on iPhone or iPad, iOS 26+ (Open as Web App) / before.
 * - `ios-chrome`: Chrome on iOS, whose Share button sits in the address bar.
 * - `ios-menu`: Edge or Firefox on iOS: menu, then Share.
 * - `ios-open-safari`: an in-app browser (Gmail, Instagram…) or another iOS browser that can't add to the Home
 *   Screen: open the page in Safari first.
 * - `android-chrome` / `android-samsung` / `android-firefox`: the browser's own menu steps.
 * - `android-open-chrome`: an in-app browser or an unknown one: open the page in Chrome first.
 * - `mac-safari`: Safari on a Mac: File → Add to Dock.
 * - `none`: already installed, or no way to install here (Firefox on a computer): offer nothing.
 */
export type InstallKind =
  | "prompt"
  | "ios-safari"
  | "ios-safari-legacy"
  | "ios-chrome"
  | "ios-menu"
  | "ios-open-safari"
  | "android-chrome"
  | "android-samsung"
  | "android-firefox"
  | "android-open-chrome"
  | "mac-safari"
  | "none";

export type Device = {
  userAgent: string;
  /** navigator.maxTouchPoints: an iPad asking for the desktop site says "Macintosh" but has touch. */
  maxTouchPoints: number;
  /** Running as an installed app (display-mode: standalone, or navigator.standalone on iOS). */
  standalone: boolean;
  /** The browser fired beforeinstallprompt and we kept it. */
  canPrompt: boolean;
};

export function installKind({
  userAgent: ua,
  maxTouchPoints,
  standalone,
  canPrompt,
}: Device): InstallKind {
  if (standalone) return "none";
  const ios = /iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1);
  if (ios) {
    if (/CriOS\//.test(ua)) return "ios-chrome";
    if (/EdgiOS\/|FxiOS\//.test(ua)) return "ios-menu";
    // Safari itself: the Safari token, and none of the other browsers' (Opera, DuckDuckGo, Brave say so too).
    // In-app browsers (Gmail, Instagram, Facebook…) are WebViews without the Safari token.
    const safari =
      /Safari\//.test(ua) &&
      !/OPiOS|OPT\/|DuckDuckGo|GSA\/|FBAN|FBAV|Instagram|LinkedInApp/.test(ua);
    if (!safari) return "ios-open-safari";
    const version = Number(/Version\/(\d+)/.exec(ua)?.[1] ?? 0);
    return version >= 26 ? "ios-safari" : "ios-safari-legacy";
  }
  if (canPrompt) return "prompt";
  if (/Android/.test(ua)) {
    // An Android WebView ("; wv)") is an app's in-app browser.
    if (/; wv\)|FBAN|FBAV|Instagram|LinkedInApp|GSA\//.test(ua)) return "android-open-chrome";
    if (/SamsungBrowser\//.test(ua)) return "android-samsung";
    if (/Firefox\//.test(ua)) return "android-firefox";
    if (/Chrome\//.test(ua) && !/OPR\/|EdgA\/|YaBrowser|UCBrowser/.test(ua))
      return "android-chrome";
    return "android-open-chrome";
  }
  // A computer: Chromium browsers fire beforeinstallprompt when the site can be installed (handled above).
  if (
    /Macintosh/.test(ua) &&
    /Version\/(1[7-9]|[2-9]\d)/.test(ua) &&
    /Safari\//.test(ua) &&
    !/Chrome\/|Chromium\//.test(ua)
  )
    return "mac-safari";
  return "none";
}

/** A phone or tablet: the prompt card shows there; on a computer only the account menu offers installing. */
export const isHandheld = ({ userAgent: ua, maxTouchPoints }: Device) =>
  /Android|iPhone|iPad|iPod/.test(ua) || (/Macintosh/.test(ua) && maxTouchPoints > 1);

/** What the device remembers about the prompt (localStorage). */
export type PromptMemory = {
  /** Separate days this person opened the site here. */
  visitDays: number;
  /** When they last closed the card, if ever. */
  dismissedAt: number | null;
  /** How many times they closed it. */
  dismissals: number;
};

const DAY = 86_400_000;
/** Visits on this many separate days before the card shows on its own. */
export const VISITS_BEFORE_PROMPT = 3;
/** "Not now" waits this long before asking again. */
export const SNOOZE_DAYS = 30;
/** After this many "Not now", the card never shows on its own again (the account menu still offers it). */
export const MAX_DISMISSALS = 2;

/** A browser's steps. The catalog keeps them as one string per browser, one step per line (catalog values are
 *  strings), and has no entry for "none": there is nothing to do. */
export function stepList(
  catalog: Record<Exclude<InstallKind, "none">, string>,
  kind: InstallKind,
): string[] {
  return kind === "none" ? [] : catalog[kind].split("\n");
}

/**
 * Whether the card shows now: never when the device can't install; after a few visits or right after a meaningful
 * action (an RSVP, a saved profile); never again soon after "Not now", and never on its own after two of them.
 */
export function shouldPrompt(
  kind: InstallKind,
  memory: PromptMemory,
  now: number,
  meaningful = false,
): boolean {
  if (kind === "none") return false;
  if (memory.dismissals >= MAX_DISMISSALS) return false;
  if (memory.dismissedAt !== null && now - memory.dismissedAt < SNOOZE_DAYS * DAY) return false;
  return meaningful || memory.visitDays >= VISITS_BEFORE_PROMPT;
}
