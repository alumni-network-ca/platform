import { notFound } from "next/navigation";
import { getServerTranslations } from "@/lib/i18n-server";
import { requireMessages } from "@/lib/messages/server";
import { cn } from "@/lib/utils";
import { frame, pageTitle } from "@/components/alumni/parts";
import { BackLink } from "@/components/messages/BackLink";
import { BlockedList, ContactChoice, SeenSwitch } from "@/components/messages/ContactChoice";
import { MessagesOff } from "@/components/messages/MessagesOff";

// Message settings (docs/design/messages.md §6a): who can message me (Nobody by default, Law 25 s. 9.1), "Seen",
// and blocked people. Alumni only: staff are reachable through the school inbox and their groups.

export default async function MessageSettings() {
  const { supabase, school, on, alumniOn, alumnus } = await requireMessages("/messages/settings");
  const { t: all } = await getServerTranslations();
  const t = all.messages;
  if (!on) return <MessagesOff school={school.name} t={t} />;
  if (!alumnus) notFound();

  const [settings, blocks] = await Promise.all([
    supabase.rpc("my_message_settings", { p_inst: school.id }),
    supabase.rpc("my_blocks", { p_inst: school.id }),
  ]);
  const mine = settings.data?.[0];

  return (
    <main className={cn(frame.stack, "max-w-[640px] pb-16")}>
      <BackLink href="/settings">{all.settings.back}</BackLink>
      <h1 className={pageTitle}>{t.contact.settings}</h1>
      <ContactChoice initial={mine?.contact ?? "nobody"} t={t} alumniOn={alumniOn} />
      <div className="rounded-lg border bg-card p-4">
        <SeenSwitch initial={mine?.show_seen ?? true} t={t} />
      </div>
      <section className="flex flex-col gap-3">
        <h2 className="text-lg font-bold">{t.contact.blocked}</h2>
        <BlockedList people={blocks.data ?? []} t={t} />
      </section>
    </main>
  );
}
