import Link from "next/link";
import { BellOff, CalendarDays, Inbox, Megaphone, Settings } from "lucide-react";
import { requireAccess } from "@/lib/auth/account";
import { getServerTranslations } from "@/lib/i18n-server";
import { whenLabel, type NotificationType } from "@/lib/notifications/types";
import { cn } from "@/lib/utils";
import { frame, pageTitle, panel } from "@/components/alumni/parts";
import { EmptyState } from "@/components/EmptyState";
import { DeviceBanner } from "@/components/notifications/DeviceBanner";
import { SubmitButton } from "@/components/ui/submit-button";
import { markAllRead } from "./actions";

// Notifications (docs/design/notifications.md §2, ADR 0025): the person's own, newest first. The database keeps 90
// days; a row opens through /notifications/{id}, which marks it read.

const LIMIT = 100;

const ICONS: Partial<Record<NotificationType, typeof CalendarDays>> = {
  post_published: Megaphone,
  access_received: Inbox,
};

export default async function Notifications() {
  const { supabase, school } = await requireAccess("/notifications");
  const { locale, t: all } = await getServerTranslations();
  const t = all.notifications;
  const { data, error } = await supabase
    .from("notifications")
    .select("id, type, title, body, visible_at, read_at")
    .eq("institution_id", school.id)
    // Messages have their own unread count on the Messages button, not the bell (ADR 0026).
    .not("type", "in", "(message_received,message_request)")
    .order("visible_at", { ascending: false })
    .limit(LIMIT);
  if (error) throw new Error(`Could not load the notifications: ${error.message}`);
  const rows = data ?? [];
  const unread = rows.some((row) => !row.read_at);
  const now = new Date();

  return (
    <main className={cn(frame.stack, "max-w-[760px] pb-16")}>
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className={pageTitle}>{t.title}</h1>
        <div className="flex flex-wrap items-center gap-2">
          {unread && (
            <form action={markAllRead}>
              <SubmitButton variant="secondary" size="sm">
                {t.markAllRead}
              </SubmitButton>
            </form>
          )}
          <Link
            href="/notifications/settings"
            className="inline-flex min-h-9 items-center gap-1.5 rounded-md px-3 text-sm font-semibold text-primary hover:bg-muted focus-visible:outline-2 focus-visible:outline-brand"
          >
            <Settings size={16} aria-hidden />
            {t.settings}
          </Link>
        </div>
      </div>

      {/* This device not getting them: the fix, right where people come looking (notifications.md §2). */}
      <DeviceBanner institutionId={school.id} />

      {rows.length === 0 ? (
        <EmptyState icon={BellOff} title={t.title}>
          {t.empty}
        </EmptyState>
      ) : (
        <ul className={cn(panel, "divide-y overflow-hidden")} data-notifications="">
          {rows.map((row) => {
            const Icon = ICONS[row.type] ?? CalendarDays;
            const fresh = !row.read_at;
            return (
              <li key={row.id}>
                {/* A plain link: a prefetch must never mark it read. */}
                <a
                  href={`/notifications/${row.id}`}
                  className={cn(
                    "flex gap-3 px-4 py-3.5 hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand",
                    fresh && "bg-info-soft/50",
                  )}
                >
                  <span
                    aria-hidden="true"
                    className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-full bg-muted text-brand"
                  >
                    <Icon size={18} />
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={cn("block leading-snug", fresh ? "font-bold" : "font-medium")}>
                      {fresh && <span className="sr-only">{t.unread}: </span>}
                      {row.title}
                    </span>
                    {row.body && (
                      <span className="mt-0.5 block text-sm text-muted-foreground">{row.body}</span>
                    )}
                    <span className="mt-1 block text-xs text-muted-foreground">
                      {whenLabel(new Date(row.visible_at), now, locale, t)}
                    </span>
                  </span>
                  {fresh && (
                    <span
                      aria-hidden="true"
                      className="mt-2 size-2.5 shrink-0 rounded-full bg-primary"
                    />
                  )}
                </a>
              </li>
            );
          })}
        </ul>
      )}
    </main>
  );
}
