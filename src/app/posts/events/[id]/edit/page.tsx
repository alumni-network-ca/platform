import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { requireAccess } from "@/lib/auth/account";
import { classSummary, eventById, organizersOf } from "@/lib/events/data";
import { eventValues } from "@/lib/events/form";
import { getServerTranslations } from "@/lib/i18n-server";
import { schoolBranding } from "@/lib/school";
import { cn } from "@/lib/utils";
import { frame, pageTitle, textLink } from "@/components/alumni/parts";
import { EventForm } from "@/components/events/EventForm";

// Editing an event (EVT-02): its organizers only, until it is cancelled. School admins edit from A7.5.

export default async function EditEvent({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/.test(id)) notFound();
  const { supabase, school, user, state } = await requireAccess(`/posts/events/${id}/edit`);
  if (state.membership?.role === "school_admin") redirect(`/admin/posts/events/${id}`);
  const [{ t: all }, event, summary] = await Promise.all([
    getServerTranslations(),
    eventById(supabase, school.id, id),
    classSummary(supabase, school.id),
  ]);
  if (!event || event.status === "cancelled") notFound();
  const team = (await organizersOf(supabase, school.id, [id])).get(id) ?? [];
  if (!team.some((o) => o.userId === user.id)) notFound();
  const t = all.events;

  return (
    <main className={cn(frame.stack, "max-w-[1120px] gap-5")}>
      <Link
        href={`/posts/events/${id}`}
        className={cn(textLink, "self-start text-base font-semibold")}
      >
        ← {t.backToEvent}
      </Link>
      <h1 className={pageTitle}>{t.editTitle}</h1>
      <EventForm
        values={await eventValues(
          supabase,
          school.id,
          event,
          team.map((o) => o.userId),
          user.id,
          t.privateProfile,
        )}
        mode="alumni"
        school={schoolBranding(school).shortName}
        defaultYear={summary?.grad_year ?? null}
        t={t}
      />
    </main>
  );
}
