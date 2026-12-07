"use client";

import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  Fragment,
  useCallback,
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  useTransition,
  type KeyboardEvent,
  type ReactNode,
} from "react";
import { ArrowDown, ArrowLeft, BellOff, Ellipsis, SendHorizontal } from "lucide-react";
import {
  answerRequest,
  blockPerson,
  deleteMessage,
  editMessage,
  leaveGroup,
  loadHeader,
  loadMessages,
  markRead,
  muteConversation,
  reportMessage,
  sendMessage,
} from "@/app/messages/actions";
import { format, type Locale } from "@/lib/i18n";
import {
  COUNTER_FROM,
  MAX_MESSAGE,
  dayLabel,
  errorKey,
  initials,
  mergeMessages,
  systemLine,
  thread,
  timeLabel,
  type ConversationHeader,
  type MessageRow,
  type MessagesStrings,
} from "@/lib/messages/format";
import { useLive } from "@/lib/messages/live";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/alumni/parts";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Textarea } from "@/components/ui/textarea";
import { ActionsMenu, type MenuAction } from "./ActionsMenu";

// A conversation (docs/design/messages.md §3, ADR 0026). The server page renders the newest page of messages; this
// keeps it current (live broadcasts, focus and a 15 s refresh), sends optimistically, and runs the menus. Every
// action is checked again by the database.

const PAGE = 50;
const EDIT_WINDOW_MS = 15 * 60_000;

type Outgoing = { key: string; body: string; failed: boolean };
type ErrorKey = keyof MessagesStrings["errors"];
type Dialog =
  | { kind: "delete"; id: string }
  | { kind: "report"; id: string }
  | { kind: "block" }
  | { kind: "leave" }
  | null;

