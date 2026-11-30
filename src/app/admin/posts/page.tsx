import Link from "next/link";
import { Newspaper } from "lucide-react";
import { requireStaff } from "@/lib/auth/staff";
import { read, type Search } from "@/lib/admin/data";
import { namesOf } from "@/lib/events/data";
import { eventState, yearsLabel, type EventState } from "@/lib/events/events";
import { format } from "@/lib/i18n";
import { getServerTranslations } from "@/lib/i18n-server";
import { postState, SCHOOL_TIME_ZONE, type PostState } from "@/lib/posts/posts";
import { schoolBranding } from "@/lib/school";
import { cn } from "@/lib/utils";
import { ui } from "@/components/admin/parts";
import { EmptyState } from "@/components/EmptyState";
import { EventTag } from "@/components/events/parts";
import { KindTag } from "@/components/posts/PostCards";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";

// A7.1 School posts: every post and event of the school, newest edit first, with a "Waiting for review" tab for
// events alumni sent (EVT-04) and a chooser for something new.

const POST_BADGE = {
  draft: "neutral",
  scheduled: "warning",
  published: "success",
  ended: "neutral",
  archived: "neutral",
} as const satisfies Record<PostState, string>;
const EVENT_BADGE = {
  draft: "neutral",
  pending: "warning",
  published: "success",
  rejected: "destructive",
  cancelled: "neutral",
  past: "neutral",
} as const satisfies Record<EventState, string>;

type Tab = "news" | "fundraising" | "event" | "review";
type Row = {
  id: string;
  href: string;
  title: string;
  sub: string | null;
  tag: React.ReactNode;
  badge: React.ReactNode;
  when: string;
  updated: string;
  muted: boolean;
  tab: "news" | "fundraising" | "event";
  pending: boolean;
};

