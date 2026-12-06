import Link from "next/link";
import { notFound } from "next/navigation";
import { CalendarPlus, ExternalLink, MapPin, Users, Video } from "lucide-react";
import { requireAccess } from "@/lib/auth/account";
import { attendees, eventById, eventCounts, myAnswers, organizersOf } from "@/lib/events/data";
import {
  answersOpen,
  eventState,
  placeLabel,
  placesLeft,
  whenLabel,
  yearsLabel,
} from "@/lib/events/events";
import { format } from "@/lib/i18n";
import { getServerTranslations } from "@/lib/i18n-server";
import { hostOf, SCHOOL_TIME_ZONE } from "@/lib/posts/posts";
import { schoolBranding } from "@/lib/school";
import { cn } from "@/lib/utils";
import { textLink } from "@/components/alumni/parts";
import { EventTag } from "@/components/events/parts";
import { OfferInstall } from "@/components/OfferInstall";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { OwnerActions } from "./OwnerActions";
import { RsvpForm } from "./RsvpForm";

// 3.9 An event (EVT-04, EVT-05; docs/design/reunions.md §5): its details, who organizes it, who's going, and the
// answer card. Only people the event is visible to reach it (RLS): anyone else gets a 404, as if it did not exist.
// Organizers and school admins get the organizer card instead of the answer card, in every status.

const SHOWN_NAMES = 12;
const STATE_BADGE = {
  draft: "neutral",
  pending: "warning",
  published: "success",
  rejected: "destructive",
  cancelled: "neutral",
  past: "neutral",
} as const;

