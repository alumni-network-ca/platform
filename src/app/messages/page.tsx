import Image from "next/image";
import Link from "next/link";
import { BellOff, MessageCircle, Settings } from "lucide-react";
import { getServerTranslations } from "@/lib/i18n-server";
import { format } from "@/lib/i18n";
import { inboxWhen, initials, previewText, type ConversationRow } from "@/lib/messages/format";
import { requireMessages } from "@/lib/messages/server";
import { schoolBranding } from "@/lib/school";
import { cn } from "@/lib/utils";
import { Avatar, frame, pageTitle } from "@/components/alumni/parts";
import { EmptyState } from "@/components/EmptyState";
import { Alert } from "@/components/ui/alert";
import { buttonVariants } from "@/components/ui/button";
import { ContactChoice } from "@/components/messages/ContactChoice";
import { MessagesOff } from "@/components/messages/MessagesOff";
import { InboxLive } from "@/components/messages/InboxLive";
import { InboxSearch } from "@/components/messages/InboxSearch";
import { NewMenu } from "@/components/messages/NewMenu";

// The inbox (docs/design/messages.md §2, ADR 0026): the person's conversations, newest first; staff also see the
// school inbox. Every row comes from list_conversations, which checks the school's switches and the person's access.

type Box = "mine" | "school" | "requests";

export default async function Messages({
  searchParams,
}: {
  searchParams: Promise<{ box?: string; error?: string }>;
}) {
  const { supabase, school, user, on, alumniOn, can, alumnus } = await requireMessages("/messages");
  const { locale, t: all } = await getServerTranslations();
  const t = all.messages;
  if (!on) return <MessagesOff school={school.name} t={t} />;

  const params = await searchParams;
  const inbox = can("messages.school");
  const box: Box =
    params.box === "school" && inbox ? "school" : params.box === "requests" ? "requests" : "mine";
  const [list, requests, settings] = await Promise.all([
    supabase.rpc("list_conversations", { p_inst: school.id, p_box: box }),
    alumniOn && alumnus
      ? supabase.rpc("list_conversations", { p_inst: school.id, p_box: "requests" })
      : Promise.resolve({ data: [], error: null }),
    supabase.rpc("my_message_settings", { p_inst: school.id }),
  ]);
  if (list.error) throw new Error(`Could not load the messages: ${list.error.message}`);
  const rows = list.data ?? [];
  const waiting = requests.data?.length ?? 0;
  const mine = settings.data?.[0];
  const { logo } = schoolBranding(school);
  const now = new Date();
  const canGroup = can("messages.moderate") || (alumnus && alumniOn);
  const findPeople = alumnus && alumniOn && box === "mine";
  const inboxList =
    rows.length === 0 ? (
      <EmptyState
        icon={box === "requests" ? BellOff : MessageCircle}
        title={box === "school" ? t.emptySchool : box === "requests" ? t.emptyRequests : t.empty}
      >
        {box === "mine" ? t.emptyBody : null}
      </EmptyState>
    ) : (
      <ul className="flex flex-col divide-y overflow-hidden rounded-lg border bg-card">
        {rows.map((row) => (
          <li key={row.id}>
            <Row row={row} box={box} logo={logo} now={now} locale={locale} t={t} />
          </li>
        ))}
      </ul>
    );

  return (
    <main className={cn(frame.stack, "max-w-[760px] pb-16")}>
      <InboxLive
        topics={[`inbox:${user.id}`, ...(box === "school" ? [`school-inbox:${school.id}`] : [])]}
      />
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className={pageTitle}>{box === "requests" ? t.requestsTitle : t.title}</h1>
        <div className="flex flex-wrap items-center gap-2">
          <NewMenu school={!!alumnus} direct={findPeople} group={!!canGroup} t={t} />
          {alumnus && (
            <Link
              href="/messages/settings"
              aria-label={t.contact.settings}
              className={buttonVariants({ variant: "ghost", size: "icon-sm" })}
            >
              <Settings size={18} aria-hidden />
            </Link>
          )}
        </div>
      </div>

      {params.error && (
        <Alert variant="error" role="alert">
          {t.errors[params.error as keyof typeof t.errors] ?? t.errors.failed}
        </Alert>
      )}

      {alumnus && mine && !mine.chosen && (
        <ContactChoice initial={mine.contact} t={t} card alumniOn={alumniOn} />
      )}

      {(inbox || waiting > 0 || box === "requests") && (
        <nav aria-label={t.boxes} className="flex flex-wrap gap-2">
          {(
            [
              ...(inbox ? [["school", t.tabSchool] as const] : []),
              ["mine", inbox ? t.tabMine : t.title] as const,
              ...(waiting > 0 || box === "requests"
                ? [["requests", format(t.requests, { count: waiting })] as const]
                : []),
            ] as const
          ).map(([key, label]) => (
            <Link
              key={key}
              href={key === "mine" ? "/messages" : `/messages?box=${key}`}
              aria-current={box === key ? "page" : undefined}
              className="rounded-full border px-3.5 py-1.5 text-sm font-semibold hover:bg-muted aria-[current=page]:border-primary aria-[current=page]:bg-primary aria-[current=page]:text-primary-foreground"
            >
              {label}
            </Link>
          ))}
        </nav>
      )}

      {box === "requests" ? (
        inboxList
      ) : (
        <InboxSearch
          chats={rows.map((row) => ({
            id: row.id,
            title: row.title ?? "",
            kind: row.kind,
            other_user_id: row.other_user_id,
          }))}
          findPeople={findPeople}
          t={t}
        >
          {inboxList}
        </InboxSearch>
      )}
    </main>
  );
}

