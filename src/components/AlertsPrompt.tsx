"use client";

import { useEffect, useState } from "react";
import { BellRing, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { deviceState, turnOn } from "@/lib/notifications/device";
import { isHandheld } from "@/lib/pwa/install";
import { MEANINGFUL, readDevice } from "@/lib/pwa/install-client";
import { useLanguage } from "./LanguageProvider";
import { useMaybeSchool } from "./SchoolProvider";

/** Remembered on the device, like the install card (docs/design/notifications.md §4). */
const MEMORY_KEY = "alumni.alerts";
const SNOOZE_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_DISMISSALS = 2;

type Memory = { dismissedAt: number | null; dismissals: number };

function readMemory(): Memory {
  try {
    const stored = JSON.parse(localStorage.getItem(MEMORY_KEY) ?? "null") as Memory | null;
    return stored ?? { dismissedAt: null, dismissals: 0 };
  } catch {
    return { dismissedAt: null, dismissals: 0 };
  }
}

/** Shown again only 30 days after "Not now", and never after the second one. */
export function alertsDue(memory: Memory, now: number): boolean {
  if (memory.dismissals >= MAX_DISMISSALS) return false;
  return memory.dismissedAt === null || now - memory.dismissedAt >= SNOOZE_MS;
}

/**
 * "Get notified about your events": after a meaningful action, where push can work and the browser never asked.
 * On phones only inside the installed app; outside it the install card comes first (notifications.md §4).
 */
export function AlertsPrompt() {
  const school = useMaybeSchool();
  const { t } = useLanguage();
  const s = t.notifications;
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (!school) return;
    const offer = async () => {
      const device = readDevice();
      if (isHandheld(device) && !device.standalone) return;
      if (Notification.permission !== "default" || !alertsDue(readMemory(), Date.now())) return;
      if ((await deviceState()) === "off") setOpen(true);
    };
    const listener = () => void offer();
    window.addEventListener(MEANINGFUL, listener);
    return () => window.removeEventListener(MEANINGFUL, listener);
  }, [school]);

  function dismiss() {
    const memory = readMemory();
    try {
      localStorage.setItem(
        MEMORY_KEY,
        JSON.stringify({ dismissedAt: Date.now(), dismissals: memory.dismissals + 1 }),
      );
    } catch {
      // Private mode: the card may come back next time.
    }
    setOpen(false);
  }

  async function enable() {
    setBusy(true);
    try {
      await turnOn(school!.id);
    } catch {
      // The settings page explains what went wrong; the card just closes.
    }
    setBusy(false);
    setOpen(false);
  }

  if (!open) return null;
  return (
    <section
      aria-labelledby="alerts-card-title"
      data-alerts-card=""
      className="install-card fixed inset-x-0 z-[95] mx-auto flex w-[min(420px,calc(100vw-32px))] items-start gap-3 rounded-2xl border border-border bg-card p-4 text-foreground shadow-[0_12px_32px_rgba(11,33,89,0.18)] motion-safe:animate-tab-bar-in"
    >
      <span
        aria-hidden="true"
        className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand text-white"
      >
        <BellRing size={20} />
      </span>
      <div className="min-w-0 flex-1">
        <h2 id="alerts-card-title" className="text-base leading-snug font-bold">
          {s.cardTitle}
        </h2>
        <p className="mt-1 text-sm text-muted-foreground">{s.cardBody}</p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button size="sm" loading={busy} onClick={() => void enable()}>
            {s.turnOn}
          </Button>
          <Button size="sm" variant="ghost" onClick={dismiss}>
            {s.notNow}
          </Button>
        </div>
      </div>
      <button
        type="button"
        onClick={dismiss}
        aria-label={s.close}
        className="-mt-1 -mr-1 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-brand"
      >
        <X size={18} aria-hidden />
      </button>
    </section>
  );
}
