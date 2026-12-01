import Link from "next/link";
import { forbidden, redirect } from "next/navigation";
import { requireAccess } from "@/lib/auth/account";
import { classSummary } from "@/lib/events/data";
import { newEventValues } from "@/lib/events/form";
import { getServerTranslations } from "@/lib/i18n-server";
import { schoolBranding } from "@/lib/school";
import { cn } from "@/lib/utils";
import { frame, pageTitle, textLink } from "@/components/alumni/parts";
import { EventForm } from "@/components/events/EventForm";

// 3.8 Plan a reunion (EVT-02, EVT-07): any active alumnus starts an event; it goes to the school for review.
// A school admin plans from the admin side (A7.5), where events publish at once.

export default async function NewEvent({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { supabase, school, state } = await requireAccess("/posts/events/new");
  if (state.membership?.role === "school_admin") redirect("/admin/posts/events/new");
  const [p, { t: all }, summary] = await Promise.all([
    searchParams,
    getServerTranslations(),
    classSummary(supabase, school.id),
  ]);
  // Only active alumni may start an event (events.create); my_class_summary answers for them only.
  if (!summary) forbidden();
  const t = all.events;
  const kind = p.kind === "event" ? "other" : "reunion";

  return (
    <main className={cn(frame.stack, "max-w-[1120px] gap-5")}>
      <Link href="/posts" className={cn(textLink, "self-start text-base font-semibold")}>
        ← {t.back}
      </Link>
      <div className="flex flex-col gap-1.5">
        <h1 className={pageTitle}>{kind === "reunion" ? t.newReunionTitle : t.newEventTitle}</h1>
        <p className="max-w-[680px] text-md text-subtle-foreground">{t.formIntro}</p>
      </div>
      <EventForm
        values={newEventValues(kind, new Date())}
        mode="alumni"
        school={schoolBranding(school).shortName}
        defaultYear={summary.grad_year}
        t={t}
      />
    </main>
  );
}
