import Link from "next/link";
import { requireStaff } from "@/lib/auth/staff";
import { newEventValues } from "@/lib/events/form";
import { getServerTranslations } from "@/lib/i18n-server";
import { schoolBranding } from "@/lib/school";
import { ui } from "@/components/admin/parts";
import { EventForm } from "@/components/events/EventForm";
import { EventTag } from "@/components/events/parts";

// A7.5 New event (EVT-02, EVT-07): a school admin's event publishes at once; organizers are optional (appointed
// alumni), or none for an event organized by the school.

export default async function AdminNewEvent() {
  const { school } = await requireStaff("/admin/posts", "events.manage");
  const { t: all } = await getServerTranslations();
  const t = all.events;
  return (
    <>
      <Link href="/admin/posts" className={ui.backLink}>
        ← {all.posts.adminTitle}
      </Link>
      <div className={ui.shellTitle}>
        <div>
          <div className="mb-1.5">
            <EventTag label={t.tag} />
          </div>
          <h1>{t.adminNewTitle}</h1>
          <p>{t.newEventHint}</p>
        </div>
      </div>
      <EventForm
        values={newEventValues("other", new Date())}
        mode="admin"
        school={schoolBranding(school).shortName}
        defaultYear={null}
        t={t}
      />
    </>
  );
}
