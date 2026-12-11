import Link from "next/link";
import { Check, ChevronRight } from "lucide-react";
import { requireStaff } from "@/lib/auth/staff";
import { adminCopy, read, type Search } from "@/lib/admin/data";
import { describeAudit } from "@/lib/admin/audit";
import { periodSince } from "@/lib/admin/period";
import { format } from "@/lib/i18n";
import { schoolConfig } from "@/lib/tenant/config";
import { getOrigin } from "@/lib/tenant/server";
import { schoolUrl } from "@/lib/tenant/address";
import { SCHOOL_TIME_ZONE } from "@/lib/posts/posts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { ForwardArrow } from "@/components/icons";
import { CopyLink } from "@/components/admin/CopyLink";
import { cn } from "@/lib/utils";
import { ui } from "@/components/admin/parts";

// A1.1 Dashboard, redesigned on 2026-12-10 (docs/design/alumni-full-flow/AdmDashboard.dc.html): what needs the
// staff member now, the sign-up journey for the chosen period, recent activity and shortcuts. Every figure comes
// from a read the role is already allowed (ADR 0005); a section whose permission is missing is left out.

const PERIODS = ["30d", "year", "all"] as const;
type Period = (typeof PERIODS)[number];
const DAY = 86400000;

export default async function Dashboard({ searchParams }: { searchParams: Search }) {
  const { supabase, school, user, role, can } = await requireStaff("/admin", "metrics.read");
  const { t, locale } = await adminCopy();
  const params = await searchParams;
  const period: Period = PERIODS.includes(params.period as Period)
    ? (params.period as Period)
    : "30d";
  // Request-time server rendering: metrics and queue age use the time of this request.
  const now = new Date();
  const config = await schoolConfig(school.id);
  const moderates = !!config.messages?.enabled && can("messages.moderate");

  const [metrics, activity, people, profileResult, requestResult, oldest, events, reports, origin] =
    await Promise.all([
      read(
        supabase.rpc("admin_dashboard", { p_inst: school.id, p_since: periodSince(period, now) }),
      ),
      read(
        supabase
          .from("audit_log")
          .select("*")
          .eq("institution_id", school.id)
          .order("created_at", { ascending: false })
          .order("id", { ascending: false })
          .limit(5),
      ),
      read(supabase.rpc("audit_people", { p_inst: school.id })),
      supabase
        .from("alumni_profiles")
        .select("first_name,preferred_name")
        .eq("institution_id", school.id)
        .eq("user_id", user.id)
        .neq("status", "deleted")
        .maybeSingle(),
      supabase
        .from("access_requests")
        .select("first_name")
        .eq("institution_id", school.id)
        .eq("user_id", user.id)
        .order("created_at", { ascending: false })
        .limit(1)
        .maybeSingle(),
      can("requests.read")
        ? read(
            supabase
              .from("access_requests")
              .select("id,first_name,last_name,grad_year,created_at")
              .eq("institution_id", school.id)
              .eq("status", "pending")
              .order("created_at")
              .order("id")
              .limit(3),
          )
        : [],
      can("posts.manage")
        ? supabase
            .from("events")
            .select("title", { count: "exact" })
            .eq("institution_id", school.id)
            .eq("status", "pending")
            .order("submitted_at")
            .limit(1)
        : null,
      moderates ? read(supabase.rpc("message_reports_queue", { p_inst: school.id })) : [],
      getOrigin(),
    ]);
  if (profileResult.error || requestResult.error || events?.error)
    throw new Error(
      profileResult.error?.message || requestResult.error?.message || events?.error?.message,
    );
  const matches = oldest.length
    ? await read(supabase.rpc("access_request_matches", { p_requests: oldest.map((r) => r.id) }))
    : [];

  const metadataName = user.user_metadata?.first_name;
  const name =
    profileResult.data?.preferred_name ||
    profileResult.data?.first_name ||
    requestResult.data?.first_name ||
    (typeof metadataName === "string" ? metadataName.trim() : "");
  const today = new Intl.DateTimeFormat(locale === "fr" ? "fr-CA" : "en-CA", {
    weekday: "long",
    month: "long",
    day: "numeric",
    timeZone: SCHOOL_TIME_ZONE,
  }).format(now);
  const daysSince = (date: string) =>
    Math.max(0, Math.floor((now.getTime() - Date.parse(date)) / DAY));
  const waited = (days: number) =>
    days === 0 ? t.waitedToday : days === 1 ? t.waitedOne : format(t.waitedDays, { days });

  // A6.6: once, right after accepting a staff invitation (the accept redirect carries ?welcome=1).
  type Start = { href: string; title: string; help: string };
  const starts: (Start | false)[] = [
    can("requests.read") && {
      href: "/admin/approvals",
      title: t.welcomeApprovals,
      help: t.welcomeApprovalsHelp,
    },
    can("records.read") && {
      href: "/admin/alumni",
      title: t.welcomeAlumni,
      help: t.welcomeAlumniHelp,
    },
    can("audit.read") && { href: "/admin/audit", title: t.welcomeAudit, help: t.welcomeAuditHelp },
  ];
  const welcomeStarts = starts.filter((start): start is Start => !!start);

  const pending = metrics.pending;
  const oldestDays = metrics.oldest_pending_at ? daysSince(metrics.oldest_pending_at) : 0;

  type Waiting = { href: string; count: number; label: string; note: string; tone: string };
  const eventCount = events?.count ?? 0;
  const waiting: (Waiting | false)[] = [
    metrics.needs_info > 0 && {
      href: "/admin/approvals?tab=needs_info",
      count: metrics.needs_info,
      label: t.needs_info,
      note: t.needsInfoNote,
      tone: "bg-warning-soft text-warning",
    },
    reports.length > 0 && {
      href: "/admin/messages/reports",
      count: reports.length,
      label: t.messageReports,
      note: t.reportsNote,
      tone: "bg-destructive-soft text-destructive",
    },
    eventCount > 0 && {
      href: "/admin/posts?kind=review",
      count: eventCount,
      label: eventCount === 1 ? t.eventToReview : t.eventsToReview,
      note: events?.data?.[0]?.title ?? "",
      tone: "bg-info-soft text-info",
    },
  ];
  const waitingRows = waiting.filter((w): w is Waiting => !!w);

  const periodLabel = { "30d": t.period30, year: t.periodYear, all: t.periodAll }[period];
  const periodLower = { "30d": t.period30Lower, year: t.periodYearLower, all: t.periodAllLower }[
    period
  ];
  const journey = [
    {
      href: "/admin/approvals",
      value: pending,
      label: t.pending,
      note: t.pendingNote,
      scope: t.now,
      bar: "bg-primary",
    },
    {
      href: "/admin/approvals?tab=needs_info",
      value: metrics.needs_info,
      label: t.needs_info,
      note: t.needsInfoStepNote,
      scope: t.now,
      bar: "bg-warning",
    },
    {
      href: "/admin/alumni?state=onboarding",
      value: metrics.approved_not_published,
      label: t.approved_not_published,
      note: t.notPublishedNote,
      scope: periodLabel,
      bar: "bg-subtle-foreground",
    },
    {
      href: "/admin/alumni?state=published",
      value: metrics.published,
      label: t.published,
      note: t.publishedNote,
      scope: periodLabel,
      bar: "bg-brand",
    },
  ];
  const largest = Math.max(1, ...journey.map((j) => j.value));
  const notPublished = metrics.approved_not_published;

  type Shortcut = { href: string; label: string };
  const shortcuts: Shortcut[] = (
    [
      can("records.read") && { href: "/admin/alumni", label: t.welcomeAlumni },
      can("posts.manage") && { href: "/admin/posts", label: t.writePost },
      can("staff.manage") && { href: "/admin/staff/invite", label: t.inviteStaff },
      !can("staff.manage") &&
        can("requests.read") && { href: "/admin/approvals?tab=decided", label: t.approvalHistory },
    ] as (Shortcut | false)[]
  ).filter((s): s is Shortcut => !!s);
  const joinUrl = schoolUrl(origin, school.slug, "/join");
  const joinLabel = new URL(joinUrl).host + new URL(joinUrl).pathname;

  return (
    <>
      <div className={ui.shellTitle}>
        <div className="flex flex-col-reverse">
          <h1>{name ? format(t.greetingName, { name }) : t.greeting}</h1>
          <p className="mt-0! mb-1 text-sm! font-semibold text-muted-foreground!">
            {format(t.dashDate, { school: school.name, date: today })}
          </p>
        </div>
        <nav className={ui.periodGroup} aria-label={t.period}>
          {PERIODS.map((p) => (
            <Link
              key={p}
              href={p === "30d" ? "/admin" : "/admin?period=" + p}
              aria-current={p === period ? "page" : undefined}
              className={ui.periodLink}
              scroll={false}
            >
              {{ "30d": t.period30, year: t.periodYear, all: t.periodAll }[p]}
            </Link>
          ))}
        </nav>
      </div>

      {params.welcome === "1" && (
        <section className={ui.welcomeBanner} aria-labelledby="welcome-title">
          <div className={ui.welcomeHead}>
            <div>
              <h2 id="welcome-title">
                {name ? format(t.welcomeTitle, { name }) : t.welcomeTitleNoName}
              </h2>
              <p>
                {format(t.welcomeLead, {
                  role: role === "reviewer" ? t.welcomeReviewer : t.welcomeSchoolAdmin,
                  school: school.name,
                })}
              </p>
            </div>
            <Button asChild variant="secondary" size="sm">
              <Link href="/admin">{t.dismiss}</Link>
            </Button>
          </div>
          <div className={ui.welcomeCards}>
            {welcomeStarts.map((start) => (
              <Link key={start.href} href={start.href} className={ui.welcomeCard}>
                <strong>{start.title}</strong>
                <span>{start.help}</span>
              </Link>
            ))}
          </div>
        </section>
      )}

      <div className={ui.dashRow}>
        {pending > 0 ? (
          <section className={cn(ui.queuePanel, ui.dashWide)} aria-labelledby="queue-title">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex flex-col gap-1.5">
                <span className={ui.queueEyebrow}>{t.needsYou}</span>
                <h2 id="queue-title">
                  {pending === 1 ? t.queueTitleOne : format(t.queueTitle, { count: pending })}
                </h2>
                <p className="text-on-brand-soft">
                  {oldestDays === 0
                    ? t.queueLeadToday
                    : oldestDays === 1
                      ? t.queueLeadOne
                      : format(t.queueLead, { days: oldestDays })}
                </p>
              </div>
              {can("requests.read") && (
                <Button asChild variant="inverse">
                  <Link href="/admin/approvals">
                    {t.openQueue}
                    <ForwardArrow />
                  </Link>
                </Button>
              )}
            </div>
            {oldest.length > 0 && (
              <div className="flex flex-col border-t border-on-brand-line">
                <span className="pt-3 pb-1.5 text-xs font-semibold text-on-brand-muted">
                  {t.waitingLongest}
                </span>
                {oldest.map((r) => {
                  const match = matches.find((m) => m.request_id === r.id);
                  const days = daysSince(r.created_at);
                  return (
                    <Link key={r.id} href={"/admin/approvals/" + r.id} className={ui.queueRow}>
                      <span className={cn(ui.initials, "bg-on-brand-pill")} aria-hidden>
                        {initials(r.first_name + " " + r.last_name)}
                      </span>
                      <span className="flex min-w-0 flex-[1_1_160px] flex-col">
                        <strong>
                          {r.first_name} {r.last_name}
                        </strong>
                        <span className="text-sm text-on-brand-muted">
                          {format(t.classOfYear, { year: r.grad_year })}
                        </span>
                      </span>
                      {match && (
                        <Badge className="bg-on-brand-pill text-brand">
                          {match.claimed
                            ? t.alreadyMember
                            : match.id_match
                              ? t.sameStudentId
                              : t.match}
                        </Badge>
                      )}
                      <span className="ml-auto min-w-23 text-right text-sm text-on-brand-soft tabular-nums">
                        {waited(days)}
                      </span>
                    </Link>
                  );
                })}
              </div>
            )}
          </section>
        ) : (
          <section
            className={cn(ui.panel, ui.dashWide, "flex-row flex-wrap items-center gap-4.5")}
            aria-labelledby="calm-title"
          >
            <span className="grid size-12 flex-none place-items-center rounded-full bg-success-soft text-success">
              <Check aria-hidden className="size-5.5" strokeWidth={2.4} />
            </span>
            <div className="flex flex-[1_1_240px] flex-col gap-1">
              <h2 id="calm-title" className="text-xl! font-extrabold!">
                {t.caughtUpTitle}
              </h2>
              <p className="text-subtle-foreground">{t.caughtUpBody}</p>
            </div>
            {can("requests.read") && (
              <Link
                href="/admin/approvals?tab=decided"
                className="font-semibold text-primary hover:underline"
              >
                {t.approvalHistory}
              </Link>
            )}
          </section>
        )}

        <section
          className={cn(ui.panel, ui.dashNarrow, "gap-1.5 px-5 py-5")}
          aria-labelledby="waiting-title"
        >
          <h2 id="waiting-title" className="mb-1.5 text-md!">
            {t.alsoWaiting}
          </h2>
          {waitingRows.length ? (
            waitingRows.map((w) => (
              <Link key={w.href} href={w.href} className={ui.listRow}>
                <span className={cn(ui.countTile, w.tone)}>{w.count}</span>
                <span className="flex min-w-0 flex-1 flex-col">
                  <strong>{w.label}</strong>
                  {w.note && (
                    <span className="truncate text-sm text-muted-foreground">{w.note}</span>
                  )}
                </span>
                <ChevronRight aria-hidden className="size-4 text-muted-foreground" />
              </Link>
            ))
          ) : (
            <p className="text-muted-foreground">{t.nothingWaiting}</p>
          )}
        </section>
      </div>

      <section className={ui.panel} aria-labelledby="journey-title">
        <div className="flex flex-wrap items-baseline justify-between gap-2">
          <h2 id="journey-title">{t.journeyTitle}</h2>
          <span className="text-sm text-muted-foreground">
            {format(t.journeyScope, { period: periodLower })}
          </span>
        </div>
        <div className={ui.journeyGrid}>
          {journey.map((j) => (
            <Link key={j.label} href={j.href} className={cn(ui.statCard, "gap-2.5")}>
              <span className="flex justify-end">
                <Badge>{j.scope}</Badge>
              </span>
              <span className={ui.statValue}>{j.value}</span>
              <span className="flex flex-col gap-0.5">
                <strong>{j.label}</strong>
                <span className="text-sm text-muted-foreground">{j.note}</span>
              </span>
              <span className={ui.journeyBar} aria-hidden>
                <span
                  className={j.bar}
                  style={{ width: Math.max(4, Math.round((j.value / largest) * 100)) + "%" }}
                />
              </span>
            </Link>
          ))}
        </div>
        {notPublished > 0 && (
          <p className="text-sm text-subtle-foreground">
            {notPublished === 1 ? t.journeyNoteOne : format(t.journeyNote, { count: notPublished })}
          </p>
        )}
      </section>

      <div className={ui.dashRowTop}>
        <section className={cn(ui.panel, ui.dashWide, "gap-1")} aria-labelledby="activity-title">
          <div className="mb-2 flex items-center justify-between">
            <h2 id="activity-title">{t.recent}</h2>
            {can("audit.read") && (
              <Link href="/admin/audit" className="font-semibold text-primary hover:underline">
                {t.audit}
                <ForwardArrow />
              </Link>
            )}
          </div>
          {activity.length ? (
            activity.map((row) => {
              const d = describeAudit(row, people, t);
              const support = row.actor_kind === "system_admin" || d.actor === t.support;
              return (
                <div
                  key={row.id}
                  className={cn(
                    "-mx-3 flex gap-3 rounded-md border border-transparent p-3",
                    support && "border-warning/25 bg-warning-soft",
                  )}
                >
                  <span
                    className={cn(ui.initials, support && "bg-warning/20 text-warning")}
                    aria-hidden
                  >
                    {initials(d.actor)}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col gap-0.5">
                    {d.targetHref ? (
                      <Link href={d.targetHref} className="hover:underline">
                        {d.text}
                      </Link>
                    ) : (
                      <span>{d.text}</span>
                    )}
                    {d.details && (
                      <span
                        className={cn(
                          "text-sm",
                          support ? "font-medium text-warning" : "text-muted-foreground",
                        )}
                      >
                        {d.details}
                      </span>
                    )}
                  </span>
                  <span className="text-sm whitespace-nowrap text-muted-foreground">
                    {relative(row.created_at, now, locale)}
                  </span>
                </div>
              );
            })
          ) : (
            <p className="text-muted-foreground">{t.empty}</p>
          )}
        </section>

        <div className={ui.dashNarrow}>
          <section className={cn(ui.panel, "gap-2.5 px-5 py-5")} aria-labelledby="shortcuts-title">
            <h2 id="shortcuts-title" className="mb-1 text-md!">
              {t.shortcuts}
            </h2>
            <div className="flex flex-col gap-2 rounded-[10px] bg-primary-soft p-3">
              <span className="text-sm font-semibold">{t.joinLink}</span>
              <span className="flex flex-wrap items-center gap-2">
                <code className="min-w-0 flex-[1_1_140px] truncate rounded-sm border bg-card px-2.5 py-2 text-sm">
                  {joinLabel}
                </code>
                <CopyLink value={joinUrl} label={t.copyLink} done={t.linkCopied} />
              </span>
              <span className="text-xs text-subtle-foreground">{t.joinHelp}</span>
            </div>
            {shortcuts.map((s) => (
              <Link
                key={s.href}
                href={s.href}
                className={cn(ui.listRow, "min-h-11 justify-between font-semibold")}
              >
                {s.label}
                <ChevronRight aria-hidden className="size-4 text-muted-foreground" />
              </Link>
            ))}
          </section>

          {/* TODO(FRS-04), TODO(EML-05): overdue confirmations and bounced email. */}
          <section
            className={cn(ui.panel, ui.panelPlanned, "gap-2.5 px-5 py-5")}
            aria-labelledby="health-title"
          >
            <h2 id="health-title" className="text-md!">
              {t.recordHealth}
            </h2>
            <div className="flex justify-between gap-2">
              <span>{t.overdueConfirmations}</span>
              <span className="text-muted-foreground">{t.notTracked}</span>
            </div>
            <div className="flex justify-between gap-2">
              <span>{t.bouncedEmail}</span>
              <span className="text-muted-foreground">{t.notTracked}</span>
            </div>
            <p className="text-xs text-muted-foreground">{t.recordHealthNote}</p>
          </section>
        </div>
      </div>
    </>
  );
}

/** Up to two letters for an avatar: "Ruth Klein" → "RK". Decorative: the name is written next to it. */
function initials(label: string) {
  // A label that is an email address gives one letter: "reviewer@herzliah.test" → "R".
  const words = label.includes("@") ? [label] : (label.match(/\p{L}+/gu) ?? []);
  return (
    (words[0]?.[0] ?? "") + (words.length > 1 ? (words.at(-1)?.[0] ?? "") : "")
  ).toUpperCase();
}

/** "2 hours ago", "yesterday", then a short date. */
function relative(date: string, now: Date, locale: string) {
  const tag = locale === "fr" ? "fr-CA" : "en-CA";
  const minutes = Math.round((Date.parse(date) - now.getTime()) / 60000);
  const rtf = new Intl.RelativeTimeFormat(tag, { numeric: "auto" });
  if (minutes > -60) return rtf.format(Math.min(0, minutes), "minute");
  if (minutes > -24 * 60) return rtf.format(Math.round(minutes / 60), "hour");
  if (minutes > -48 * 60) return rtf.format(-1, "day");
  return new Intl.DateTimeFormat(tag, {
    month: "short",
    day: "numeric",
    timeZone: SCHOOL_TIME_ZONE,
  }).format(new Date(date));
}
