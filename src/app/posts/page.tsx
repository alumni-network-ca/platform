import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarHeart, Plus } from "lucide-react";
import { requireAccess } from "@/lib/auth/account";
import { classSummary, eventCounts, myAnswers, visibleEventsQuery } from "@/lib/events/data";
import { dateBlock, placeLabel, whenLabel, yearsLabel, type EventRow } from "@/lib/events/events";
import { format } from "@/lib/i18n";
import { getServerTranslations } from "@/lib/i18n-server";
import { coverUrls, liveKinds, livePostsQuery, type PostRow } from "@/lib/posts/data";
import { groupByMonth, hostOf, monthLabel, SCHOOL_TIME_ZONE } from "@/lib/posts/posts";
import { schoolBranding } from "@/lib/school";
import { cn } from "@/lib/utils";
import { frame, pageTitle } from "@/components/alumni/parts";
import { EmptyState } from "@/components/EmptyState";
import { AnswerChip, ClassHelper, ComingUpCard, EventEntry } from "@/components/events/parts";
import { FundraisingEntry, MonthGroup, NewsEntry, whenOf } from "@/components/posts/PostTimeline";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";

const MINE_BADGE = { draft: "neutral", pending: "warning", rejected: "destructive" } as const;

// 3.5 News & events (POST-03, EVT-05, EVT-07; docs/design/reunions.md §5): the school's live posts and the events the
// viewer may see, newest first on one month timeline, with a "Coming up" strip of upcoming events and, for an alumnus
// whose class has no reunion planned, a card to start one. The page exists when there is something to show or the
// viewer may plan an event (every active alumnus may).

const PAGE_SIZE = 24;
const COMING_UP = 3;
type Kind = "news" | "fundraising" | "event";
type Item =
  | { type: "post"; post: PostRow; publish_at: string }
  | { type: "event"; event: EventRow; publish_at: string };

