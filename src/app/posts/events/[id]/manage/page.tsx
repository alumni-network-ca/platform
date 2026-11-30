import Link from "next/link";
import { notFound } from "next/navigation";
import { requireAccess } from "@/lib/auth/account";
import { attendees, eventById, eventCounts, organizersOf } from "@/lib/events/data";
import {
  placeLabel,
  placesLeft,
  whenLabel,
  yearsLabel,
  type RsvpAnswer,
} from "@/lib/events/events";
import { format } from "@/lib/i18n";
import { getServerTranslations } from "@/lib/i18n-server";
import { SCHOOL_TIME_ZONE } from "@/lib/posts/posts";
import { schoolBranding } from "@/lib/school";
import { cn } from "@/lib/utils";
import { frame, pageTitle, textLink } from "@/components/alumni/parts";
import { ui } from "@/components/admin/parts";
import { EventTag } from "@/components/events/parts";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CancelEvent } from "./CancelEvent";

// 3.10 Manage an event (EVT-02, EVT-05): totals and who answered, for its organizers and the school's admins.
// Names and classes only where the person's profile is visible to members (event_attendees); never a contact detail.

const ANSWERS: RsvpAnswer[] = ["going", "maybe", "declined"];

export default async function ManageEvent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { supabase, school, user, state } = await requireAccess(`/posts/events/${id}/manage`);
  const [p, { locale, t: all }, event] = await Promise.all([
    searchParams,
    getServerTranslations(),
    eventById(supabase, school.id, id),
  ]);
  if (!event || (event.status !== "published" && event.status !== "cancelled")) notFound();
  const team = (await organizersOf(supabase, school.id, [id])).get(id) ?? [];
  const isAdmin = state.membership?.role === "school_admin";
  if (!isAdmin && !team.some((o) => o.userId === user.id)) notFound();
  const [people, counts] = await Promise.all([
    attendees(supabase, id),
    eventCounts(supabase, [id]),
  ]);
  const t = all.events;
  const count = counts.get(id);
  const left = placesLeft(event.capacity, count);
  const tab = ANSWERS.includes(p.answer as RsvpAnswer) ? (p.answer as RsvpAnswer) : "going";
  const rows = people.filter((a) => a.answer === tab);
  const named = rows.filter((a) => a.visible);
  const hidden = rows.length - named.length;
  const lang = locale === "fr" ? "fr-CA" : "en-CA";
  const days = new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeZone: SCHOOL_TIME_ZONE });
  const { shortName } = schoolBranding(school);
  const tag =
    event.kind === "reunion" && event.audience_years.length
      ? format(t.reunionTag, { years: yearsLabel(event.audience_years) })
      : t.tag;
  const totals = [
    {
      label: t.totalGoing,
      value: count?.going ?? 0,
      sub: format(t.withGuests, { count: count?.guests ?? 0 }),
    },
    { label: t.totalMaybe, value: count?.maybe ?? 0, sub: null },
    { label: t.totalDeclined, value: count?.declined ?? 0, sub: null },
    {
      label: t.totalSpots,
      value: left ?? "—",
      sub: event.capacity ? format(t.ofCapacity, { capacity: event.capacity }) : t.noLimit,
    },
  ];
  const tabCount = {
    going: count?.going ?? 0,
    maybe: count?.maybe ?? 0,
    declined: count?.declined ?? 0,
  };

  return (
    <main className={cn(frame.stack, "max-w-[1120px] gap-5")}>
      <Link
        href={`/posts/events/${id}`}
        className={cn(textLink, "self-start text-base font-semibold")}
      >
        ← {t.backToEvent}
      </Link>
      <div className="flex flex-wrap items-end justify-between gap-3.5">
        <div className="flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center gap-2">
            <EventTag label={tag} />
            <Badge variant={event.status === "cancelled" ? "neutral" : "success"}>
              {t.states[event.status]}
            </Badge>
          </div>
          <h1 className={pageTitle}>{event.title}</h1>
          <p className="text-md text-subtle-foreground">
            {whenLabel(event.starts_at, event.ends_at, lang)} · {placeLabel(event) ?? t.onlineEvent}
          </p>
        </div>
        {event.status === "published" && (
          <div className="flex flex-wrap gap-2.5">
            <Button asChild variant="secondary">
              <Link href={isAdmin ? `/admin/posts/events/${id}` : `/posts/events/${id}/edit`}>
                {t.edit}
              </Link>
            </Button>
            <CancelEvent id={id} title={event.title} from={isAdmin ? "admin" : "alumni"} t={t} />
          </div>
        )}
      </div>

      <div className={ui.statGrid}>
        {totals.map((s) => (
          <div key={s.label} className={ui.statCard}>
            <span className={ui.statLabel}>{s.label}</span>
            <strong className={ui.statValue}>{s.value}</strong>
            {s.sub && <span className="text-xs text-muted-foreground">{s.sub}</span>}
          </div>
        ))}
      </div>

      <div className="flex flex-wrap items-start gap-5">
        <section className="flex min-w-0 flex-[999_1_600px] flex-col gap-3.5">
          <nav className={ui.adminTabs} aria-label={t.whosGoing}>
            {ANSWERS.map((a) => (
              <Link
                key={a}
                href={`/posts/events/${id}/manage${a === "going" ? "" : `?answer=${a}`}`}
                aria-current={a === tab ? "page" : undefined}
              >
                {t.answers[a]}{" "}
                <span className="text-muted-foreground tabular-nums">{tabCount[a]}</span>
              </Link>
            ))}
          </nav>
          <div className={ui.tableBox}>
            <table className={ui.dataTable}>
              <thead>
                <tr>
                  <th scope="col">{t.colName}</th>
                  <th scope="col">{t.colClass}</th>
                  <th scope="col">{t.colGuests}</th>
                  <th scope="col">{t.colNote}</th>
                  <th scope="col">{t.colAnswered}</th>
                </tr>
              </thead>
              <tbody>
                {named.map((a) => (
                  <tr key={a.userId}>
                    <td className="font-bold">{a.name}</td>
                    <td>{a.gradYear}</td>
                    <td className="tabular-nums">{a.answer === "declined" ? "—" : a.guests}</td>
                    <td>{a.note ?? "—"}</td>
                    <td>{days.format(new Date(a.answeredAt))}</td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!rows.length && <p className={ui.tableEmpty}>{t.noAnswers}</p>}
            {hidden > 0 && (
              <p className={ui.tableNote}>{format(t.privateProfiles, { count: hidden })}</p>
            )}
          </div>
        </section>
        <aside className="flex min-w-0 flex-[1_1_280px] flex-col gap-3.5">
          <section className={cn(ui.panel, "gap-2.5 px-5 py-4.5")}>
            <h2>{t.organizers}</h2>
            {team.length ? (
              <ul className="flex flex-col gap-1.5 text-base">
                {team.map((o) => (
                  <li key={o.userId}>
                    {o.name ?? "—"}
                    {o.gradYear ? ` · ${o.gradYear}` : ""}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-base">{format(t.organizedBySchool, { school: shortName })}</p>
            )}
            <p className={ui.fieldHint}>{format(t.staffCanEdit, { school: shortName })}</p>
          </section>
          <section className={cn(ui.panel, "gap-2.5 px-5 py-4.5")}>
            <h2>{t.messageTitle}</h2>
            <p className="text-sm leading-normal text-subtle-foreground">{t.messageBody}</p>
          </section>
        </aside>
      </div>
    </main>
  );
}