function Row({
  row,
  box,
  logo,
  now,
  locale,
  t,
}: {
  row: ConversationRow;
  box: Box;
  logo: string | null;
  now: Date;
  locale: "en" | "fr";
  t: Awaited<ReturnType<typeof getServerTranslations>>["t"]["messages"];
}) {
  const unread = row.unread > 0 || box === "requests";
  const schoolSide = row.kind === "school" && box !== "school";
  return (
    <Link
      href={`/messages/${row.id}`}
      className={cn(
        "flex items-center gap-3 px-4 py-3.5 hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand",
        unread && "bg-primary-tint/30",
      )}
    >
      {schoolSide && logo ? (
        <Image
          src={logo}
          alt=""
          width={46}
          height={46}
          className="size-[46px] rounded-full border bg-white object-contain p-1"
        />
      ) : (
        <Avatar
          initials={initials(row.title || "?")}
          className={row.kind === "group" ? "bg-primary-tint text-primary" : undefined}
        />
      )}
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="flex items-baseline justify-between gap-2">
          <span className={cn("truncate", unread ? "font-extrabold" : "font-semibold")}>
            {row.title || t.formerMember}
          </span>
          <span className="shrink-0 text-xs text-muted-foreground tabular-nums">
            {inboxWhen(new Date(row.last_message_at), now, locale, t)}
          </span>
        </span>
        <span className="flex items-center justify-between gap-2">
          <span
            className={cn("truncate text-sm", unread ? "text-foreground" : "text-muted-foreground")}
          >
            {row.kind === "group" && row.member_count > 0 && !row.last_body && !row.last_system
              ? format(t.members, { count: row.member_count })
              : previewText(row, t)}
          </span>
          <span className="flex shrink-0 items-center gap-1.5">
            {row.muted && (
              <BellOff size={14} aria-label={t.mutedIcon} className="text-muted-foreground" />
            )}
            {row.unread > 0 && (
              <span className="min-w-5 rounded-full bg-primary px-1.5 text-center text-xs font-bold text-primary-foreground tabular-nums">
                <span className="sr-only">{t.unreadDot}: </span>
                {row.unread > 9 ? "9+" : row.unread}
              </span>
            )}
          </span>
        </span>
      </span>
    </Link>
  );
}
