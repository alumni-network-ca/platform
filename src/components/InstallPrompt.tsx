"use client";

import { Fragment, useEffect, useState, type ReactNode } from "react";
import { Dialog } from "radix-ui";
import { Ellipsis, EllipsisVertical, Menu, Share, Smartphone, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { format } from "@/lib/i18n";
import { isHandheld, shouldPrompt, stepList, type InstallKind } from "@/lib/pwa/install";
import {
  MEANINGFUL,
  OPEN_GUIDE,
  promptInstall,
  recordDismissal,
  recordVisit,
  useInstall,
} from "@/lib/pwa/install-client";
import { appNames } from "@/lib/pwa/manifest";
import { cn } from "@/lib/utils";
import { useLanguage } from "./LanguageProvider";
import { useMaybeSchool } from "./SchoolProvider";

/**
 * "Get the app" for signed-in members (docs/design/install-app.md): a small card after a few visits or a
 * meaningful action, on phones and tablets, and the account menu's "Install the app" anywhere. Where the browser
 * can install in one tap it does; elsewhere a sheet shows that browser's own steps.
 */
export function InstallPrompt() {
  const install = useInstall();
  const { t } = useLanguage();
  const s = t.install;
  const app = appNames(useMaybeSchool()).name;
  const [card, setCard] = useState(false);
  const [guide, setGuide] = useState(false);
  const kind = install?.kind ?? "none";
  const handheld = install ? isHandheld(install.device) : false;

  // The card: counts this visit, then shows when the device can install and the person hasn't said "not now".
  useEffect(() => {
    if (!install || install.kind === "none" || !handheld) return;
    const memory = recordVisit();
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reads the device once it is mounted
    if (shouldPrompt(install.kind, memory, Date.now())) setCard(true);
    const offer = () => {
      if (shouldPrompt(install.kind, recordVisit(), Date.now(), true)) setCard(true);
    };
    window.addEventListener(MEANINGFUL, offer);
    return () => window.removeEventListener(MEANINGFUL, offer);
  }, [install, handheld]);

  // The account menu's "Install the app".
  useEffect(() => {
    const open = () => void start();
    window.addEventListener(OPEN_GUIDE, open);
    return () => window.removeEventListener(OPEN_GUIDE, open);
  });

  async function start() {
    if (kind === "prompt") {
      setCard(false);
      await promptInstall();
    } else setGuide(true);
  }

  function dismiss() {
    recordDismissal();
    setCard(false);
  }

  if (!install || kind === "none") return null;
  return (
    <>
      {card && !guide && (
        <section
          aria-labelledby="install-card-title"
          data-install-card=""
          className="install-card fixed inset-x-0 z-[95] mx-auto flex w-[min(420px,calc(100vw-32px))] items-start gap-3 rounded-2xl border border-border bg-card p-4 text-foreground shadow-[0_12px_32px_rgba(11,33,89,0.18)] motion-safe:animate-tab-bar-in"
        >
          <span
            aria-hidden="true"
            className="grid size-10 shrink-0 place-items-center rounded-xl bg-brand text-white"
          >
            <Smartphone size={20} />
          </span>
          <div className="min-w-0 flex-1">
            <h2 id="install-card-title" className="text-base leading-snug font-bold">
              {format(s.cardTitle, { app })}
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">{s.cardBody}</p>
            <div className="mt-3 flex flex-wrap gap-2">
              <Button size="sm" onClick={() => void start()}>
                {kind === "prompt" ? s.install : s.showMe}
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
      )}
      <Dialog.Root
        open={guide}
        onOpenChange={(open) => {
          setGuide(open);
          if (!open) setCard(false);
        }}
      >
        <Dialog.Portal>
          <Dialog.Overlay className="fixed inset-0 z-[200] bg-brand-deep/45 data-[state=open]:animate-in data-[state=open]:fade-in-0" />
          <Dialog.Content
            className={cn(
              "fixed z-[200] w-full bg-card text-foreground shadow-xl outline-none",
              // A bottom sheet on phones, a centred dialog elsewhere.
              "inset-x-0 bottom-0 rounded-t-2xl px-5 pt-5 pb-[calc(20px+env(safe-area-inset-bottom))] data-[state=open]:animate-in data-[state=open]:slide-in-from-bottom",
              "sm:top-1/2 sm:bottom-auto sm:left-1/2 sm:max-w-md sm:-translate-x-1/2 sm:-translate-y-1/2 sm:rounded-2xl sm:p-6",
            )}
          >
            <div className="flex items-start justify-between gap-3">
              <Dialog.Title className="text-lg leading-snug font-bold">
                {format(s.guideTitle, { app })}
              </Dialog.Title>
              <Dialog.Close
                aria-label={s.close}
                className="-mt-2 -mr-2 grid size-11 shrink-0 cursor-pointer place-items-center rounded-full text-muted-foreground hover:bg-muted focus-visible:outline-2 focus-visible:outline-brand"
              >
                <X size={18} aria-hidden />
              </Dialog.Close>
            </div>
            <Dialog.Description className="sr-only">{s.cardBody}</Dialog.Description>
            <Steps kind={kind} />
            {(kind === "ios-open-safari" || kind === "android-open-chrome") && <CopyLink />}
            {kind.startsWith("ios-") && (
              <p className="mt-4 rounded-lg bg-info-soft px-3 py-2 text-sm text-info">
                {s.iosSignInAgain}
              </p>
            )}
            {kind === "prompt" && (
              <Button className="mt-4 w-full" onClick={() => void promptInstall()}>
                {s.install}
              </Button>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    </>
  );
}

/** The browser's own buttons, drawn where a step names them. */
function useIcons(): Record<string, ReactNode> {
  const { t } = useLanguage();
  const icon = (Icon: typeof Share, label: string) => (
    <span
      role="img"
      aria-label={label}
      className="mx-0.5 inline-grid size-6 place-items-center rounded-md border border-border bg-muted align-[-6px] text-foreground"
    >
      <Icon size={15} aria-hidden />
    </span>
  );
  return {
    share: icon(Share, t.install.shareIcon),
    more: icon(Ellipsis, t.install.moreIcon),
    menu: icon(EllipsisVertical, t.install.menuIcon),
    samsungMenu: icon(Menu, t.install.menuIcon),
  };
}

function Steps({ kind }: { kind: InstallKind }) {
  const { t } = useLanguage();
  const icons = useIcons();
  const steps = stepList(t.install.steps, kind);
  return (
    <ol className="mt-4 flex flex-col gap-3">
      {steps.map((step, index) => (
        <li key={index} className="flex gap-3 text-base leading-relaxed">
          <span
            aria-hidden="true"
            className="grid size-7 shrink-0 place-items-center rounded-full bg-brand text-sm font-bold text-white"
          >
            {index + 1}
          </span>
          <span>
            {step.split(/(\{\w+\})/).map((part, i) => {
              const name = /^\{(\w+)\}$/.exec(part)?.[1];
              return <Fragment key={i}>{name && icons[name] ? icons[name] : part}</Fragment>;
            })}
          </span>
        </li>
      ))}
    </ol>
  );
}

function CopyLink() {
  const { t } = useLanguage();
  const [copied, setCopied] = useState(false);
  return (
    <Button
      variant="secondary"
      className="mt-4 w-full"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(window.location.origin + "/");
          setCopied(true);
        } catch {
          // No clipboard here: the address bar still has the link.
        }
      }}
    >
      {copied ? t.install.copied : t.install.copyLink}
    </Button>
  );
}
