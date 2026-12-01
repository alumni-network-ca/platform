import Link from "next/link";
import { notFound } from "next/navigation";
import { requireStaff } from "@/lib/auth/staff";
import { eventById, invitesOf, namesOf, organizersOf } from "@/lib/events/data";
import { placeLabel, whenLabel, yearsLabel } from "@/lib/events/events";
import { format } from "@/lib/i18n";
import { getServerTranslations } from "@/lib/i18n-server";
import { hostOf, SCHOOL_TIME_ZONE } from "@/lib/posts/posts";
import { schoolBranding } from "@/lib/school";
import { cn } from "@/lib/utils";
import { ui } from "@/components/admin/parts";
import { EventTag } from "@/components/events/parts";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { ReviewForm } from "./ReviewForm";

// A7.6 Review an event (EVT-04): the event as alumni will see it, who sent it and who would see it, then approve or
// reject with a reason. School admins only (events.manage); the database checks again.

export default async function ReviewEvent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { supabase, school } = await requireStaff("/admin/posts", "events.manage");
  const [{ locale, t: all }, event] = await Promise.all([
    getServerTranslations(),
    eventById(supabase, school.id, id),
  ]);
  if (!event) notFound();
  const t = all.events;
  const team = (await organizersOf(supabase, school.id, [id])).get(id) ?? [];
  const invited = event.audience === "invite" ? await invitesOf(supabase, id) : [];
  const organizer = team[0];
  const profile = organizer
    ? (await namesOf(supabase, school.id, [organizer.userId])).get(organizer.userId)
    : null;
  const lang = locale === "fr" ? "fr-CA" : "en-CA";
  const dates = new Intl.DateTimeFormat(lang, { dateStyle: "medium", timeZone: SCHOOL_TIME_ZONE });
  const { shortName } = schoolBranding(school);
  const tag =
    event.kind === "reunion" && event.audience_years.length
      ? format(t.reunionTag, { years: yearsLabel(event.audience_years) })
      : t.tag;
  const audience =
    event.audience === "school"
      ? format(t.audienceSchool, { school: shortName })
      : event.audience === "years"
        ? format(t.audienceYearsLine, { years: yearsLabel(event.audience_years) })
        : format(t.audienceInviteLine, { count: invited.length });
  const detail = "grid grid-cols-[130px_1fr] gap-y-2 text-base";

  return (
    <>
      <Link href="/admin/posts?kind=review" className={ui.backLink}>
        ← {t.reviewTab}
      </Link>
      <div className={ui.shellTitle}>
        <div>
          <div className="mb-1.5 flex items-center gap-2">
            <EventTag label={tag} />
            <Badge variant={event.status === "pending" ? "warning" : "neutral"}>
              {t.states[event.status]}
            </Badge>
          </div>
          <h1>{event.title}</h1>
          {event.submitted_at && (
            <p>
              {format(t.sentOn, { date: dates.format(new Date(event.submitted_at)) })}
              {organizer?.name ? ` · ${organizer.name}` : ""}
            </p>
          )}
        </div>
      </div>
      {event.status !== "pending" && (
        <Alert variant="info" role="status">
          {t.notPending}
        </Alert>
      )}
      {event.status === "pending" && new Date(event.starts_at) <= new Date() && (
        <Alert variant="warning" role="status">
          {t.reviewErrors.started}
        </Alert>
      )}
      <div className="flex flex-wrap items-start gap-5">
        <section
          aria-label={t.asAlumniSee}
          className="min-w-0 flex-[999_1_480px] overflow-hidden rounded-lg border bg-card"
        >
          <div className="bg-secondary px-4 py-2.5 text-xs font-bold tracking-[0.04em] text-subtle-foreground uppercase">
            {t.asAlumniSee}
          </div>
          <div
            aria-hidden="true"
            className="aspect-[5/1] bg-[linear-gradient(135deg,var(--color-event),color-mix(in_oklab,var(--color-event)_55%,white))]"
          />
          <div className="flex flex-col gap-2.5 px-5.5 py-5 text-base leading-normal">
            <strong className="text-md">{whenLabel(event.starts_at, event.ends_at, lang)}</strong>
            <span>{placeLabel(event) ?? t.onlineEvent}</span>
            {event.description && <p className="whitespace-pre-line">{event.description}</p>}
            <div className={cn(detail, "border-t border-border-subtle pt-3")}>
              {event.online_url && (
                <>
                  <span className="text-muted-foreground">{t.onlineUrl}</span>
                  <strong>{hostOf(event.online_url)}</strong>
                </>
              )}
              {event.ticket_url && (
                <>
                  <span className="text-muted-foreground">{t.ticketUrl}</span>
                  <strong>{hostOf(event.ticket_url)}</strong>
                </>
              )}
              <span className="text-muted-foreground">{t.capacity}</span>
              <strong>{event.capacity ?? t.noLimit}</strong>
              {team.length > 1 && (
                <>
                  <span className="text-muted-foreground">{t.coOrganizers}</span>
                  <strong>
                    {team
                      .slice(1)
                      .map((o) => o.name ?? "—")
                      .join(", ")}
                  </strong>
                </>
              )}
            </div>
          </div>
        </section>
        <aside className="flex min-w-0 flex-[1_1_320px] flex-col gap-3.5">
          <section className={cn(ui.panel, "gap-2.5 px-5 py-4.5")}>
            <h2>{t.organizerTitle}</h2>
            {profile ? (
              <div className={detail}>
                <span className="text-muted-foreground">{t.colName}</span>
                <Link href={`/admin/alumni/${profile.profileId}`} className="font-bold">
                  {profile.name}
                </Link>
                <span className="text-muted-foreground">{t.colClass}</span>
                <strong>{profile.gradYear}</strong>
              </div>
            ) : (
              <p className="text-base">{t.schoolOrganizer}</p>
            )}
          </section>
          <section className={cn(ui.panel, "gap-1.5 px-5 py-4.5")}>
            <h2>{t.audienceTitle}</h2>
            <strong className="text-base">{audience}</strong>
            <span className={ui.fieldHint}>{t.audienceNote}</span>
          </section>
          {event.status === "pending" && <ReviewForm id={id} t={t} />}
        </aside>
      </div>
    </>
  );
}
