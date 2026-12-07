import { notFound } from "next/navigation";
import { getServerTranslations } from "@/lib/i18n-server";
import { requireMessages } from "@/lib/messages/server";
import { cn } from "@/lib/utils";
import { frame, pageTitle } from "@/components/alumni/parts";
import { BackLink } from "@/components/messages/BackLink";
import { MessagesOff } from "@/components/messages/MessagesOff";
import { GroupInfo } from "@/components/messages/GroupInfo";

// Group info (docs/design/messages.md §5): members, and for group admins editing, adding and removing. The
// database decides who sees it (members) and who may change it (group admins).

export default async function GroupInfoPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, school, on } = await requireMessages(`/messages/${id}/info`);
  const { t } = await getServerTranslations();
  if (!on) return <MessagesOff school={school.name} t={t.messages} />;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const [header, members] = await Promise.all([
    supabase.rpc("get_conversation", { p_conv: id }),
    supabase.rpc("group_members", { p_conv: id }),
  ]);
  const group = header.data?.[0];
  if (!group || group.kind !== "group" || members.error) notFound();
  const list = [...(members.data ?? [])].sort(
    (a, b) => Number(b.is_admin) - Number(a.is_admin) || a.name.localeCompare(b.name),
  );

  return (
    <main className={cn(frame.stack, "max-w-[640px] pb-16")}>
      <BackLink href={`/messages/${id}`}>{group.title}</BackLink>
      <h1 className={pageTitle}>{t.messages.group.infoTitle}</h1>
      <GroupInfo group={group} members={list} t={t.messages} />
    </main>
  );
}
