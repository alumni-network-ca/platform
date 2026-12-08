"use client";

// The browser side of installing (docs/design/install-app.md): keeps Chromium's beforeinstallprompt so an Install
// button can use it later, reads the device for lib/pwa/install.ts, and remembers "Not now" for the session.
import { useEffect, useState } from "react";
import { installKind, type Device, type InstallKind } from "./install";

/** Chromium's install event (not in the DOM typings). */
type BeforeInstallPromptEvent = Event & {
  prompt(): Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>;
};

let deferred: BeforeInstallPromptEvent | null = null;
let installed = false;
const listeners = new Set<() => void>();
const notify = () => listeners.forEach((listener) => listener());

// Registered as soon as this module loads (the nav bar imports it on every page), so the event isn't missed.
if (typeof window !== "undefined") {
  window.addEventListener("beforeinstallprompt", (event) => {
    // Keep it for our own button instead of the browser's mini-infobar.
    event.preventDefault();
    deferred = event as BeforeInstallPromptEvent;
    notify();
  });
  window.addEventListener("appinstalled", () => {
    deferred = null;
    installed = true;
    notify();
  });
}

export function readDevice(): Device {
  return {
    userAgent: navigator.userAgent,
    maxTouchPoints: navigator.maxTouchPoints ?? 0,
    standalone:
      installed ||
      window.matchMedia("(display-mode: standalone)").matches ||
      (navigator as Navigator & { standalone?: boolean }).standalone === true,
    canPrompt: deferred !== null,
  };
}

/** The device and how to install on it; null until mounted (the server can't know). */
export function useInstall(): { device: Device; kind: InstallKind } | null {
  const [state, setState] = useState<{ device: Device; kind: InstallKind } | null>(null);
  useEffect(() => {
    const update = () => {
      const device = readDevice();
      setState({ device, kind: installKind(device) });
    };
    update();
    listeners.add(update);
    return () => void listeners.delete(update);
  }, []);
  return state;
}

/** Shows the browser's own install dialog; true when the person accepted. */
export async function promptInstall(): Promise<boolean> {
  if (!deferred) return false;
  const event = deferred;
  deferred = null;
  await event.prompt();
  const { outcome } = await event.userChoice;
  if (outcome === "accepted") installed = true;
  notify();
  return outcome === "accepted";
}

/** Opens the install steps (the account menu's "Install the app"). */
export const OPEN_GUIDE = "alumni:install-guide";
/** A meaningful moment (an RSVP, a saved profile): the notifications card may show now (AlertsPrompt). */
export const MEANINGFUL = "alumni:install-offer";
export const offerInstall = () => window.dispatchEvent(new Event(MEANINGFUL));
export const openInstallGuide = () => window.dispatchEvent(new Event(OPEN_GUIDE));

// Remembered for this browser session only (sessionStorage): closed, the card stays away until the next session.
const DISMISSED = "alumni.install.dismissed";

/** Whether the person closed the card earlier in this browser session. */
export function dismissedThisSession(): boolean {
  try {
    return sessionStorage.getItem(DISMISSED) === "1";
  } catch {
    return false;
  }
}

/** "Not now" or ×: no card for the rest of this browser session. */
export function recordDismissal() {
  try {
    sessionStorage.setItem(DISMISSED, "1");
  } catch {
    // Private browsing or storage turned off: the card may show again on the next full page load.
  }
}
