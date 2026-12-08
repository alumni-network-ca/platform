"use client";

import Image from "next/image";
import Link from "next/link";
import { useRef } from "react";
import { usePathname, useRouter } from "next/navigation";
import landing from "@/app/site/landing.module.css";
import type { NavLink, NavModel } from "@/lib/auth/nav";
import { AccountMenu } from "./AccountMenu";
import { useLanguage } from "./LanguageProvider";
import { Shield } from "lucide-react";
import { cn } from "@/lib/utils";
import { onBar } from "./navStyles";
import { LinkPending } from "./LinkPending";
import { openInstallGuide, useInstall } from "@/lib/pwa/install-client";
import { InstallPrompt } from "./InstallPrompt";
import { AlertsPrompt } from "./AlertsPrompt";
import { Bell } from "./Bell";
import { signOutHere } from "@/lib/notifications/device";
import { TabBar } from "./TabBar";
import { useHideOnScroll } from "./useHideOnScroll";
import { useAppBadge } from "./useAppBadge";

/** The link for the current page: the one whose activeOn path matches most closely. */
function currentLink(links: NavLink[], pathname: string) {
  let current: string | null = null;
  let length = -1;
  for (const link of links)
    for (const path of link.activeOn)
      if ((pathname === path || pathname.startsWith(`${path}/`)) && path.length > length) {
        current = link.key;
        length = path.length;
      }
  return current;
}

const PILL = {
  reviewer: "border border-on-brand-pill-line text-on-brand-pill",
  school_admin: "bg-pink text-foreground",
  platform_admin: "bg-platform-pill text-white",
} as const;

const navLink = cn(
  "relative flex items-center gap-2 rounded-full px-3.5 py-[9px] font-medium text-on-brand-soft hover:bg-white/8 hover:text-white aria-[current=page]:bg-white/12 aria-[current=page]:font-bold aria-[current=page]:text-white",
  onBar,
);

