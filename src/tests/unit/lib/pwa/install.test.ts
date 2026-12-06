import { describe, expect, it } from "vitest";
import {
  stepList,
  installKind,
  isHandheld,
  MAX_DISMISSALS,
  shouldPrompt,
  SNOOZE_DAYS,
  VISITS_BEFORE_PROMPT,
  type Device,
} from "@/lib/pwa/install";
import { translations } from "@/lib/i18n";

// Real user agents, one per browser the install steps name (docs/design/install-app.md).
const UA = {
  iphoneSafari26:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Mobile/15E148 Safari/604.1",
  iphoneSafari18:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Mobile/15E148 Safari/604.1",
  ipadDesktopSafari:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/26.0 Safari/605.1.15",
  iphoneChrome:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) CriOS/142.0.7444.77 Mobile/15E148 Safari/604.1",
  iphoneEdge:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 EdgiOS/142.0.3595.53 Mobile/15E148 Safari/605.1.15",
  iphoneFirefox:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) FxiOS/145.0 Mobile/15E148 Safari/605.1.15",
  iphoneGmail:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148",
  iphoneInstagram:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Mobile/15E148 Instagram 400.0.0.0 (iPhone15,2; iOS 18_6)",
  iphoneGoogleApp:
    "Mozilla/5.0 (iPhone; CPU iPhone OS 18_6 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) GSA/390.0.0 Mobile/15E148 Safari/604.1",
  androidChrome:
    "Mozilla/5.0 (Linux; Android 10; K) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36",
  androidSamsung:
    "Mozilla/5.0 (Linux; Android 14; SAMSUNG SM-S921B) AppleWebKit/537.36 (KHTML, like Gecko) SamsungBrowser/28.0 Chrome/130.0.0.0 Mobile Safari/537.36",
  androidFirefox: "Mozilla/5.0 (Android 14; Mobile; rv:145.0) Gecko/145.0 Firefox/145.0",
  androidWebView:
    "Mozilla/5.0 (Linux; Android 14; Pixel 8; wv) AppleWebKit/537.36 (KHTML, like Gecko) Version/4.0 Chrome/142.0.0.0 Mobile Safari/537.36",
  androidOpera:
    "Mozilla/5.0 (Linux; Android 14) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Mobile Safari/537.36 OPR/90.0.0.0",
  macSafari:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.5 Safari/605.1.15",
  macChrome:
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/142.0.0.0 Safari/537.36",
  windowsFirefox:
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:145.0) Gecko/20100101 Firefox/145.0",
};
const device = (userAgent: string, extra: Partial<Device> = {}): Device => ({
  userAgent,
  maxTouchPoints: /iPhone|iPad|Android/.test(userAgent) ? 5 : 0,
  standalone: false,
  canPrompt: false,
  ...extra,
});

