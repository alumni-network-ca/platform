"use client";

import { useEffect, useId, useState, type ReactNode } from "react";
import { ChevronDown } from "lucide-react";
import { cn } from "@/lib/utils";

/** The phone layout (matches the max-[720px] classes below). */
const PHONE = "(max-width: 720px)";

/**
 * A titled group that folds away: closed on phones, where it would crowd the screen, open on larger screens.
 * Until the page is interactive CSS picks the state from the screen width, so nothing flashes; after that the
 * button decides. The title is a real button with aria-expanded, so screen readers hear the state.
 */
export function Collapsible({
  title,
  count,
  children,
}: {
  title: string;
  /** Shown after the title, e.g. how many chips are inside. */
  count?: number;
  children: ReactNode;
}) {
  const id = useId();
  // null until hydrated: the CSS default (by width) applies.
  const [open, setOpen] = useState<boolean | null>(null);

  useEffect(() => {
    // The same default the CSS drew, now in state so aria-expanded is right.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading the screen width needs the browser.
    setOpen(!window.matchMedia(PHONE).matches);
  }, []);

  return (
    <div className="flex flex-col gap-2.5">
      <button
        type="button"
        aria-expanded={open ?? undefined}
        aria-controls={id}
        onClick={() => setOpen((current) => !(current ?? !window.matchMedia(PHONE).matches))}
        className="group inline-flex items-center gap-1.5 self-start rounded-sm text-sm font-semibold text-subtle-foreground outline-none hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/45"
      >
        <span>
          {title}
          {count !== undefined && <span className="tabular-nums"> ({count})</span>}
        </span>
        <ChevronDown
          aria-hidden
          size={16}
          strokeWidth={2.4}
          className={cn(
            "transition-transform duration-200 motion-reduce:transition-none",
            open === null ? "max-[720px]:-rotate-90" : !open && "-rotate-90",
          )}
        />
      </button>
      <div id={id} className={cn(open === null ? "max-[720px]:hidden" : !open && "hidden")}>
        {children}
      </div>
    </div>
  );
}
