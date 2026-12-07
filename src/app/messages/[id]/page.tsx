import { notFound } from "next/navigation";
import { getServerTranslations } from "@/lib/i18n-server";
import { requireMessages } from "@/lib/messages/server";
import { schoolBranding } from "@/lib/school";
import { MessagesOff } from "@/components/messages/MessagesOff";
import { Conversation } from "@/components/messages/Conversation";

// A conversation (docs/design/messages.md §3, ADR 0026). get_conversation and get_messages decide access: a member,
// or staff with the school inbox for a school conversation. Anything else is a 404, so ids reveal nothing.

export default async function ConversationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const { supabase, school, on } = await requireMessages(`/messages/${id}`);
  const { locale, t } = await getServerTranslations();
  if (!on) return <MessagesOff school={school.name} t={t.messages} />;
  if (!/^[0-9a-f-]{36}$/i.test(id)) notFound();

  const [header, messages] = await Promise.all([
    supabase.rpc("get_conversation", { p_conv: id }),
    supabase.rpc("get_messages", { p_conv: id }),
  ]);
  const conversation = header.data?.[0];
  if (header.error || messages.error || !conversation) notFound();

  return (
    <Conversation
      key={id}
      header={conversation}
      initial={messages.data ?? []}
      school={school.name}
      logo={schoolBranding(school).logo}
      locale={locale}
      t={t.messages}
    />
  );
}