describe("installKind", () => {
  it.each<[string, Device, string]>([
    ["Safari on iOS 26: Open as Web App", device(UA.iphoneSafari26), "ios-safari"],
    ["Safari before iOS 26", device(UA.iphoneSafari18), "ios-safari-legacy"],
    [
      "an iPad asking for the desktop site",
      device(UA.ipadDesktopSafari, { maxTouchPoints: 5 }),
      "ios-safari",
    ],
    ["Chrome on iOS", device(UA.iphoneChrome), "ios-chrome"],
    ["Edge on iOS", device(UA.iphoneEdge), "ios-menu"],
    ["Firefox on iOS", device(UA.iphoneFirefox), "ios-menu"],
    ["Gmail's in-app browser", device(UA.iphoneGmail), "ios-open-safari"],
    ["Instagram's in-app browser", device(UA.iphoneInstagram), "ios-open-safari"],
    ["the Google app", device(UA.iphoneGoogleApp), "ios-open-safari"],
    ["Chrome on Android, one-tap install", device(UA.androidChrome, { canPrompt: true }), "prompt"],
    ["Chrome on Android, menu steps", device(UA.androidChrome), "android-chrome"],
    ["Samsung Internet", device(UA.androidSamsung), "android-samsung"],
    ["Firefox on Android", device(UA.androidFirefox), "android-firefox"],
    ["an Android in-app browser", device(UA.androidWebView), "android-open-chrome"],
    ["another Android browser", device(UA.androidOpera), "android-open-chrome"],
    ["Safari on a Mac", device(UA.macSafari), "mac-safari"],
    ["Chrome on a computer, installable", device(UA.macChrome, { canPrompt: true }), "prompt"],
    ["Chrome on a computer, not offering", device(UA.macChrome), "none"],
    ["Firefox on a computer", device(UA.windowsFirefox), "none"],
  ])("%s", (_, input, kind) => {
    expect(installKind(input)).toBe(kind);
  });

  it("offers nothing once running as the installed app", () => {
    for (const ua of Object.values(UA))
      expect(installKind(device(ua, { standalone: true, canPrompt: true }))).toBe("none");
  });

  it("every kind has steps in English and French, the same number in both", () => {
    for (const ua of Object.values(UA)) {
      for (const canPrompt of [false, true]) {
        const kind = installKind(device(ua, { canPrompt }));
        const { en, fr } = {
          en: stepList(translations.en.install.steps, kind),
          fr: stepList(translations.fr.install.steps, kind),
        };
        expect(fr.length).toBe(en.length);
        if (kind !== "none") expect(en.length).toBeGreaterThan(0);
      }
    }
  });

  it("steps only name icons the prompt draws", () => {
    for (const locale of ["en", "fr"] as const)
      for (const steps of Object.values(translations[locale].install.steps))
        for (const step of steps.split("\n"))
          for (const [, name] of step.matchAll(/\{(\w+)\}/g))
            expect(["share", "more", "menu", "samsungMenu"]).toContain(name);
  });
});

describe("isHandheld", () => {
  it("phones and tablets, not computers", () => {
    expect(isHandheld(device(UA.androidChrome))).toBe(true);
    expect(isHandheld(device(UA.iphoneSafari26))).toBe(true);
    expect(isHandheld(device(UA.ipadDesktopSafari, { maxTouchPoints: 5 }))).toBe(true);
    expect(isHandheld(device(UA.macSafari))).toBe(false);
    expect(isHandheld(device(UA.macChrome))).toBe(false);
  });
});

describe("shouldPrompt", () => {
  const DAY = 86_400_000;
  const now = Date.parse("2026-12-06T12:00:00Z");
  const fresh = { visitDays: 1, dismissedAt: null, dismissals: 0 };

  it("waits for a few visits", () => {
    expect(shouldPrompt("ios-safari", fresh, now)).toBe(false);
    expect(shouldPrompt("ios-safari", { ...fresh, visitDays: VISITS_BEFORE_PROMPT }, now)).toBe(
      true,
    );
  });

  it("or a meaningful action, even on the first visit", () => {
    expect(shouldPrompt("android-chrome", fresh, now, true)).toBe(true);
  });

  it("never where the device can't install", () => {
    expect(shouldPrompt("none", { ...fresh, visitDays: 9 }, now, true)).toBe(false);
  });

  it("waits a month after Not now, and stops after two", () => {
    const visited = { ...fresh, visitDays: 5 };
    expect(shouldPrompt("prompt", { ...visited, dismissedAt: now - DAY, dismissals: 1 }, now)).toBe(
      false,
    );
    expect(
      shouldPrompt("prompt", { ...visited, dismissedAt: now - DAY, dismissals: 1 }, now, true),
    ).toBe(false);
    expect(
      shouldPrompt(
        "prompt",
        { ...visited, dismissedAt: now - (SNOOZE_DAYS + 1) * DAY, dismissals: 1 },
        now,
      ),
    ).toBe(true);
    expect(
      shouldPrompt(
        "prompt",
        { ...visited, dismissedAt: now - 365 * DAY, dismissals: MAX_DISMISSALS },
        now,
        true,
      ),
    ).toBe(false);
  });
});
