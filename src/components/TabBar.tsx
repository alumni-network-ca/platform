"use client";

import Link from "next/link";
import { CircleUser, House, Newspaper, School, Shield, Users, type LucideIcon } from "lucide-react";
import type { NavTab } from "@/lib/auth/nav";
import { cn } from "@/lib/utils";
import { LinkPending } from "./LinkPending";

const ICONS: Record<NavTab["icon"], LucideIcon> = {
  home: House,
  directory: Users,
  posts: Newspaper,
  school: School,
  admin: Shield,
  me: CircleUser,
};

/**
 * The floating tab bar alumni and school staff get on phones (docs/design/nav-bar.md §2a). It is the "Main" navigation there: the
 * top bar's links are hidden at the same width, so only one of the two is ever shown. Tabs have fixed widths (the
 * current one wider, with its label) so the pill never resizes; one brand-coloured indicator slides between them.
 */
export function TabBar({
  tabs,
  current,
  label,
}: {
  tabs: NavTab[];
  current: string | null;
  label: string;
}) {
  const index = tabs.findIndex((tab) => tab.key === current);
  return (
    <nav
      aria-label={label}
      data-tab-bar=""
      // --tab-w: the current tab's width, the room the pill has left on this screen (16px from each edge).
      style={
        {
          "--tabs": tabs.length,
          "--tab-i": Math.max(index, 0),
        } as React.CSSProperties
      }
      className="tab-bar fixed inset-x-0 z-[90] mx-auto hidden h-14 w-fit gap-1 rounded-full bg-white/88 p-1.5 shadow-[0_0_0_1px_var(--line),0_8px_24px_rgba(11,33,89,0.14)] backdrop-blur-[20px] max-[720px]:flex motion-safe:animate-tab-bar-in"
    >
      <span
        aria-hidden="true"
        className={cn(
          "absolute top-1.5 left-1.5 h-11 w-(--tab-w) translate-x-[calc(var(--tab-i)*52px)] rounded-full bg-brand transition-[translate,opacity] duration-[380ms] ease-[cubic-bezier(0.34,1.4,0.64,1)]",
          index < 0 && "opacity-0",
        )}
      />
      {tabs.map((tab) => {
        const Icon = ICONS[tab.icon];
        const on = tab.key === current;
        return (
          <Link
            key={tab.key}
            href={tab.href}
            // The whole page, data included, is fetched ahead (next.config.ts staleTimes), so a tab opens at once.
            prefetch
            aria-label={tab.badge ? `${tab.label} (${tab.badge.label})` : tab.label}
            aria-current={on ? "page" : undefined}
            className={cn(
              "group relative z-[1] flex h-11 shrink-0 items-center justify-center overflow-hidden rounded-full text-muted-foreground transition-[width,color,scale] duration-300 ease-out outline-none focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand active:scale-[0.92]",
              on ? "w-(--tab-w) px-2.5 text-white" : "w-12 hover:bg-brand/6 hover:text-foreground",
            )}
          >
            <span className="relative shrink-0">
              <Icon aria-hidden size={22} strokeWidth={2} />
              {tab.badge && (
                // The count of what waits (e.g. sign-ups to review), on the icon like an app badge.
                <span
                  aria-hidden="true"
                  className="absolute -top-1.5 -right-2 min-w-4 rounded-full bg-primary px-1 text-center text-[10px] leading-4 font-extrabold text-white tabular-nums ring-2 ring-white"
                >
                  {tab.badge.count}
                </span>
              )}
            </span>
            <span
              className={cn(
                "truncate text-sm font-bold transition-[max-width,margin,opacity] duration-300 ease-out",
                on ? "ml-2 max-w-24 opacity-100 delay-[0ms,0ms,80ms]" : "ml-0 max-w-0 opacity-0",
              )}
            >
              {tab.short}
            </span>
            <LinkPending />
          </Link>
        );
      })}
    </nav>
  );
}
