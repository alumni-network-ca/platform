"use client";

import { useEffect, useState } from "react";
import { usePathname } from "next/navigation";
import { Dialog } from "radix-ui";
import { BellRing, CalendarDays, Megaphone, MessageCircle, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { deviceState, turnOn } from "@/lib/notifications/device";
import { isHandheld } from "@/lib/pwa/install";
import { MEANINGFUL, readDevice } from "@/lib/pwa/install-client";
import { cn } from "@/lib/utils";
import { useLanguage } from "./LanguageProvider";
import { useMaybeSchool } from "./SchoolProvider";

/** Remembered on the device, like the install card (docs/design/notifications.md §4). */
const MEMORY_KEY = "alumni.alerts";
/** Offered once per browser session on opening, so ignoring it isn't asked again on every page load. */
const OPENED_KEY = "alumni.alerts.opened";
const SNOOZE_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_DISMISSALS = 2;
/** Lets the launch screen and the first page settle before asking. */
const OPEN_DELAY_MS = 1200;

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

function openedThisSession(): boolean {
  try {
    if (sessionStorage.getItem(OPENED_KEY)) return true;
    sessionStorage.setItem(OPENED_KEY, "1");
  } catch {
    // Private mode: offer it anyway.
  }
  return false;
}

/**
 * Asking for notifications (notifications.md §4). As soon as the app opens: in the installed app a sheet that says
 * what they'll get, in a computer's browser the small card. Again after a meaningful action (an RSVP, a saved
 * profile). Only where push can work and the browser never asked; phones outside the installed app get the install
 * card instead. The browser's own prompt only ever opens from the "Turn on" tap (iOS requires it).
 */
export function AlertsPrompt({ messages }: { messages: boolean }) {
  const school = useMaybeSchool();
  const pathname = usePathname();
  const { t } = useLanguage();
  const s = t.notifications;
  const [open, setOpen] = useState<"sheet" | "card" | null>(null);
  const [busy, setBusy] = useState(false);
  // Not over onboarding: first things first.
  const onboarding = pathname.startsWith("/onboarding");

  useEffect(() => {
    if (!school || onboarding) return;
    const offer = async (onOpen: boolean) => {
      if (typeof Notification === "undefined" || Notification.permission !== "default") return;
      const device = readDevice();
      if (isHandheld(device) && !device.standalone) return;
      if (!alertsDue(readMemory(), Date.now())) return;
      if (onOpen && openedThisSession()) return;
      if ((await deviceState()) === "off") setOpen(device.standalone ? "sheet" : "card");
    };
    const timer = window.setTimeout(() => void offer(true), OPEN_DELAY_MS);
    const listener = () => void offer(false);
    window.addEventListener(MEANINGFUL, listener);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(MEANINGFUL, listener);
    };
  }, [school, onboarding]);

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
    setOpen(null);
  }

  async function enable() {
    setBusy(true);
    try {
      await turnOn(school!.id);
    } catch {
      // The bell's page and the settings page say what's wrong; the prompt just closes.
    }
    setBusy(false);
    setOpen(null);
  }

  if (open === "sheet")
    return (
      <Dialog.Root open onOpenChange={(next) => !next && dismiss()}>
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[200] bg-brand-deep/45 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
          <Dialog.Content
            data-alerts-sheet=""
            // The first button is the answer they're most likely to give; Escape and the backdrop mean "Not now".
            className={cn(
              "fixed z-[200] w-full bg-card text-center text-foreground shadow-xl outline-none",
              "inset-x-0 bottom-0 rounded-t-2xl px-6 pt-7 pb-[calc(20px+env(safe-area-inset-bottom))] data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom",
              "sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:p-7",
            )}
          >
            <span
              aria-hidden="true"
              className="mx-auto grid size-16 place-items-center rounded-2xl bg-brand text-white"
            >
              <BellRing size={30} />
            </span>
            <Dialog.Title className="mt-4 text-xl leading-snug font-bold">
              {s.welcomeTitle}
            </Dialog.Title>
            <Dialog.Description className="mt-1.5 text-base text-muted-foreground">
              {s.welcomeBody}
            </Dialog.Description>
            <ul className="mt-5 flex flex-col gap-3 text-left">
              {[
                [CalendarDays, s.welcomeEvents] as const,
                ...(messages ? [[MessageCircle, s.welcomeMessages] as const] : []),
                [Megaphone, s.welcomeNews] as const,
              ].map(([Icon, text]) => (
                <li key={text} className="flex items-center gap-3 text-base">
                  <span
                    aria-hidden="true"
                    className="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-brand"
                  >
                    <Icon size={18} />
                  </span>
                  {text}
                </li>
              ))}
            </ul>
            <Button className="mt-6 w-full" size="lg" loading={busy} onClick={() => void enable()}>
              {s.welcomeTurnOn}
            </Button>
            <Button className="mt-2 w-full" variant="ghost" onClick={dismiss}>
              {s.notNow}
            </Button>
            <p className="mt-2 text-sm text-muted-foreground">{s.laterHint}</p>
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    );

  if (open !== "card") return null;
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
        <p className="mt-2 text-xs text-muted-foreground">{s.laterHint}</p>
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
