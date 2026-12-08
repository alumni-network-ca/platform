"use client";

// This device's push subscription (docs/design/notifications.md §3–5, ADR 0025). The browser asks for permission only
// from a tap on "Turn on"; the subscription is saved through the person's own session (save_push_subscription), and
// removed at sign-out so a shared phone stops getting the previous person's notifications.
import { publicEnv } from "@/config/env/public";
import { fromBase64Url } from "@/lib/push/bytes";
import { syncKeptPages } from "@/lib/pwa/kept-pages";
import { createClient } from "@/lib/supabase/client";
import { deviceLabel, unblockWhere } from "./types";

export type DeviceState = "unsupported" | "install-first" | "blocked" | "off" | "on";

/** Remembers which saved device is this one, to mark it in the list (the endpoint never leaves the database). */
const DEVICE_KEY = "alumni.push.device";

const isIos = () =>
  /iPad|iPhone|iPod/.test(navigator.userAgent) ||
  (/Macintosh/.test(navigator.userAgent) && navigator.maxTouchPoints > 1);
const isStandalone = () =>
  window.matchMedia("(display-mode: standalone)").matches ||
  (navigator as Navigator & { standalone?: boolean }).standalone === true;

async function registration() {
  if (!("serviceWorker" in navigator)) return null;
  return (await navigator.serviceWorker.getRegistration()) ?? null;
}

export async function deviceState(): Promise<DeviceState> {
  const supported =
    "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
  if (!supported) return isIos() && !isStandalone() ? "install-first" : "unsupported";
  if (!publicEnv.vapidPublicKey) return "unsupported";
  if (Notification.permission === "denied") return "blocked";
  const reg = await registration();
  // No service worker (development builds): push can't arrive.
  if (!reg) return "unsupported";
  return (await reg.pushManager.getSubscription()) ? "on" : "off";
}

/** Where this device's notifications are unblocked (lib/notifications/types.ts). */
export const unblockHere = () =>
  unblockWhere(navigator.userAgent, navigator.maxTouchPoints, isStandalone());

export const thisDeviceId = () => {
  try {
    return localStorage.getItem(DEVICE_KEY);
  } catch {
    return null;
  }
};

/** Asks the browser, subscribes, and saves the device for this person at this school. */
export async function turnOn(institutionId: string): Promise<DeviceState> {
  const permission = await Notification.requestPermission();
  if (permission === "denied") return "blocked";
  if (permission !== "granted") return "off";
  const reg = await navigator.serviceWorker.ready;
  const subscription =
    (await reg.pushManager.getSubscription()) ??
    (await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: fromBase64Url(publicEnv.vapidPublicKey!),
    }));
  const { endpoint, keys } = subscription.toJSON();
  const { data, error } = await createClient().rpc("save_push_subscription", {
    p_inst: institutionId,
    p_endpoint: endpoint!,
    p_p256dh: keys!.p256dh!,
    p_auth: keys!.auth!,
    p_label: deviceLabel(navigator.userAgent, navigator.maxTouchPoints),
  });
  if (error) {
    await subscription.unsubscribe();
    throw new Error(`could not save this device: ${error.code}`);
  }
  try {
    localStorage.setItem(DEVICE_KEY, data);
  } catch {
    // Private mode: the device still works, it just isn't marked in the list.
  }
  return "on";
}

/** Stops notifications on this device: forgets it in the database, then in the browser. Never throws. */
export async function forgetThisDevice(): Promise<void> {
  try {
    const subscription = await (await registration())?.pushManager.getSubscription();
    if (!subscription) return;
    await createClient().rpc("remove_push_subscription", { p_endpoint: subscription.endpoint });
    await subscription.unsubscribe();
    localStorage.removeItem(DEVICE_KEY);
  } catch {
    // Signing out must never fail because of push; the push service drops an unsubscribed endpoint anyway.
  }
}

/**
 * Signs out of this address (DEC-13), after forgetting this device's notifications (ADR 0025) and deleting the
 * tabs kept on it (ADR 0027).
 */
export async function signOutHere(to: string) {
  await Promise.all([forgetThisDevice(), syncKeptPages(null)]);
  await createClient().auth.signOut({ scope: "local" });
  window.location.assign(to);
}
