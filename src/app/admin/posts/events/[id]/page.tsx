import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireStaff } from "@/lib/auth/staff";
import { eventById, organizersOf } from "@/lib/events/data";
import { eventValues } from "@/lib/events/form";
import { eventState } from "@/lib/events/events";
import { getServerTranslations } from "@/lib/i18n-server";
import { schoolBranding } from "@/lib/school";
import { ui } from "@/components/admin/parts";
import { EventForm } from "@/components/events/EventForm";
import { Alert } from "@/components/ui/alert";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { CancelEvent } from "@/app/posts/events/[id]/manage/CancelEvent";
import { OwnerActions } from "@/app/posts/events/[id]/OwnerActions";

// A7.5 An event, for a school admin (EVT-02): edit it, see who's coming, cancel it. A pending alumni event goes to
// the review page first (A7.6).

export default async function AdminEvent({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { supabase, school } = await requireStaff("/admin/posts", "events.manage");
  const [p, { t: all }, event] = await Promise.all([
    searchParams,
    getServerTranslations(),
    eventById(supabase, school.id, id),
  ]);
  if (!event) notFound();
  if (event.status === "pending" && !p.saved) redirect(`/admin/posts/events/${id}/review`);
  const t = all.events;
  const team = (await organizersOf(supabase, school.id, [id])).get(id) ?? [];
  const state = eventState(event, new Date());
  const outcome = p.saved && p.saved in t.outcomes ? (p.saved as keyof typeof t.outcomes) : null;
  const live = event.status === "published" || event.status === "cancelled";

  return (
    <>
      <Link href="/admin/posts?kind=event" className={ui.backLink}>
        ← {all.posts.adminTitle}
      </Link>
      <div className={ui.shellTitle}>
        <div>
          <div className="mb-1.5 flex items-center gap-2">
            <Badge variant={state === "published" ? "success" : "neutral"}>{t.states[state]}</Badge>
            {event.edited_after_review && <Badge variant="warning">{t.editedAfterReview}</Badge>}
          </div>
          <h1>{event.status === "cancelled" ? event.title : t.adminEditTitle}</h1>
        </div>
        <div className={ui.adminActions}>
          <Button asChild variant="secondary">
            <Link href={`/posts/events/${id}`}>{t.viewEvent}</Link>
          </Button>
          {live && (
            <Button asChild variant="secondary">
              <Link href={`/posts/events/${id}/manage`}>{t.seeAnswers}</Link>
            </Button>
          )}
          {event.status === "published" && (
            <CancelEvent id={id} title={event.title} from="admin" t={t} />
          )}
          <OwnerActions
            id={id}
            from="admin"
            canSend={false}
            canWithdraw={["draft", "rejected"].includes(event.status)}
            sendLabel={t.sendAdmin}
            t={t}
          />
        </div>
      </div>
      {outcome && (
        <Alert variant={outcome === "error" ? "error" : "success"} role="status">
          {t.outcomes[outcome]}
        </Alert>
      )}
      {event.status !== "cancelled" && (
        <EventForm
          values={await eventValues(
            supabase,
            school.id,
            event,
            team.map((o) => o.userId),
            null,
            t.privateProfile,
          )}
          mode="admin"
          school={schoolBranding(school).shortName}
          defaultYear={null}
          t={t}
        />
      )}
    </>
  );
}