export default async function PostsAdmin({ searchParams }: { searchParams: Search }) {
  const { supabase, school } = await requireStaff("/admin/posts", "posts.manage");
  const [{ locale, t: all }, p] = await Promise.all([getServerTranslations(), searchParams]);
  const t = all.posts;
  const te = all.events;
  const tab = (["news", "fundraising", "event", "review"] as const).includes(p.kind as Tab)
    ? (p.kind as Tab)
    : undefined;
  const [posts, events, organizerRows] = await Promise.all([
    read(
      supabase
        .from("school_posts")
        .select("id, kind, title, status, publish_at, ends_on, updated_at")
        .eq("institution_id", school.id)
        .order("updated_at", { ascending: false })
        .limit(500),
    ),
    read(
      supabase
        .from("events")
        .select(
          "id, kind, title, status, starts_at, ends_at, submitted_at, audience_years, edited_after_review, updated_at",
        )
        .eq("institution_id", school.id)
        .order("updated_at", { ascending: false })
        .limit(500),
    ),
    read(
      supabase.from("event_organizers").select("event_id, user_id").eq("institution_id", school.id),
    ),
  ]);
  const names = await namesOf(supabase, school.id, [
    ...new Set(organizerRows.map((o) => o.user_id)),
  ]);
  const now = new Date();
  const lang = locale === "fr" ? "fr-CA" : "en-CA";
  const dates = new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeZone: SCHOOL_TIME_ZONE });
  const dateTimes = new Intl.DateTimeFormat(lang, {
    dateStyle: "medium",
    timeStyle: "short",
    timeZone: SCHOOL_TIME_ZONE,
  });
  const day = (iso: string) => dates.format(new Date(`${iso}T12:00:00Z`));

  const postRows: Row[] = posts.map((post) => {
    const state = postState(post, now);
    const when =
      state === "scheduled"
        ? dateTimes.format(new Date(post.publish_at!))
        : state === "published"
          ? dates.format(new Date(post.publish_at!))
          : state === "ended"
            ? format(t.endedOn, { date: day(post.ends_on!) })
            : format(t.editedOn, { date: dates.format(new Date(post.updated_at)) });
    return {
      id: post.id,
      href: `/admin/posts/${post.id}`,
      title: post.title,
      sub: null,
      tag: <KindTag kind={post.kind} label={post.kind === "news" ? t.news : t.fundraising} />,
      badge: <Badge variant={POST_BADGE[state]}>{t.states[state]}</Badge>,
      when,
      updated: post.updated_at,
      muted: state === "archived",
      tab: post.kind,
      pending: false,
    };
  });
  const eventRows: Row[] = events.map((event) => {
    const state = eventState(event, now);
    const organizers = organizerRows
      .filter((o) => o.event_id === event.id)
      .map((o) => {
        const n = names.get(o.user_id);
        return n ? `${n.name} · ${n.gradYear}` : null;
      })
      .filter(Boolean);
    const sub = [
      organizers.length ? organizers.join(", ") : te.schoolOrganizer,
      event.status === "pending" && event.submitted_at
        ? format(te.sentOn, { date: dates.format(new Date(event.submitted_at)) })
        : null,
      event.edited_after_review ? te.editedAfterReview : null,
    ]
      .filter(Boolean)
      .join(" · ");
    return {
      id: event.id,
      href:
        event.status === "pending"
          ? `/admin/posts/events/${event.id}/review`
          : `/admin/posts/events/${event.id}`,
      title: event.title,
      sub,
      tag: (
        <EventTag
          label={
            event.kind === "reunion" && event.audience_years.length
              ? format(te.reunionTag, { years: yearsLabel(event.audience_years) })
              : te.tag
          }
        />
      ),
      badge: <Badge variant={EVENT_BADGE[state]}>{te.states[state]}</Badge>,
      when: format(te.eventOn, { date: dates.format(new Date(event.starts_at)) }),
      updated: event.updated_at,
      muted: state === "cancelled" || state === "past",
      tab: "event",
      pending: event.status === "pending",
    };
  });
  const everything = [...postRows, ...eventRows].sort((a, b) => b.updated.localeCompare(a.updated));
  const rows = everything.filter((row) =>
    tab === "review" ? row.pending : !tab || row.tab === tab,
  );
  const count = (k?: Tab) =>
    everything.filter((row) => (k === "review" ? row.pending : !k || row.tab === k)).length;
  const tabs = [
    { key: undefined, label: t.all },
    { key: "news" as const, label: t.news },
    { key: "fundraising" as const, label: t.fundraising },
    { key: "event" as const, label: te.chip },
    { key: "review" as const, label: te.reviewTab },
  ];
  const saved = p.saved;
  const message =
    saved === "deleted"
      ? t.outcomes.deleted
      : saved === "approved" || saved === "rejected"
        ? te.reviewOutcomes[saved]
        : null;
  const choice =
    "flex flex-col gap-1 rounded-lg border bg-card px-4 py-3.5 text-foreground outline-none transition-colors hover:border-input hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/45";

  return (
    <>
      <div className={ui.shellTitle}>
        <div>
          <h1>{t.adminTitle}</h1>
          <p>{format(t.adminIntro, { school: schoolBranding(school).shortName })}</p>
        </div>
      </div>
      {message && (
        <Alert variant="success" role="status">
          {message}
        </Alert>
      )}
      <div className="flex flex-wrap items-start gap-4.5">
        <section className="flex min-w-0 flex-[999_1_520px] flex-col gap-3.5">
          <nav className={ui.adminTabs} aria-label={t.filterLabel}>
            {tabs.map((item) => (
              <Link
                key={item.label}
                href={item.key ? `/admin/posts?kind=${item.key}` : "/admin/posts"}
                aria-current={item.key === tab ? "page" : undefined}
              >
                {item.label}{" "}
                <span
                  className={cn(
                    "tabular-nums",
                    item.key === "review" && count("review") > 0
                      ? "font-extrabold text-warning"
                      : "text-muted-foreground",
                  )}
                >
                  {count(item.key)}
                </span>
              </Link>
            ))}
          </nav>
          {rows.length ? (
            <div className={ui.tableBox}>
              <table className={ui.dataTable}>
                <thead>
                  <tr>
                    <th scope="col">{t.colTitle}</th>
                    <th scope="col">{t.colKind}</th>
                    <th scope="col">{t.colStatus}</th>
                    <th scope="col">{t.colDate}</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr key={row.id} className={cn(row.muted && ui.rowMuted)}>
                      <td>
                        <Link href={row.href}>{row.title}</Link>
                        {row.sub && <span className={ui.cellSub}>{row.sub}</span>}
                      </td>
                      <td>{row.tag}</td>
                      <td>{row.badge}</td>
                      <td>{row.when}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <EmptyState
              icon={Newspaper}
              title={tab === "review" ? te.noReviews : tab === "event" ? te.noEvents : t.noPosts}
            >
              {tab !== "review" && <p>{tab === "event" ? te.noEventsBody : t.noPostsBody}</p>}
            </EmptyState>
          )}
        </section>
        <aside className={cn(ui.panel, "flex-[1_1_260px] gap-2.5 px-4.5 py-4.5")}>
          <h2>{t.chooseKind}</h2>
          <Link href="/admin/posts/new?kind=news" className={choice}>
            <span className="text-md font-bold">{t.newNews}</span>
            <span className="text-sm leading-normal text-subtle-foreground">{t.newsHint}</span>
          </Link>
          <Link href="/admin/posts/new?kind=fundraising" className={choice}>
            <span className="text-md font-bold">{t.newFundraising}</span>
            <span className="text-sm leading-normal text-subtle-foreground">
              {t.fundraisingHint}
            </span>
          </Link>
          <Link href="/admin/posts/events/new" className={choice}>
            <span className="text-md font-bold">{te.newEvent}</span>
            <span className="text-sm leading-normal text-subtle-foreground">{te.newEventHint}</span>
          </Link>
        </aside>
      </div>
    </>
  );
}
