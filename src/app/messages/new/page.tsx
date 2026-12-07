import { notFound } from "next/navigation";
import { getServerTranslations } from "@/lib/i18n-server";
import { requireMessages } from "@/lib/messages/server";
import { cn } from "@/lib/utils";
import { frame, pageTitle } from "@/components/alumni/parts";
import { BackLink } from "@/components/messages/BackLink";
import { MessagesOff } from "@/components/messages/MessagesOff";
import { GroupForm } from "@/components/messages/GroupForm";

// New group (docs/design/messages.md §4): staff who moderate messages, or alumni where messages between alumni are
// on. create_group checks the same and adds only people who allow it.

export default async function NewGroup() {
  const { supabase, school, on, alumniOn, can, alumnus } = await requireMessages("/messages/new");
  const { t } = await getServerTranslations();
  if (!on) return <MessagesOff school={school.name} t={t.messages} />;
  const staff = can("messages.moderate");
  if (!staff && !(alumnus && alumniOn)) notFound();

  const events = staff
    ? await supabase
        .from("events")
        .select("id, title, starts_at")
        .eq("institution_id", school.id)
        .eq("status", "published")
        .order("starts_at", { ascending: false })
        .limit(50)
    : { data: [] };

  return (
    <main className={cn(frame.stack, "max-w-[640px] pb-16")}>
      <BackLink href="/messages">{t.messages.back}</BackLink>
      <h1 className={pageTitle}>{t.messages.group.title}</h1>
      <GroupForm
        staff={staff}
        events={(events.data ?? []).map((e) => ({ id: e.id, title: e.title }))}
        t={t.messages}
      />
    </main>
  );
}
