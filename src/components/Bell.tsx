"use client";

import Link from "next/link";
import { Bell as BellIcon } from "lucide-react";
import type { NavModel } from "@/lib/auth/nav";
import { cn } from "@/lib/utils";
import { LinkPending } from "./LinkPending";
import { onBar } from "./navStyles";

/** The notifications bell in the top bar, for members (docs/design/notifications.md §1). */
export function Bell({ bell, current }: { bell: NonNullable<NavModel["bell"]>; current: boolean }) {
  return (
    <Link
      href={bell.href}
      aria-label={bell.label}
      aria-current={current ? "page" : undefined}
      data-bell=""
      className={cn(
        "relative grid size-10 shrink-0 place-items-center rounded-full text-on-brand-soft hover:bg-white/8 hover:text-white aria-[current=page]:bg-white/12 aria-[current=page]:text-white",
        onBar,
      )}
    >
      <BellIcon size={20} strokeWidth={2.1} aria-hidden />
      {bell.unread > 0 && (
        <span
          aria-hidden="true"
          className="absolute -top-0.5 -right-0.5 min-w-[18px] rounded-full bg-on-brand-accent px-1 py-px text-center text-[10px] leading-[14px] font-extrabold text-foreground tabular-nums"
        >
          {bell.unread > 9 ? "9+" : bell.unread}
        </span>
      )}
      <LinkPending />
    </Link>
  );
}