/** Draws the bar that components/Nav.tsx computed on the server (docs/design/nav-bar.md). */
export function NavBar({
  model,
  platformLandingLabel,
}: {
  model: NavModel;
  platformLandingLabel?: string;
}) {
  const pathname = usePathname();
  const barRef = useRef<HTMLElement>(null);
  const router = useRouter();
  const { setLocale } = useLanguage();
  const current = currentLink(model.links, pathname);
  const { brand, pill } = model;
  useAppBadge(
    model.bell || model.messages ? (model.bell?.unread ?? 0) + (model.messages?.unread ?? 0) : null,
  );
  // Alumni and school staff get a one-row top bar on phones, and the floating tab bar when there are at least two
  // places to switch between (nav-bar.md §2a). A lone tab (staff who can't use the directory) isn't worth a bar:
  // the logo already leads to it.
  const oneRow = model.tabs.length > 0;
  const tabbed = model.tabs.length > 1;
  // "Install the app" only where this device can install it (docs/design/install-app.md).
  const install = useInstall();
  const member =
    model.role === "alumnus" || model.role === "reviewer" || model.role === "school_admin";
  const account = model.account && {
    ...model.account,
    sections: model.account.sections.map((section) => ({
      ...section,
      items: section.items.filter(
        (item) => item.action !== "install" || (install && install.kind !== "none"),
      ),
    })),
  };
  const landingTagline =
    pathname === "/" || pathname === "/site" ? platformLandingLabel : undefined;

  function switchLanguage() {
    setLocale(model.language.switchTo);
    // Server pages, this bar included, read the language cookie.
    router.refresh();
  }

  async function signOut() {
    // Ends this address's session only: other schools and devices stay signed in (DEC-13). This device stops
    // getting this person's notifications first (ADR 0025).
    await signOutHere(model.signOutTo);
  }

  // On phones a multi-row bar tucks away on scroll down and returns on scroll up. The alumni one-row bar stays put,
  // like an app's title bar: tucked away in the installed iPhone app it left a status-bar-tall strip that read as
  // a bar stuck halfway (nav-bar.md §2). The landing bar isn't sticky there.
  const hidden = useHideOnScroll(barRef, !landingTagline && !oneRow, pathname);

  return (
    <>
      <header
        ref={barRef}
        data-top-bar=""
        data-hidden={hidden}
        className={cn(
          // Safe areas: the installed app runs under the status bar and beside the notch (viewport-fit=cover). Tucked
          // away, the bar leaves its status-bar strip in place, so the page never scrolls under the clock.
          "sticky top-0 z-[100] flex min-h-[66px] flex-wrap items-center justify-between gap-4 pt-[max(12px,env(safe-area-inset-top))] pr-[max(32px,env(safe-area-inset-right))] pb-3 pl-[max(32px,env(safe-area-inset-left))] text-white shadow-[0_8px_24px_rgba(5,18,49,0.12)] transition-transform duration-200 ease-out max-[720px]:pr-[max(16px,env(safe-area-inset-right))] max-[720px]:pl-[max(16px,env(safe-area-inset-left))] max-[720px]:data-[hidden=true]:translate-y-[calc(-100%+env(safe-area-inset-top))] max-[720px]:data-[hidden=true]:shadow-none",
          // Pulling the page down past the top (iOS rubber-band) shows what lies above the bar: a screen-tall block
          // of the bar's own colour, so the bar looks stretched instead of opening a white gap. Safari tabs draw it;
          // the installed iPhone app paints the page's background colour there instead (AppViewport handles that).
          "before:pointer-events-none before:absolute before:inset-x-0 before:bottom-full before:h-screen before:bg-inherit before:content-['']",
          oneRow &&
            "max-[720px]:min-h-0 max-[720px]:flex-nowrap max-[720px]:gap-3 max-[720px]:pb-2",
          model.theme === "platform" ? "bg-platform" : "bg-brand",
          landingTagline && landing.platformHeader,
        )}
      >
        {/* The visible text is the accessible name (axe label-content-name-mismatch); the logo is decorative. */}
        <Link
          className={cn(
            "flex items-center gap-[11px] rounded-md text-white",
            oneRow && "max-[720px]:min-w-0 max-[720px]:gap-2.5",
            onBar,
          )}
          href={landingTagline ? "/" : brand.href}
        >
          {brand.logo ? (
            <Image
              src={brand.logo}
              alt=""
              width={42}
              height={42}
              className={cn(
                "size-[42px] shrink-0 rounded-lg bg-white object-contain p-1",
                oneRow && "max-[720px]:size-9",
              )}
              priority
            />
          ) : (
            !landingTagline && (
              <span
                className={cn(
                  "grid size-[42px] shrink-0 place-items-center rounded-lg p-1 text-[13px] font-extrabold tracking-[0.04em]",
                  model.theme === "platform"
                    ? "bg-platform-mark text-white"
                    : "bg-white text-foreground",
                )}
                aria-hidden="true"
              >
                {brand.monogram}
              </span>
            )
          )}
          <span className={cn("flex flex-col gap-[3px]", oneRow && "max-[720px]:min-w-0")}>
            <span
              className={cn(
                "text-base leading-tight font-bold",
                oneRow && "max-[720px]:truncate max-[720px]:text-[15px]",
              )}
            >
              {brand.name}
            </span>
            <span
              className={cn(
                "text-[11px] leading-none tracking-[0.1em] text-on-brand-muted uppercase",
                oneRow && "max-[720px]:hidden",
              )}
            >
              {landingTagline ?? brand.tagline}
            </span>
          </span>
        </Link>

        {model.links.length > 0 && (
          <nav
            className={cn(
              "flex flex-wrap gap-1 text-base max-[720px]:order-3 max-[720px]:w-full",
              oneRow && "max-[720px]:hidden",
            )}
            aria-label={model.label}
          >
            {model.links.map((link) => {
              const content = (
                <>
                  {link.label}
                  {link.badge && (
                    <>
                      <span
                        className="min-w-5 rounded-full bg-on-brand-accent px-1.5 py-px text-center text-[11px] font-extrabold text-foreground tabular-nums"
                        aria-hidden="true"
                      >
                        {link.badge.count}
                      </span>
                      <span className="sr-only"> ({link.badge.label})</span>
                    </>
                  )}
                </>
              );
              const ariaCurrent = link.key === current ? "page" : undefined;
              return link.href.startsWith("/") ? (
                <Link
                  key={link.key}
                  className={navLink}
                  href={link.href}
                  // As the tab bar: the whole page is fetched ahead, so it opens at once.
                  prefetch
                  aria-current={ariaCurrent}
                >
                  {content}
                  <LinkPending />
                </Link>
              ) : (
                <a key={link.key} className={navLink} href={link.href} aria-current={ariaCurrent}>
                  {content}
                </a>
              );
            })}
          </nav>
        )}

        <div className="flex shrink-0 items-center gap-2.5 max-[800px]:ml-auto">
          {model.account ? (
            <>
              {pill && (
                <span
                  title={pill.label}
                  className={cn(
                    "inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-extrabold tracking-[0.02em] whitespace-nowrap",
                    PILL[pill.role],
                    // On a phone's one-row bar, just the shield: the role's name stays for screen readers.
                    oneRow && "max-[720px]:size-8 max-[720px]:justify-center max-[720px]:p-0",
                  )}
                >
                  <Shield aria-hidden size={13} strokeWidth={2.4} className="shrink-0" />
                  <span className={cn(oneRow && "max-[720px]:sr-only")}>{pill.label}</span>
                </span>
              )}
              {model.messages && (
                <Bell
                  kind="messages"
                  bell={model.messages}
                  current={pathname === "/messages" || pathname.startsWith("/messages/")}
                />
              )}
              {model.bell && (
                <Bell bell={model.bell} current={pathname.startsWith("/notifications")} />
              )}
              <AccountMenu
                account={account!}
                platform={model.theme === "platform"}
                onAction={(action) =>
                  action === "signOut"
                    ? signOut()
                    : action === "install"
                      ? openInstallGuide()
                      : switchLanguage()
                }
              />
            </>
          ) : (
            <>
              <button
                type="button"
                className={cn(
                  "cursor-pointer rounded-full border-0 bg-transparent px-3 py-2 text-base text-on-brand-soft hover:text-white",
                  onBar,
                )}
                lang={model.language.switchTo}
                onClick={switchLanguage}
              >
                {model.language.code}
                <span className="sr-only"> · {model.language.name}</span>
              </button>
              {!landingTagline && model.signIn && (
                <Link
                  className={cn(
                    "rounded-md border border-on-brand-line px-4 py-[9px] text-base font-bold text-white hover:bg-white/8",
                    onBar,
                  )}
                  href={model.signIn.href}
                >
                  {model.signIn.label}
                </Link>
              )}
              {model.join && (
                <Link
                  className="rounded-md bg-primary px-[17px] py-2.5 text-base font-bold whitespace-nowrap text-white outline-none hover:bg-primary-hover focus-visible:outline-2 focus-visible:outline-offset-3 focus-visible:outline-white"
                  href={model.join.href}
                >
                  {model.join.label}
                </Link>
              )}
            </>
          )}
        </div>
      </header>
      {/* Everyone on a phone, signed in or not, except in the platform console (install-app.md §2). */}
      {model.role !== "platform_admin" && <InstallPrompt />}
      {member && <AlertsPrompt messages={!!model.messages} />}
      {tabbed && (
        <TabBar tabs={model.tabs} current={currentLink(model.tabs, pathname)} label={model.label} />
      )}
    </>
  );
}
