"use client";

import { cn } from "@/lib/utils";

/**
 * An on/off switch. On an iPhone it is the system's own switch: `<input type="checkbox" switch>` (Safari 17.4+),
 * in the school's colour; other browsers draw a look-alike (globals.css, `.switch`). It is a real checkbox with
 * the switch role, so a tap, Space and screen readers all work as on any form control. Named by `label`.
 */
export function Switch({
  on,
  label,
  onChange,
  className,
}: {
  on: boolean;
  label: string;
  onChange: (on: boolean) => void;
  className?: string;
}) {
  return (
    <input
      type="checkbox"
      role="switch"
      // React has no type for it yet; an empty attribute turns the native switch on.
      {...{ switch: "" }}
      checked={on}
      aria-label={label}
      onChange={(event) => onChange(event.target.checked)}
      className={cn("switch", className)}
    />
  );
}
