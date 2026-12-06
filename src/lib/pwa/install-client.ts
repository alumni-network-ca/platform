"use client";

// The browser side of installing (docs/design/install-app.md): keeps Chromium's beforeinstallprompt so an Install
// button can use it later, reads the device for lib/pwa/install.ts, and remembers the prompt in localStorage.
import { useEffect, useState } from "react";
import { installKind, type Device, type InstallKind, type PromptMemory } from "./install";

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
/** A meaningful moment (an RSVP, a saved profile): the card may show now instead of after a few visits. */
export const MEANINGFUL = "alumni:install-offer";
export const offerInstall = () => window.dispatchEvent(new Event(MEANINGFUL));
export const openInstallGuide = () => window.dispatchEvent(new Event(OPEN_GUIDE));

const KEY = "alumni.install";
const VISIT = "alumni.install.visit";

type Stored = { days: string[]; dismissedAt: number | null; dismissals: number };

function load(): Stored {
  try {
    const value = JSON.parse(localStorage.getItem(KEY) ?? "null") as Partial<Stored> | null;
    return {
      days: Array.isArray(value?.days) ? value.days.slice(-5) : [],
      dismissedAt: typeof value?.dismissedAt === "number" ? value.dismissedAt : null,
      dismissals: typeof value?.dismissals === "number" ? value.dismissals : 0,
    };
  } catch {
    return { days: [], dismissedAt: null, dismissals: 0 };
  }
}

function save(value: Stored) {
  try {
    localStorage.setItem(KEY, JSON.stringify(value));
  } catch {
    // Private browsing or storage turned off: the card just asks again next time.
  }
}

/** Counts today's visit once per browser session and returns what the device remembers. */
export function recordVisit(now = new Date()): PromptMemory {
  const stored = load();
  let counted = false;
  try {
    counted = sessionStorage.getItem(VISIT) === "1";
    sessionStorage.setItem(VISIT, "1");
  } catch {
    // As above.
  }
  const today = now.toISOString().slice(0, 10);
  if (!counted && !stored.days.includes(today)) {
    stored.days = [...stored.days, today].slice(-5);
    save(stored);
  }
  return {
    visitDays: stored.days.length,
    dismissedAt: stored.dismissedAt,
    dismissals: stored.dismissals,
  };
}

/** "Not now": remembered on this device. */
export function recordDismissal(now = Date.now()) {
  const stored = load();
  save({ ...stored, dismissedAt: now, dismissals: stored.dismissals + 1 });
}