export default async function EventPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { supabase, school, user, state } = await requireAccess(`/posts/events/${id}`);
  const [p, { locale, t: all }] = await Promise.all([searchParams, getServerTranslations()]);
  const t = all.events;
  const event = await eventById(supabase, school.id, id);
  if (!event) notFound();
  const now = new Date();
  const [organizers, counts, answers] = await Promise.all([
    organizersOf(supabase, school.id, [id]),
    eventCounts(supabase, [id]),
    myAnswers(supabase, user.id, [id]),
  ]);
  const team = organizers.get(id) ?? [];
  const isAdmin = state.membership?.role === "school_admin";
  const isOrganizer = team.some((o) => o.userId === user.id);
  const organizing = isAdmin || isOrganizer;
  const status = eventState(event, now);
  const live = event.status === "published" || event.status === "cancelled";
  const people = live ? await attendees(supabase, id) : [];
  const going = people.filter((a) => a.answer === "going" && a.name);
  const count = counts.get(id);
  const left = placesLeft(event.capacity, count);
  const mine = answers.get(id) ?? null;

  const { shortName, networkName } = schoolBranding(school);
  const lang = locale === "fr" ? "fr-CA" : "en-CA";
  const dates = new Intl.DateTimeFormat(lang, { dateStyle: "long", timeZone: SCHOOL_TIME_ZONE });
  const tag =
    event.kind === "reunion" && event.audience_years.length
      ? format(t.reunionTag, { years: yearsLabel(event.audience_years) })
      : t.tag;
  const named = team.filter((o) => o.name).map((o) => o.name!);
  const banner =
    event.status === "pending"
      ? {
          tone: "warning",
          title: format(t.pendingTitle, { school: shortName }),
          body: t.pendingBody,
        }
      : event.status === "rejected"
        ? {
            tone: "error",
            title: format(t.rejectedTitle, { school: shortName }),
            body: format(t.rejectedBody, { reason: event.review_reason ?? "" }),
          }
        : event.status === "cancelled"
          ? {
              tone: "neutral",
              title: t.cancelledTitle,
              body: [
                format(t.cancelledBody, { date: dates.format(new Date(event.cancelled_at!)) }),
                event.cancel_message,
              ]
                .filter(Boolean)
                .join(" "),
            }
          : event.status === "draft"
            ? { tone: "neutral", title: t.states.draft, body: t.draftNote }
            : status === "past"
              ? { tone: "neutral", title: t.pastTitle, body: null }
              : null;
  const outcome = p.saved && p.saved in t.outcomes ? (p.saved as keyof typeof t.outcomes) : null;
  const icon = "mt-0.5 size-4.5 flex-none text-event";

  return (
    <main className="mx-auto flex w-full max-w-[1120px] flex-col gap-5 px-6 pt-7 pb-14 max-[720px]:px-4">
      <Link href="/posts" className={cn(textLink, "self-start text-base font-semibold")}>
        ← {t.back}
      </Link>
      {/* Sent for review or published: a moment to offer the app (docs/design/install-app.md). */}
      {(outcome === "pending" || outcome === "published") && <OfferInstall />}
      {outcome && (
        <Alert variant={outcome === "error" ? "error" : "success"} role="status">
          {t.outcomes[outcome]}
        </Alert>
      )}
      {banner && (
        <Alert
          variant={
            banner.tone === "warning" ? "warning" : banner.tone === "error" ? "error" : "info"
          }
          role="status"
        >
          <strong className="block">{banner.title}</strong>
          {banner.body}
        </Alert>
      )}
      <div
        aria-hidden="true"
        className={cn(
          "aspect-[4/1] w-full rounded-lg bg-[linear-gradient(135deg,var(--color-event),color-mix(in_oklab,var(--color-event)_55%,white))] max-[720px]:aspect-[5/2]",
          event.status === "cancelled" && "opacity-45",
        )}
      />

      <div className="flex flex-wrap items-start gap-7">
        <article className="flex min-w-0 flex-[999_1_560px] flex-col gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <EventTag label={tag} />
            {status !== "published" && (
              <Badge variant={STATE_BADGE[status]}>{t.states[status]}</Badge>
            )}
          </div>
          <h1
            className={cn(
              "text-4xl leading-tight font-extrabold max-[720px]:text-[1.625rem]",
              event.status === "cancelled" && "line-through",
            )}
          >
            {event.title}
          </h1>
          <ul className="flex flex-col gap-2.5 text-md text-foreground">
            <li className="flex gap-2.5">
              <CalendarPlus aria-hidden="true" className={icon} />
              <strong className="font-bold">
                {whenLabel(event.starts_at, event.ends_at, lang)}
              </strong>
            </li>
            {placeLabel(event) && (
              <li className="flex gap-2.5">
                <MapPin aria-hidden="true" className={icon} />
                {placeLabel(event)}
              </li>
            )}
            {event.online_url && (
              <li className="flex gap-2.5">
                <Video aria-hidden="true" className={icon} />
                <a
                  href={event.online_url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={cn(textLink, "font-semibold")}
                >
                  {t.joinOnline} ({hostOf(event.online_url)})
                  <span className="sr-only"> {t.newTab}</span>
                </a>
              </li>
            )}
            <li className="flex gap-2.5">
              <Users aria-hidden="true" className={icon} />
              {named.length
                ? format(t.organizedBy, { names: named.join(", ") })
                : format(t.organizedBySchool, { school: shortName })}
            </li>
          </ul>
          {event.description && (
            <p className="max-w-[680px] text-md leading-relaxed whitespace-pre-line text-foreground">
              {event.description}
            </p>
          )}
          {live && (event.audience !== "invite" || organizing) && going.length > 0 && (
            <section
              aria-labelledby="whos-going"
              className="flex flex-col gap-3 border-t border-border pt-4.5"
            >
              <h2 id="whos-going" className="text-lg font-extrabold">
                {t.whosGoing}{" "}
                <span className="font-medium text-muted-foreground">· {count?.going ?? 0}</span>
              </h2>
              <ul className="flex flex-wrap gap-2.5">
                {going.slice(0, SHOWN_NAMES).map((a) => (
                  <li
                    key={a.userId}
                    className="rounded-full border bg-card px-3 py-1 text-sm font-semibold"
                  >
                    {a.name} · {a.gradYear}
                  </li>
                ))}
                {(count?.going ?? 0) > Math.min(going.length, SHOWN_NAMES) && (
                  <li className="rounded-full bg-muted px-3 py-1 text-sm font-semibold text-subtle-foreground">
                    {format(t.others, {
                      count: (count?.going ?? 0) - Math.min(going.length, SHOWN_NAMES),
                    })}
                  </li>
                )}
              </ul>
              <p className="text-xs text-muted-foreground">{t.whoNote}</p>
            </section>
          )}
        </article>

        <aside className="flex min-w-0 flex-[1_1_300px] flex-col gap-3.5">
          {organizing ? (
            <section className="flex flex-col gap-3 rounded-lg border bg-card p-5">
              <h2 className="text-md font-bold">{t.organizing}</h2>
              {live ? (
                <div className="grid grid-cols-3 gap-2 text-center">
                  {(
                    [
                      [count?.going ?? 0, t.totalGoing],
                      [count?.maybe ?? 0, t.totalMaybe],
                      [count?.declined ?? 0, t.totalDeclined],
                    ] as const
                  ).map(([n, label]) => (
                    <span key={label} className="rounded-md bg-secondary px-1 py-2.5">
                      <strong className="block text-xl font-extrabold tabular-nums">{n}</strong>
                      <span className="text-xs text-subtle-foreground">{label}</span>
                    </span>
                  ))}
                </div>
              ) : (
                <p className="text-base leading-normal text-subtle-foreground">
                  {format(t.waitingNote, { school: shortName })}
                </p>
              )}
              {live && (
                <Button asChild>
                  <Link href={`/posts/events/${id}/manage`}>{t.manage}</Link>
                </Button>
              )}
              {isAdmin && event.status === "pending" && (
                <Button asChild>
                  <Link href={`/admin/posts/events/${id}/review`}>{t.review}</Link>
                </Button>
              )}
              {event.status !== "cancelled" && (
                <Button asChild variant="secondary">
                  <Link href={isAdmin ? `/admin/posts/events/${id}` : `/posts/events/${id}/edit`}>
                    {t.edit}
                  </Link>
                </Button>
              )}
              <OwnerActions
                id={id}
                from={isAdmin ? "admin" : "alumni"}
                canSend={event.status === "draft" || event.status === "rejected"}
                // An admin doesn't withdraw an alumnus's pending event: they review it, and a rejection tells
                // the organizer why.
                canWithdraw={
                  ["draft", "pending", "rejected"].includes(event.status) &&
                  !(isAdmin && !isOrganizer && event.status === "pending")
                }
                sendLabel={isAdmin ? t.sendAdmin : t.send}
                t={t}
              />
            </section>
          ) : (
            answersOpen(event, now) && (
              <section className="flex flex-col gap-3 rounded-lg border bg-card p-5">
                <RsvpForm id={id} current={mine} full={left === 0} t={t} />
              </section>
            )
          )}
          {live && event.status !== "cancelled" && status !== "past" && (
            <div className="flex flex-col gap-1.5">
              <Button asChild variant="secondary">
                <a href={`/posts/events/${id}/ics`} download>
                  <CalendarPlus aria-hidden="true" />
                  {t.addToCalendar}
                </a>
              </Button>
              {left !== null && (
                <p className="text-center text-xs text-muted-foreground">
                  {format(t.spotsLeft, { count: left, capacity: event.capacity! })}
                </p>
              )}
            </div>
          )}
          {event.ticket_url && event.status !== "cancelled" && (
            <section className="flex flex-col gap-2.5 rounded-lg border bg-card p-4.5">
              <h2 className="text-md font-bold">{t.tickets}</h2>
              <p className="flex items-start gap-2 text-sm leading-normal text-subtle-foreground">
                <ExternalLink aria-hidden="true" className="mt-0.5 size-3.5 shrink-0" />
                {format(t.ticketNote, { network: networkName })}
              </p>
              <Button asChild variant="secondary">
                <a href={event.ticket_url} target="_blank" rel="noopener noreferrer">
                  {format(t.getTickets, { host: hostOf(event.ticket_url) })}
                  <ExternalLink aria-hidden="true" />
                  <span className="sr-only">{t.newTab}</span>
                </a>
              </Button>
            </section>
          )}
        </aside>
      </div>
    </main>
  );
}
