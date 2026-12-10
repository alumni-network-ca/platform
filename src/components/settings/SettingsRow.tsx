import Link from "next/link";
import { ChevronRight, type LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { cn } from "@/lib/utils";

// One row of the settings page (docs/design/settings.md): icon tile, label, a hint or the current value, and a
// chevron. Links open the existing settings screens; the language row is a button (LanguageRow).

export const settingsRow = cn(
  "flex min-h-15 w-full items-center gap-3.5 px-4 py-3 text-left transition-colors",
  "hover:bg-accent focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-ring",
);

export function RowBody({
  icon: Icon,
  label,
  hint,
  end,
  danger,
}: {
  icon: LucideIcon;
  label: string;
  hint?: ReactNode;
  end?: ReactNode;
  danger?: boolean;
}) {
  return (
    <>
      <span
        aria-hidden
        className={cn(
          "flex size-9 shrink-0 items-center justify-center rounded-[10px]",
          danger ? "bg-destructive-soft text-destructive" : "bg-primary-soft text-primary",
        )}
      >
        <Icon size={19} />
      </span>
      <span className="flex min-w-0 flex-1 flex-col">
        <span className={cn("text-md font-semibold", danger && "text-destructive")}>{label}</span>
        {hint && <span className="truncate text-sm text-muted-foreground">{hint}</span>}
      </span>
      {end}
    </>
  );
}

export function SettingsLink({
  href,
  chip,
  ...body
}: Parameters<typeof RowBody>[0] & { href: string; chip?: ReactNode }) {
  return (
    <Link href={href} className={settingsRow}>
      <RowBody
        {...body}
        end={
          <>
            {chip}
            <ChevronRight size={18} aria-hidden className="shrink-0 text-muted-foreground" />
          </>
        }
      />
    </Link>
  );
}

/** A titled card of rows. */
export function SettingsGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-2">
      <h2 className="px-1 text-xs font-extrabold tracking-wide text-muted-foreground uppercase">
        {title}
      </h2>
      <ul className="divide-y overflow-hidden rounded-lg border bg-card">{children}</ul>
    </section>
  );
}
