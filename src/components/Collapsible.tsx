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
 *
 * Opening and closing animate (globals.css, `.collapsible`): the height eases open, and a list's items rise in
 * one after the other (give each `style={{ "--i": index }}`). A closed group is `inert` and `invisible`, so it
 * can't be focused or heard. With reduced motion it simply shows and hides.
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
  // Items rise in only after a tap, never on page load.
  const [tapped, setTapped] = useState(false);

  useEffect(() => {
    // The same default the CSS drew, now in state so aria-expanded is right.
    // eslint-disable-next-line react-hooks/set-state-in-effect -- reading the screen width needs the browser.
    setOpen(!window.matchMedia(PHONE).matches);
  }, []);

  return (
    <div className="flex flex-col">
      <button
        type="button"
        aria-expanded={open ?? undefined}
        aria-controls={id}
        onClick={() => {
          setTapped(true);
          setOpen((current) => !(current ?? !window.matchMedia(PHONE).matches));
        }}
        className="group inline-flex items-center gap-1.5 self-start rounded-sm text-sm font-semibold text-subtle-foreground outline-none transition-transform hover:text-foreground focus-visible:ring-[3px] focus-visible:ring-ring/45 active:scale-[0.97]"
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
            "collapsible-chevron",
            open === null ? "max-[720px]:-rotate-90" : !open && "-rotate-90",
          )}
        />
      </button>
      <div
        id={id}
        inert={open === false}
        data-state={open === null ? undefined : open ? "open" : "closed"}
        data-tapped={tapped || undefined}
        className={cn(
          "collapsible grid",
          open === null
            ? "grid-rows-[1fr] max-[720px]:invisible max-[720px]:grid-rows-[0fr] max-[720px]:opacity-0"
            : open
              ? "grid-rows-[1fr]"
              : "invisible grid-rows-[0fr] opacity-0",
        )}
      >
        {/* The negative margin keeps the chips' focus rings from being clipped. */}
        <div className="-mx-1 -mb-1 min-h-0 overflow-hidden px-1 pb-1">
          <div className="pt-2.5">{children}</div>
        </div>
      </div>
    </div>
  );
}