export default async function Posts({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { supabase, school, user, state } = await requireAccess("/posts");
  const [p, { locale, t: all }] = await Promise.all([searchParams, getServerTranslations()]);
  const t = all.posts;
  const te = all.events;
  const now = new Date();
  const isAdmin = state.membership?.role === "school_admin";
  const [kinds, summary, { data: eventData, error: eventError }] = await Promise.all([
    liveKinds(supabase, school.id, now),
    classSummary(supabase, school.id),
    visibleEventsQuery(supabase, school.id)
      .not("published_at", "is", null)
      .order("published_at", { ascending: false })
      .limit(200),
  ]);
  if (eventError) throw new Error(`Could not load the events: ${eventError.message}`);
  const events = (eventData ?? []) as EventRow[];
  const canPlan = isAdmin || summary !== null;
  if (!kinds.news && !kinds.fundraising && !events.length && !canPlan) notFound();

  const wanted = ["news", "fundraising", "event"].includes(p.kind ?? "")
    ? (p.kind as Kind)
    : undefined;
  const has = {
    news: kinds.news > 0,
    fundraising: kinds.fundraising > 0,
    event: events.length > 0,
  };
  const kind = wanted && has[wanted] ? wanted : undefined;
  const page = Math.max(1, Math.min(1000, Number.parseInt(p.page ?? "1", 10) || 1));

  // Posts are paged; events fall into the same pages by date: those published between this page's oldest post and
  // the last post of the page before (the top of page one is now).
  let posts: PostRow[] = [];
  let pages = 1;
  if (kind !== "event" && (kinds.news || kinds.fundraising)) {
    const from = (page - 1) * PAGE_SIZE;
    const { data, count, error } = await livePostsQuery(
      supabase,
      school.id,
      now,
      kind === "news" || kind === "fundraising" ? kind : undefined,
    ).range(Math.max(0, from - 1), from + PAGE_SIZE - 1);
    if (error) throw new Error(`Could not load the school posts: ${error.message}`);
    const rows = (data ?? []) as PostRow[];
    const before = from > 0 ? rows.shift() : undefined;
    posts = rows;
    pages = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE));
    const upper = before?.publish_at ? new Date(before.publish_at) : null;
    const lower =
      page < pages && posts.at(-1)?.publish_at ? new Date(posts.at(-1)!.publish_at!) : null;
    if (kind) events.splice(0);
    else
      events.splice(
        0,
        events.length,
        ...events.filter((e) => {
          const at = new Date(e.published_at!);
          return (!upper || at < upper) && (!lower || at >= lower);
        }),
      );
  }
  const items: Item[] = [
    ...posts.map((post) => ({ type: "post" as const, post, publish_at: post.publish_at! })),
    ...events.map((event) => ({ type: "event" as const, event, publish_at: event.published_at! })),
  ].sort((a, b) => b.publish_at.localeCompare(a.publish_at));

  // The strip of upcoming events, on the first page of All and Events.
  const showTop = page === 1 && (!kind || kind === "event");
  const { data: upcomingData } = showTop
    ? await visibleEventsQuery(supabase, school.id)
        .eq("status", "published")
        .gt("starts_at", now.toISOString())
        .order("starts_at")
        .limit(COMING_UP)
    : { data: [] };
  const upcoming = (upcomingData ?? []) as EventRow[];
  // The caller's own events that alumni don't see yet (draft, pending, rejected), so they can get back to them.
  const { data: mineData, error: mineError } = showTop
    ? await supabase
        .from("events")
        .select("id, title, status, starts_at")
        .eq("institution_id", school.id)
        .in("status", ["draft", "pending", "rejected"])
        .in(
          "id",
          (
            await supabase.from("event_organizers").select("event_id").eq("user_id", user.id)
          ).data?.map((o) => o.event_id) ?? [],
        )
        .order("updated_at", { ascending: false })
    : { data: [], error: null };
  if (mineError) throw new Error(`Could not load your events: ${mineError.message}`);
  const mine = mineData ?? [];
  const eventIds = [...new Set([...events, ...upcoming].map((e) => e.id))];
  const [covers, counts, answers] = await Promise.all([
    coverUrls(
      supabase,
      posts.map((post) => post.cover_path),
    ),
    eventCounts(supabase, eventIds),
    myAnswers(supabase, user.id, eventIds),
  ]);

  const { shortName, networkName } = schoolBranding(school);
  const lang = locale === "fr" ? "fr-CA" : "en-CA";
  const dates = new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeZone: SCHOOL_TIME_ZONE });
  const times = new Intl.DateTimeFormat(lang, {
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
    timeZone: SCHOOL_TIME_ZONE,
  });
  const tagOf = (e: EventRow) =>
    e.kind === "reunion" && e.audience_years.length
      ? format(te.reunionTag, { years: yearsLabel(e.audience_years) })
      : te.tag;
  const goingOf = (e: EventRow) => format(te.going, { count: counts.get(e.id)?.going ?? 0 });
  const chips = [
    {
      key: undefined,
      label: t.all,
      show: [has.news, has.fundraising, has.event].filter(Boolean).length > 1,
    },
    { key: "news" as const, label: t.news, show: has.news },
    { key: "fundraising" as const, label: t.fundraising, show: has.fundraising },
    { key: "event" as const, label: te.chip, show: has.event },
  ].filter((chip) => chip.show);
  const href = (k: string | undefined, n = 1) => {
    const q = new URLSearchParams();
    if (k) q.set("kind", k);
    if (n > 1) q.set("page", String(n));
    const query = q.toString();
    return query ? `/posts?${query}` : "/posts";
  };
  const planHref = isAdmin ? "/admin/posts/events/new" : "/posts/events/new?kind=reunion";
  const chip =
    "inline-flex h-9 items-center rounded-full border border-border-strong bg-card px-4 text-base font-bold text-foreground outline-none hover:border-input focus-visible:ring-[3px] focus-visible:ring-ring/45 aria-[current=page]:border-brand aria-[current=page]:bg-brand aria-[current=page]:text-brand-foreground";

  return (
    <main className={cn(frame.stack, "max-w-[880px]")}>
      <div className="flex flex-wrap items-end justify-between gap-3.5">
        <div className="flex flex-col gap-1.5">
          <h1 className={pageTitle}>{format(t.pageTitle, { school: shortName })}</h1>
          <p className="text-md text-subtle-foreground">{t.pageIntro}</p>
        </div>
        {canPlan && (
          <Button asChild>
            <Link href={planHref}>
              <Plus aria-hidden="true" />
              {te.planReunion}
            </Link>
          </Button>
        )}
      </div>
      {p.saved === "withdrawn" && (
        <Alert variant="success" role="status">
          {te.outcomes.withdrawn}
        </Alert>
      )}
      {chips.length > 1 && (
        <nav aria-label={t.filterLabel} className="flex flex-wrap gap-2">
          {chips.map((c) => (
            <Link
              key={c.label}
              href={href(c.key)}
              className={chip}
              aria-current={c.key === kind ? "page" : undefined}
            >
              {c.label}
            </Link>
          ))}
        </nav>
      )}

      {mine.length > 0 && (
        <section aria-labelledby="your-events" className="flex flex-col gap-2.5">
          <h2 id="your-events" className="text-lg font-extrabold">
            {te.yourEvents}
          </h2>
          <ul className="flex flex-col divide-y rounded-lg border bg-card">
            {mine.map((e) => (
              <li key={e.id}>
                <Link
                  href={`/posts/events/${e.id}`}
                  className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-base outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/45"
                >
                  <span className="font-bold">{e.title}</span>
                  <span className="flex items-center gap-2.5 text-sm text-muted-foreground">
                    {dates.format(new Date(e.starts_at))}
                    <Badge variant={MINE_BADGE[e.status as keyof typeof MINE_BADGE]}>
                      {te.states[e.status]}
                    </Badge>
                  </span>
                </Link>
              </li>
            ))}
          </ul>
        </section>
      )}

      {showTop && summary && !summary.has_reunion && (
        <ClassHelper
          year={summary.grad_year}
          yearLabel={te.classShort}
          title={format(te.helperTitle, { year: summary.grad_year })}
          body={
            summary.classmates
              ? format(te.helperBody, { count: summary.classmates })
              : te.helperBodyNone
          }
          action={te.helperAction}
          href="/posts/events/new?kind=reunion"
        />
      )}

      {showTop && upcoming.length > 0 && (
        <section aria-labelledby="coming-up" className="flex flex-col gap-3">
          <h2 id="coming-up" className="text-lg font-extrabold">
            {te.comingUp}
          </h2>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(260px,1fr))] gap-3.5">
            {upcoming.map((e) => {
              const leaf = dateBlock(e.starts_at, lang);
              const mine = answers.get(e.id)?.answer;
              return (
                <ComingUpCard
                  key={e.id}
                  href={`/posts/events/${e.id}`}
                  title={e.title}
                  tag={tagOf(e)}
                  month={leaf.month}
                  day={leaf.day}
                  when={times.format(new Date(e.starts_at))}
                  place={placeLabel(e) ?? te.onlineEvent}
                  going={goingOf(e)}
                  mine={mine ? <AnswerChip answer={mine} label={te.mine[mine]} /> : null}
                />
              );
            })}
          </div>
        </section>
      )}

      {items.length ? (
        <div className="flex flex-col gap-7">
          {groupByMonth(items).map(({ month, posts: inMonth }) => (
            <MonthGroup key={month} id={`month-${month}`} label={monthLabel(month, lang)}>
              {inMonth.map((item) => {
                const when = whenOf(new Date(item.publish_at), lang, SCHOOL_TIME_ZONE);
                if (item.type === "event") {
                  const e = item.event;
                  return (
                    <EventEntry
                      key={e.id}
                      href={`/posts/events/${e.id}`}
                      heading={e.title}
                      tag={tagOf(e)}
                      meta={[
                        e.status === "cancelled" ? te.states.cancelled : null,
                        whenLabel(e.starts_at, e.ends_at, lang),
                        placeLabel(e) ?? te.onlineEvent,
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                      excerpt={e.description || null}
                      going={goingOf(e)}
                      answerLabel={te.answer}
                      when={when}
                      cancelled={e.status === "cancelled"}
                    />
                  );
                }
                const post = item.post;
                const cover = post.cover_path ? covers.get(post.cover_path) : null;
                return post.kind === "fundraising" ? (
                  <FundraisingEntry
                    key={post.id}
                    heading={post.title}
                    description={post.summary}
                    goal={post.goal_note ? format(t.goal, { goal: post.goal_note }) : null}
                    until={
                      post.ends_on
                        ? format(t.until, {
                            date: dates.format(new Date(`${post.ends_on}T12:00:00Z`)),
                          })
                        : null
                    }
                    when={when}
                    cover={cover}
                    outboundHref={`/posts/${post.id}/go`}
                    t={{
                      fundraising: t.fundraising,
                      leaveNote: format(t.leaveNote, { network: networkName, school: shortName }),
                      give: format(t.give, { host: hostOf(post.external_url ?? "") }),
                      newTab: t.newTab,
                    }}
                  />
                ) : (
                  <NewsEntry
                    key={post.id}
                    href={`/posts/${post.id}`}
                    heading={post.title}
                    excerpt={post.summary}
                    when={when}
                    cover={cover}
                    t={{ news: t.news }}
                  />
                );
              })}
            </MonthGroup>
          ))}
        </div>
      ) : (
        !upcoming.length && (
          <EmptyState icon={CalendarHeart} title={te.emptyTitle}>
            <p>{te.emptyBody}</p>
          </EmptyState>
        )
      )}
      {pages > 1 && (
        <nav aria-label={t.pagination} className="flex items-center justify-center gap-4 text-base">
          {page > 1 && (
            <Link href={href(kind, page - 1)} className="font-bold text-primary hover:underline">
              ← {t.newer}
            </Link>
          )}
          <span className="text-muted-foreground tabular-nums">
            {format(t.pageOf, { page, pages })}
          </span>
          {page < pages && (
            <Link href={href(kind, page + 1)} className="font-bold text-primary hover:underline">
              {t.older} →
            </Link>
          )}
        </nav>
      )}
    </main>
  );
}
