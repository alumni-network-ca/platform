"use client";

import { useEffect, useState } from "react";
import { BellOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { deviceState, turnOn, unblockHere, type DeviceState } from "@/lib/notifications/device";
import { openInstallGuide } from "@/lib/pwa/install-client";
import { cn } from "@/lib/utils";
import { panel } from "@/components/alumni/parts";
import { useLanguage } from "@/components/LanguageProvider";

/** How to unblock on this device: the system's Settings for an installed app, the site settings in a browser. */
export function useBlockedText() {
  const s = useLanguage().t.notifications;
  const [where, setWhere] = useState<ReturnType<typeof unblockHere>>("browser");
  // eslint-disable-next-line react-hooks/set-state-in-effect -- reads the device once mounted
  useEffect(() => setWhere(unblockHere()), []);
  return where === "ios-app"
    ? s.deviceBlockedIos
    : where === "android-app"
      ? s.deviceBlockedAndroid
      : s.deviceBlocked;
}

/** Reads this device's state, and again when the app comes back (from the system's Settings, say). */
export function useDeviceState() {
  const [state, setState] = useState<DeviceState | null>(null);
  useEffect(() => {
    const read = () => void deviceState().then(setState);
    const onShow = () => document.visibilityState === "visible" && read();
    read();
    document.addEventListener("visibilitychange", onShow);
    return () => document.removeEventListener("visibilitychange", onShow);
  }, []);
  return [state, setState] as const;
}

/**
 * Top of the bell's page (notifications.md §2): where people look for notifications, so the fix is right there when
 * this device doesn't get them: "Turn on" in one tap, the install steps on an iPhone in Safari, or where to unblock.
 */
export function DeviceBanner({ institutionId }: { institutionId: string }) {
  const s = useLanguage().t.notifications;
  const [state, setState] = useDeviceState();
  const blocked = useBlockedText();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);

  async function enable() {
    setBusy(true);
    setFailed(false);
    try {
      setState(await turnOn(institutionId));
    } catch {
      setFailed(true);
    }
    setBusy(false);
  }

  if (state !== "off" && state !== "blocked" && state !== "install-first") return null;
  return (
    <section
      aria-labelledby="device-banner-title"
      data-device-banner={state}
      className={cn(panel, "flex flex-wrap items-center gap-3 border-info/30 bg-info-soft/40 p-4")}
    >
      <span
        aria-hidden="true"
        className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand text-white"
      >
        <BellOff size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <h2 id="device-banner-title" className="leading-snug font-bold">
          {s.bannerTitle}
        </h2>
        <p className="mt-0.5 text-sm text-muted-foreground" aria-live="polite">
          {state === "off" ? s.bannerOff : state === "blocked" ? blocked : s.deviceInstallFirst}
        </p>
        {failed && (
          <p role="alert" className="mt-1 text-sm text-destructive">
            {s.failed}
          </p>
        )}
      </div>
      {state === "off" && (
        <Button loading={busy} onClick={() => void enable()}>
          {s.turnOn}
        </Button>
      )}
      {state === "install-first" && (
        <Button variant="secondary" onClick={openInstallGuide}>
          {s.showMeHow}
        </Button>
      )}
    </section>
  );
}