export function Conversation({
  header: initialHeader,
  initial,
  school,
  logo,
  locale,
  t,
}: {
  header: ConversationHeader;
  initial: MessageRow[];
  school: string;
  logo: string | null;
  locale: Locale;
  t: MessagesStrings;
}) {
  const router = useRouter();
  const id = initialHeader.id;
  const [header, setHeader] = useState(initialHeader);
  const [messages, setMessages] = useState(initial);
  const [outgoing, setOutgoing] = useState<Outgoing[]>([]);
  const [hasMore, setHasMore] = useState(initial.length >= PAGE);
  const [loadingEarlier, setLoadingEarlier] = useState(false);
  const [error, setError] = useState<ErrorKey | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [editing, setEditing] = useState<{ id: string; body: string } | null>(null);
  const [dialog, setDialog] = useState<Dialog>(null);
  const [reason, setReason] = useState("");
  const [newBelow, setNewBelow] = useState(false);
  const [announce, setAnnounce] = useState("");
  const [pending, start] = useTransition();
  const menuButton = useRef<HTMLElement | null>(null);
  const atBottom = useRef(true);
  const lastSeenId = useRef<string | null>(null);
  const now = new Date();
  const isGroup = header.kind === "group";
  const requested = header.request_state === "pending";

  const scrollToEnd = useCallback((smooth = false) => {
    window.scrollTo({
      top: document.documentElement.scrollHeight,
      behavior: smooth ? "smooth" : "auto",
    });
    setNewBelow(false);
  }, []);

  // Open at the newest message; mark the conversation read (not a request: the sender learns nothing until accepted).
  useLayoutEffect(() => {
    window.scrollTo({ top: document.documentElement.scrollHeight });
  }, []);
  useEffect(() => {
    if (!requested) void markRead(id);
  }, [id, requested]);

  useEffect(() => {
    const onScroll = () => {
      const gap = document.documentElement.scrollHeight - window.scrollY - window.innerHeight;
      atBottom.current = gap < 160;
      if (atBottom.current) setNewBelow(false);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const refresh = useCallback(async () => {
    const [page, head] = await Promise.all([loadMessages(id), loadHeader(id)]);
    if (head.ok && head.data) setHeader(head.data);
    if (!head.ok || !head.data) {
      // Removed from the group, or the school turned messages off: the server page says why.
      router.refresh();
      return;
    }
    if (!page.ok) return;
    const fresh = page.data ?? [];
    setMessages((current) => mergeMessages(current, fresh));
    const latest = [...fresh].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    if (latest && latest.id !== lastSeenId.current) {
      const first = lastSeenId.current === null;
      lastSeenId.current = latest.id;
      if (!first && !latest.mine && !latest.system_event) {
        setAnnounce(`${latest.sender_name || t.someone}: ${latest.body ?? t.deleted}`);
        if (atBottom.current) requestAnimationFrame(() => scrollToEnd(true));
        else setNewBelow(true);
        if (head.data.request_state !== "pending") void markRead(id);
      }
    }
  }, [id, router, scrollToEnd, t.deleted, t.someone]);

  useEffect(() => {
    const latest = [...initial].sort((a, b) => b.created_at.localeCompare(a.created_at))[0];
    lastSeenId.current = latest?.id ?? "";
  }, [initial]);

  useLive([`conversation:${id}`], () => void refresh());

  useEffect(() => {
    if (!notice) return;
    const timer = window.setTimeout(() => setNotice(null), 4000);
    return () => window.clearTimeout(timer);
  }, [notice]);

  const run = (action: () => Promise<{ ok: boolean; error?: ErrorKey }>, after?: () => void) =>
    start(async () => {
      setError(null);
      const result = await action();
      if (!result.ok) setError(result.error ?? errorKey(undefined));
      else {
        after?.();
        await refresh();
      }
    });

  // Sending: the bubble shows at once, faded, then the saved copy replaces it; on failure "Not sent · Retry".
  const send = async (body: string, key = crypto.randomUUID()) => {
    setOutgoing((list) => [...list.filter((o) => o.key !== key), { key, body, failed: false }]);
    requestAnimationFrame(() => scrollToEnd(true));
    const result = await sendMessage(id, body);
    if (!result.ok) {
      setError(result.error);
      setOutgoing((list) => list.map((o) => (o.key === key ? { ...o, failed: true } : o)));
      return;
    }
    setError(null);
    await refresh();
    setOutgoing((list) => list.filter((o) => o.key !== key));
  };

  const ordered = thread(messages);
  const lastMine = [...ordered].reverse().find((m) => m.message.mine && !m.message.system_event);
  const seen =
    !isGroup && !!header.seen_at && !!lastMine && lastMine.message.created_at <= header.seen_at
      ? lastMine.message.id
      : null;
  const ours = (m: MessageRow) => m.mine || (header.as_staff && m.sent_as_school);
  const mutedUntil = header.muted_until ? new Date(header.muted_until) : null;
  const muted = !!mutedUntil && mutedUntil > now;

  const mute = (until: "8h" | "1w" | "always" | null) => run(() => muteConversation(id, until));
  const headerActions: MenuAction[] = [
    ...(muted
      ? [{ key: "unmute", label: t.unmute, onSelect: () => mute(null) }]
      : [
          { key: "mute-8h", label: t.mute8h, onSelect: () => mute("8h") },
          { key: "mute-1w", label: t.mute1w, onSelect: () => mute("1w") },
          { key: "mute-always", label: t.muteAlways, onSelect: () => mute("always") },
        ]),
    ...(isGroup
      ? [{ key: "info", label: t.info, onSelect: () => router.push(`/messages/${id}/info`) }]
      : []),
    ...(header.kind === "direct" && header.other_user_id
      ? [
          header.blocked
            ? {
                key: "unblock",
                label: t.unblock,
                onSelect: () => run(() => blockPerson(header.other_user_id, false)),
              }
            : {
                key: "block",
                label: t.block,
                danger: true,
                onSelect: () => setDialog({ kind: "block" }),
              },
        ]
      : []),
    ...(isGroup && !header.as_staff
      ? [
          {
            key: "leave",
            label: t.leave,
            danger: true,
            onSelect: () => setDialog({ kind: "leave" }),
          },
        ]
      : []),
  ];

  const messageActions = (m: MessageRow): MenuAction[] => {
    if (m.system_event || m.deleted) return [];
    const mine = m.mine;
    const recent = now.getTime() - new Date(m.created_at).getTime() < EDIT_WINDOW_MS;
    return [
      {
        key: "copy",
        label: t.copy,
        onSelect: () =>
          void navigator.clipboard?.writeText(m.body ?? "").then(() => setNotice(t.copied)),
      },
      ...(mine && recent
        ? [
            {
              key: "edit",
              label: t.edit,
              onSelect: () => setEditing({ id: m.id, body: m.body ?? "" }),
            },
          ]
        : []),
      ...(mine || (isGroup && header.is_admin)
        ? [
            {
              key: "delete",
              label: t.delete,
              danger: true,
              onSelect: () => setDialog({ kind: "delete", id: m.id }),
            },
          ]
        : []),
      ...(!mine && !ours(m)
        ? [
            {
              key: "report",
              label: t.report,
              onSelect: () => setDialog({ kind: "report", id: m.id }),
            },
          ]
        : []),
    ];
  };

  const title = header.title || t.formerMember;
  const schoolSide = header.kind === "school" && !header.as_staff;

  return (
    <main className="mx-auto flex w-full max-w-[760px] flex-col px-4 sm:px-6">
      <header className="-mx-4 flex items-center gap-3 border-b px-4 py-2.5 sm:-mx-6 sm:px-6">
        <Link
          href={header.as_staff && header.kind === "school" ? "/messages?box=school" : "/messages"}
          aria-label={t.back}
          className="grid size-10 shrink-0 place-items-center rounded-full hover:bg-muted focus-visible:outline-2 focus-visible:outline-brand"
        >
          <ArrowLeft size={20} aria-hidden />
        </Link>
        {schoolSide && logo ? (
          <Image
            src={logo}
            alt=""
            width={40}
            height={40}
            className="size-10 rounded-full border bg-white object-contain p-1"
          />
        ) : (
          <Avatar
            initials={initials(title)}
            size="sm"
            className={isGroup ? "bg-primary-tint text-primary" : undefined}
          />
        )}
        <div className="flex min-w-0 flex-1 flex-col">
          <h1 className="truncate text-lg leading-tight font-extrabold">{title}</h1>
          {isGroup && (
            <Link
              href={`/messages/${id}/info`}
              className="w-fit text-sm text-muted-foreground hover:underline"
            >
              {format(t.members, { count: header.member_count })}
            </Link>
          )}
        </div>
        {muted && <BellOff size={16} aria-label={t.mutedIcon} className="text-muted-foreground" />}
        {!requested && (
          <ActionsMenu
            label={t.more}
            icon={<Ellipsis size={20} aria-hidden />}
            actions={headerActions}
          />
        )}
      </header>

      {hasMore && (
        <div className="flex justify-center pt-4">
          <Button
            variant="ghost"
            size="sm"
            disabled={loadingEarlier}
            onClick={async () => {
              const oldest = [...messages].sort((a, b) =>
                a.created_at.localeCompare(b.created_at),
              )[0];
              if (!oldest) return;
              setLoadingEarlier(true);
              const before = document.documentElement.scrollHeight;
              const page = await loadMessages(id, oldest.created_at);
              setLoadingEarlier(false);
              if (!page.ok) return setError(page.error);
              const rows = page.data ?? [];
              setHasMore(rows.length >= PAGE);
              setMessages((current) => mergeMessages(current, rows));
              // Keep the reader where they were: the earlier messages go above.
              requestAnimationFrame(() =>
                window.scrollBy(0, document.documentElement.scrollHeight - before),
              );
            }}
          >
            {t.earlier}
          </Button>
        </div>
      )}

      <div role="log" aria-live="off" aria-label={t.log}>
        <ol className="flex flex-col gap-1 py-4">
          {ordered.map(({ message: m, newDay, startsRun }) => (
            <Fragment key={m.id}>
              {newDay && (
                <li className="my-3 text-center text-xs font-semibold text-muted-foreground">
                  {dayLabel(new Date(m.created_at), now, locale, t)}
                </li>
              )}
              {m.system_event ? (
                <li className="my-1 text-center text-xs text-muted-foreground">
                  {systemLine(m.system_event, m.system_user_name, t)}
                </li>
              ) : (
                <Bubble
                  message={m}
                  ours={ours(m)}
                  showName={
                    startsRun && !ours(m) && (isGroup || (header.as_staff && !m.sent_as_school))
                  }
                  byline={
                    m.sent_as_school && (!m.mine || header.as_staff)
                      ? format(t.fromSchool, { school, name: m.sender_name || "" }).replace(
                          / · $/,
                          "",
                        )
                      : null
                  }
                  seen={seen === m.id}
                  editing={editing?.id === m.id ? editing.body : null}
                  onEditChange={(body) => setEditing({ id: m.id, body })}
                  onEditCancel={() => setEditing(null)}
                  onEditSave={() => {
                    const body = editing?.body.trim() ?? "";
                    if (!body) return;
                    run(
                      () => editMessage(m.id, body),
                      () => setEditing(null),
                    );
                  }}
                  actions={messageActions(m)}
                  locale={locale}
                  t={t}
                />
              )}
            </Fragment>
          ))}
          {outgoing.map((o) => (
            <li key={o.key} className="flex flex-col items-end gap-1">
              <div
                className={cn(
                  "max-w-[80%] rounded-2xl rounded-br-md bg-brand px-3.5 py-2 whitespace-pre-wrap break-words text-white",
                  !o.failed && "opacity-60",
                )}
              >
                {o.body}
              </div>
              <span className="text-xs text-muted-foreground">
                {o.failed ? (
                  <>
                    <span className="text-destructive">{t.notSent}</span> ·{" "}
                    <button
                      type="button"
                      className="font-semibold underline"
                      onClick={() => void send(o.body, o.key)}
                    >
                      {t.retry}
                    </button>
                  </>
                ) : (
                  t.sending
                )}
              </span>
            </li>
          ))}
        </ol>
      </div>
      <p aria-live="polite" className="sr-only">
        {announce}
      </p>

      {newBelow && (
        <button
          type="button"
          onClick={() => scrollToEnd(true)}
          className="fixed bottom-40 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-sm font-semibold text-primary-foreground shadow-lg"
        >
          {t.newBelow}
          <ArrowDown size={16} aria-hidden />
        </button>
      )}

      <div className="composer-dock sticky z-20 -mx-4 flex flex-col gap-2 border-t bg-background px-4 pt-3 sm:-mx-6 sm:px-6">
        {error && (
          <Alert variant="error" role="alert">
            {t.errors[error]}
          </Alert>
        )}
        {notice && (
          <p role="status" className="text-sm text-muted-foreground">
            {notice}
          </p>
        )}
        {requested ? (
          <RequestBar
            name={title}
            pending={pending}
            t={t}
            onAnswer={(accept) =>
              run(
                () => answerRequest(id, accept),
                () => (accept ? undefined : router.push("/messages")),
              )
            }
            onBlock={() => setDialog({ kind: "block" })}
          />
        ) : header.can_send ? (
          <Composer onSend={(body) => void send(body)} t={t} />
        ) : (
          <p className="py-2 text-center text-sm text-muted-foreground">
            {header.blocked
              ? t.blockedNotice
              : header.announcements_only && !header.is_admin
                ? t.announcementsOnly
                : t.cannotSend}
          </p>
        )}
      </div>

      <ConfirmDialog
        open={dialog?.kind === "delete"}
        onOpenChange={(open) => !open && setDialog(null)}
        title={t.deleteTitle}
        description={t.deleteBody}
        confirmLabel={t.delete}
        cancelLabel={t.cancel}
        destructive
        returnFocus={menuButton}
        onConfirm={() => {
          if (dialog?.kind === "delete") run(() => deleteMessage(dialog.id));
        }}
      />
      <ConfirmDialog
        open={dialog?.kind === "block"}
        onOpenChange={(open) => !open && setDialog(null)}
        title={format(t.blockTitle, { name: title })}
        description={t.blockBody}
        confirmLabel={t.block}
        cancelLabel={t.cancel}
        destructive
        onConfirm={() => {
          if (!header.other_user_id) return;
          run(
            () => blockPerson(header.other_user_id, true),
            () => (requested ? router.push("/messages") : undefined),
          );
        }}
      />
      <ConfirmDialog
        open={dialog?.kind === "leave"}
        onOpenChange={(open) => !open && setDialog(null)}
        title={t.leaveTitle}
        description={t.leaveBody}
        confirmLabel={t.leave}
        cancelLabel={t.cancel}
        destructive
        onConfirm={() => run(() => leaveGroup(id))}
      />
      <ReportDialog
        open={dialog?.kind === "report"}
        reason={reason}
        onReason={setReason}
        t={t}
        onClose={() => setDialog(null)}
        onConfirm={() => {
          if (dialog?.kind !== "report") return;
          const message = dialog.id;
          run(
            () => reportMessage(message, reason),
            () => {
              setReason("");
              setNotice(t.reportSent);
            },
          );
        }}
      />
    </main>
  );
}

/** Links in a message are linked, never previewed (spec §3). */
function Linked({ text }: { text: string }) {
  const parts = text.split(/(https?:\/\/[^\s<]+[^\s<.,;:!?)\]'"])/g);
  return (
    <>
      {parts.map((part, index) =>
        index % 2 === 1 ? (
          <a
            key={index}
            href={part}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="underline underline-offset-2"
          >
            {part}
          </a>
        ) : (
          part
        ),
      )}
    </>
  );
}

function Bubble({
  message: m,
  ours,
  showName,
  byline,
  seen,
  editing,
  onEditChange,
  onEditCancel,
  onEditSave,
  actions,
  locale,
  t,
}: {
  message: MessageRow;
  ours: boolean;
  showName: boolean;
  byline: string | null;
  seen: boolean;
  editing: string | null;
  onEditChange: (body: string) => void;
  onEditCancel: () => void;
  onEditSave: () => void;
  actions: MenuAction[];
  locale: Locale;
  t: MessagesStrings;
}) {
  const when = timeLabel(new Date(m.created_at), locale);
  const sender = m.mine ? t.group.you : m.sender_name || t.formerMember;
  return (
    <li
      aria-label={`${sender}, ${when}`}
      className={cn(
        "group flex flex-col gap-0.5",
        ours ? "items-end" : "items-start",
        showName && "mt-2",
      )}
    >
      {showName && (
        <span className="px-1 text-xs font-semibold text-muted-foreground">
          {m.sender_name || t.formerMember}
        </span>
      )}
      <div
        className={cn(
          "flex max-w-[85%] items-center gap-1",
          ours ? "flex-row-reverse" : "flex-row",
        )}
      >
        {editing !== null ? (
          <div className="flex w-[min(520px,80vw)] flex-col gap-2">
            <Textarea
              value={editing}
              maxLength={MAX_MESSAGE}
              aria-label={t.edit}
              onChange={(event) => onEditChange(event.target.value)}
              className="min-h-20"
              autoFocus
            />
            <div className="flex justify-end gap-2">
              <Button variant="ghost" size="sm" onClick={onEditCancel}>
                {t.cancel}
              </Button>
              <Button size="sm" onClick={onEditSave} disabled={!editing.trim()}>
                {t.save}
              </Button>
            </div>
          </div>
        ) : (
          <div
            className={cn(
              "min-w-0 rounded-2xl px-3.5 py-2 whitespace-pre-wrap break-words",
              ours ? "rounded-br-md bg-brand text-white" : "rounded-bl-md bg-muted text-foreground",
              m.deleted && "bg-transparent italic text-muted-foreground ring-1 ring-border",
            )}
          >
            {m.deleted ? t.deleted : <Linked text={m.body ?? ""} />}
          </div>
        )}
        {actions.length > 0 && editing === null && (
          <ActionsMenu
            label={t.messageMenu}
            icon={<Ellipsis size={16} aria-hidden />}
            actions={actions}
            align={ours ? "end" : "start"}
            buttonClassName="size-8 opacity-100 sm:opacity-0 sm:group-hover:opacity-100 sm:focus-visible:opacity-100 sm:aria-expanded:opacity-100"
          />
        )}
      </div>
      <span className="px-1 text-[11px] text-muted-foreground tabular-nums">
        {byline && <>{byline} · </>}
        {when}
        {m.edited_at && !m.deleted && <> · {t.edited}</>}
        {seen && <> · {t.seen}</>}
      </span>
    </li>
  );
}

function Composer({ onSend, t }: { onSend: (body: string) => void; t: MessagesStrings }) {
  const [body, setBody] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const left = MAX_MESSAGE - body.length;

  // Grows from one line to six, then scrolls. scrollHeight leaves out the borders, so they are added back: without
  // them the box is always a hair short and shows a scroll bar. No scroll bar either way (spec §3: a chat field).
  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    el.style.height = "auto";
    const full = el.scrollHeight + el.offsetHeight - el.clientHeight;
    const max = 6 * 24 + 22;
    el.style.height = `${Math.min(full, max)}px`;
    el.style.overflowY = full > max ? "auto" : "hidden";
  }, [body]);

  const submit = () => {
    const text = body.trim();
    if (!text || text.length > MAX_MESSAGE) return;
    onSend(text);
    setBody("");
    field.current?.focus();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    // Enter sends with a keyboard and mouse; on touch screens Enter is a new line (spec §3).
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing &&
      window.matchMedia("(pointer: fine)").matches
    ) {
      event.preventDefault();
      submit();
    }
  };

  return (
    <form
      className="flex items-end gap-2"
      onSubmit={(event) => {
        event.preventDefault();
        submit();
      }}
    >
      <div className="flex min-w-0 flex-1 flex-col">
        <Textarea
          ref={field}
          rows={1}
          value={body}
          maxLength={MAX_MESSAGE}
          placeholder={t.composer}
          aria-label={t.composer}
          onChange={(event) => setBody(event.target.value)}
          onKeyDown={onKeyDown}
          className="min-h-11 resize-none overflow-hidden rounded-3xl py-2.5 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
        />
        {body.length >= COUNTER_FROM && (
          <span aria-live="polite" className="px-3 pt-1 text-xs text-muted-foreground tabular-nums">
            {format(t.charsLeft, { count: left })}
          </span>
        )}
      </div>
      <Button
        type="submit"
        size="icon"
        aria-label={t.send}
        disabled={!body.trim()}
        className="size-11 shrink-0 rounded-full"
      >
        <SendHorizontal size={20} aria-hidden />
      </Button>
    </form>
  );
}

function RequestBar({
  name,
  pending,
  t,
  onAnswer,
  onBlock,
}: {
  name: string;
  pending: boolean;
  t: MessagesStrings;
  onAnswer: (accept: boolean) => void;
  onBlock: () => void;
}) {
  return (
    <div className="flex flex-col gap-3 py-1 text-center">
      <p className="text-sm">
        <strong>{format(t.requestFrom, { name })}</strong>{" "}
        <span className="text-muted-foreground">{t.requestHint}</span>
      </p>
      <div className="flex flex-wrap justify-center gap-2">
        <Button onClick={() => onAnswer(true)} disabled={pending}>
          {t.accept}
        </Button>
        <Button variant="secondary" onClick={() => onAnswer(false)} disabled={pending}>
          {t.decline}
        </Button>
        <Button variant="ghost" className="text-destructive" onClick={onBlock} disabled={pending}>
          {t.block}
        </Button>
      </div>
    </div>
  );
}

function ReportDialog({
  open,
  reason,
  onReason,
  t,
  onClose,
  onConfirm,
}: {
  open: boolean;
  reason: string;
  onReason: (reason: string) => void;
  t: MessagesStrings;
  onClose: () => void;
  onConfirm: () => void;
}): ReactNode {
  if (!open) return null;
  return (
    <ConfirmDialog
      open
      onOpenChange={(value) => !value && onClose()}
      title={t.reportTitle}
      description={t.reportBody}
      confirmLabel={t.report}
      cancelLabel={t.cancel}
      onConfirm={onConfirm}
    >
      <Textarea
        value={reason}
        maxLength={500}
        aria-label={t.reportReason}
        placeholder={t.reportReason}
        onChange={(event) => onReason(event.target.value)}
        className="min-h-20"
      />
    </ConfirmDialog>
  );
}
