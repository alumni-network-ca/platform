"use client";

import {
  useCallback,
  useEffect,
  useId,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { menuItem, menuPanel } from "@/components/ui/menu";
import { cn } from "@/lib/utils";

export type MenuAction = { key: string; label: string; danger?: boolean; onSelect: () => void };

/**
 * A small WAI-ARIA menu button for the messages screens: the conversation's "⋯" and each message's options.
 * Arrow keys move between items, Escape closes and returns focus to the button, a click outside closes.
 */
export function ActionsMenu({
  label,
  icon,
  actions,
  align = "end",
  className,
  buttonClassName,
  open: controlled,
  onOpenChange,
}: {
  label: string;
  icon: ReactNode;
  actions: MenuAction[];
  align?: "start" | "end";
  className?: string;
  buttonClassName?: string;
  /** Opened from outside too (a long press on a message bubble); the button still toggles it. */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}) {
  const [own, setOwn] = useState(false);
  const open = controlled ?? own;
  const changed = useRef(onOpenChange);
  useEffect(() => {
    changed.current = onOpenChange;
  });
  const setOpen = useCallback((next: boolean) => {
    setOwn(next);
    changed.current?.(next);
  }, []);
  const button = useRef<HTMLButtonElement>(null);
  const panel = useRef<HTMLDivElement>(null);
  const id = useId();

  useEffect(() => {
    if (!open) return;
    panel.current?.querySelector<HTMLElement>("[role=menuitem]")?.focus();
    const close = (event: PointerEvent) => {
      if (
        !panel.current?.contains(event.target as Node) &&
        !button.current?.contains(event.target as Node)
      )
        setOpen(false);
    };
    document.addEventListener("pointerdown", close);
    return () => document.removeEventListener("pointerdown", close);
  }, [open, setOpen]);

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const items = [...(panel.current?.querySelectorAll<HTMLElement>("[role=menuitem]") ?? [])];
    const index = items.indexOf(document.activeElement as HTMLElement);
    if (event.key === "Escape" || event.key === "Tab") {
      setOpen(false);
      if (event.key === "Escape") button.current?.focus();
    } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
      event.preventDefault();
      const next = (index + (event.key === "ArrowDown" ? 1 : -1) + items.length) % items.length;
      items[next]?.focus();
    } else if (event.key === "Home" || event.key === "End") {
      event.preventDefault();
      items[event.key === "Home" ? 0 : items.length - 1]?.focus();
    }
  };

  return (
    <div className={cn("relative", className)}>
      <button
        ref={button}
        type="button"
        aria-label={label}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-controls={open ? id : undefined}
        onClick={() => setOpen(!open)}
        className={cn(
          "grid size-10 place-items-center rounded-full text-muted-foreground hover:bg-muted hover:text-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-brand",
          buttonClassName,
        )}
      >
        {icon}
      </button>
      {open && (
        <div
          ref={panel}
          id={id}
          role="menu"
          aria-label={label}
          onKeyDown={onKeyDown}
          className={cn(
            menuPanel,
            "absolute top-full z-40 mt-1 min-w-[220px]",
            align === "end" ? "right-0" : "left-0",
          )}
        >
          {actions.map((action) => (
            <button
              key={action.key}
              type="button"
              role="menuitem"
              tabIndex={-1}
              className={menuItem({ tone: action.danger ? "danger" : "default" })}
              onClick={() => {
                setOpen(false);
                action.onSelect();
              }}
            >
              {action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
