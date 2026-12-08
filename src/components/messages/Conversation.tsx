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
  loadConversation,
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
/** How far a swipe slides the bubbles to show the times. */
const REVEAL_PX = 64;
const EDIT_WINDOW_MS = 15 * 60_000;

/** The screen's header, thread and composer share one centred column; their borders run edge to edge. */
const inner = "mx-auto w-full max-w-[760px] px-4 sm:px-6";

/**
 * Fits the conversation to what is visible (docs/design/messages.md §3). The page itself doesn't scroll (globals.css,
 * `.chat-screen`): the screen fills the window under the nav bar. While the on-screen keyboard is up, the screen
 * shrinks to the part of the window above it, so the composer sits right on the keyboard and the newest message just
 * above it; iOS's own shift of the page to reveal the field is undone. `onResize` keeps the thread at its end.
 */
function useChatViewport(screen: React.RefObject<HTMLElement | null>, onResize: () => void) {
  const resized = useRef(onResize);
  useEffect(() => {
    resized.current = onResize;
  });
  useEffect(() => {
    const el = screen.current;
    const view = window.visualViewport;
    if (!el) return;
    const root = document.documentElement;
    let lastSize = "";
    // Only what changed is written: iOS sends viewport events while typing, and restyling the screen on each one
    // is wasted work at best.
    const set = (name: string, value: string | null) => {
      if (el.style.getPropertyValue(name) === (value ?? "")) return;
      if (value === null) el.style.removeProperty(name);
      else el.style.setProperty(name, value);
    };
    const fit = () => {
      set("--chat-top", `${el.offsetTop}px`);
      // Zoomed in (a browser tab keeps pinch zoom, WCAG 1.4.4): the reader pans the page, leave it be.
      if (!view || view.scale > 1.01) return;
      // The keyboard takes a third of the screen or more; a browser's bars coming and going are far less.
      const keyboard = root.clientHeight - view.height > 120;
      if (root.hasAttribute("data-chat-keyboard") !== keyboard) {
        root.toggleAttribute("data-chat-keyboard", keyboard);
      }
      const shifted = window.scrollY !== 0;
      if (shifted) window.scrollTo({ top: 0, behavior: "instant" });
      // The visible part ends at the visual viewport's bottom, which iOS can pan down (offsetTop) on top of any page
      // scroll. Without it the composer sat under the keyboard by that much, so iOS scrolled to the caret on every
      // letter and the page was snapped back: a flicker per keystroke.
      set("--chat-vh", keyboard ? `${view.offsetTop + view.height}px` : null);
      // Keep the thread at its end when the screen's size changed (keyboard, rotation, browser bars).
      const size = `${view.height}x${window.innerWidth}x${root.clientHeight}`;
      if (size !== lastSize || shifted) {
        lastSize = size;
        requestAnimationFrame(() => resized.current());
      }
    };
    fit();
    view?.addEventListener("resize", fit);
    view?.addEventListener("scroll", fit);
    window.addEventListener("resize", fit);
    return () => {
      view?.removeEventListener("resize", fit);
      view?.removeEventListener("scroll", fit);
      window.removeEventListener("resize", fit);
      root.removeAttribute("data-chat-keyboard");
    };
  }, [screen]);
}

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
  logo,
  locale,
  t,
}: {
  header: ConversationHeader;
  initial: MessageRow[];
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

  // The thread scrolls inside the screen, not the page: the header and the composer stay put, and the composer sits
  // on the keyboard (useChatViewport).
  const screenRef = useRef<HTMLElement>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const scrollToEnd = useCallback((smooth = false) => {
    const el = scroller.current;
    el?.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
    setNewBelow(false);
  }, []);
  useChatViewport(screenRef, () => {
    if (atBottom.current) scrollToEnd();
  });

  // Open at the newest message; mark the conversation read (not a request: the sender learns nothing until accepted).
  useLayoutEffect(() => {
    const el = scroller.current;
    if (el) el.scrollTop = el.scrollHeight;
  }, []);
  useEffect(() => {
    if (!requested) void markRead(id);
  }, [id, requested]);

  useEffect(() => {
    const el = scroller.current;
    if (!el) return;
    const onScroll = () => {
      atBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 160;
      if (atBottom.current) setNewBelow(false);
    };
    onScroll();
    el.addEventListener("scroll", onScroll, { passive: true });
    return () => el.removeEventListener("scroll", onScroll);
  }, []);

  const load = useCallback(async () => {
    const { page, head } = await loadConversation(id);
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

  // One refresh at a time, plus one more pass if anything asked meanwhile. Server actions run one after another and
  // a navigation waits behind them: a refresh per send and per live broadcast piled up while Send was tapped
  // quickly, so new messages seemed stuck and Back did nothing until the queue drained. Callers get a promise that
  // settles once a pass started after their call has finished.
  const refreshing = useRef<Promise<void> | null>(null);
  const again = useRef(false);
  const refresh = useCallback((): Promise<void> => {
    if (refreshing.current) {
      again.current = true;
      return refreshing.current;
    }
    const passes = async () => {
      do {
        again.current = false;
        await load();
      } while (again.current);
    };
    const running = passes().finally(() => {
      refreshing.current = null;
    });
    refreshing.current = running;
    return running;
  }, [load]);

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

  // Phones: swiping the thread left brings in each message's time (spec §3). The offset goes straight to a CSS
  // variable, so a swipe re-renders nothing.
  const threadRef = useRef<HTMLDivElement>(null);
  const drag = useRef<{ x: number; y: number; horizontal: boolean | null } | null>(null);
  const swipe = {
    start: (event: React.TouchEvent) => {
      const touch = event.touches[0];
      if (touch && event.touches.length === 1)
        drag.current = { x: touch.clientX, y: touch.clientY, horizontal: null };
    },
    move: (event: React.TouchEvent) => {
      const touch = event.touches[0];
      const start = drag.current;
      const el = threadRef.current;
      if (!touch || !start || !el) return;
      const dx = touch.clientX - start.x;
      const dy = touch.clientY - start.y;
      if (start.horizontal === null && Math.max(Math.abs(dx), Math.abs(dy)) > 8) {
        start.horizontal = Math.abs(dx) > Math.abs(dy);
        if (start.horizontal) el.dataset.dragging = "";
      }
      if (!start.horizontal) return;
      // Follows the finger up to the times' width, then resists.
      const pull = Math.min(0, dx);
      const reveal = pull > -REVEAL_PX ? pull : -REVEAL_PX + (pull + REVEAL_PX) / 4;
      el.style.setProperty("--reveal", `${reveal}px`);
    },
    end: () => {
      const el = threadRef.current;
      drag.current = null;
      if (!el) return;
      delete el.dataset.dragging;
      el.style.setProperty("--reveal", "0px");
    },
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
    <main ref={screenRef} className="chat-screen flex flex-col">
      <header className={cn(inner, "flex shrink-0 items-center gap-3 border-b py-2.5")}>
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

      <div className="relative min-h-0 flex-1">
        <div ref={scroller} className="absolute inset-0 overflow-y-auto overscroll-contain">
          <div className={inner}>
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
                    const before = scroller.current?.scrollHeight ?? 0;
                    const page = await loadMessages(id, oldest.created_at);
                    setLoadingEarlier(false);
                    if (!page.ok) return setError(page.error);
                    const rows = page.data ?? [];
                    setHasMore(rows.length >= PAGE);
                    setMessages((current) => mergeMessages(current, rows));
                    // Keep the reader where they were: the earlier messages go above.
                    requestAnimationFrame(() =>
                      scroller.current?.scrollBy(0, scroller.current.scrollHeight - before),
                    );
                  }}
                >
                  {t.earlier}
                </Button>
              </div>
            )}

            <div
              ref={threadRef}
              role="log"
              aria-live="off"
              aria-label={t.log}
              className="thread"
              onTouchStart={swipe.start}
              onTouchMove={swipe.move}
              onTouchEnd={swipe.end}
              onTouchCancel={swipe.end}
            >
              <ol className="flex flex-col py-4">
                {ordered.map(({ message: m, newDay, timeBreak, startsRun, endsRun }) => (
                  <Fragment key={m.id}>
                    {timeBreak && (
                      // Laptops: a heading at each new day or after a pause ("Today 14:02"). Phones: only the day; the
                      // times come in with a swipe.
                      <li
                        className={cn(
                          "mt-4 mb-1 text-center text-[11px] text-muted-foreground",
                          !newDay && "pointer-coarse:hidden",
                        )}
                      >
                        <span className="font-semibold">
                          {dayLabel(new Date(m.created_at), now, locale, t)}
                        </span>
                        <span className="pointer-coarse:hidden">
                          {" "}
                          {timeLabel(new Date(m.created_at), locale)}
                        </span>
                      </li>
                    )}
                    {m.system_event ? (
                      <li className="my-2 text-center text-[11px] text-muted-foreground">
                        {systemLine(m.system_event, m.system_user_name, t)}
                      </li>
                    ) : (
                      <Bubble
                        message={m}
                        ours={ours(m)}
                        // One-to-one conversations need no names (spec §3); groups name each run's sender.
                        showName={isGroup && startsRun && !m.mine}
                        startsRun={startsRun}
                        tail={endsRun}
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
                {outgoing.map((o, index) => (
                  <li key={o.key} className="mt-0.5 flex flex-col items-end">
                    <div className="thread-shift flex max-w-[78%] justify-end sm:max-w-[65%]">
                      <div
                        data-side="mine"
                        className={cn(
                          "relative min-w-0 rounded-[18px] bg-brand px-3 py-[7px] leading-snug whitespace-pre-wrap break-words text-white",
                          index === outgoing.length - 1 && "bubble-tail",
                          !o.failed && "opacity-60",
                        )}
                      >
                        {o.body}
                      </div>
                    </div>
                    {o.failed ? (
                      <span className="mt-0.5 px-1 text-[11px] text-muted-foreground">
                        <span className="text-destructive">{t.notSent}</span> ·{" "}
                        <button
                          type="button"
                          className="font-semibold underline"
                          onClick={() => void send(o.body, o.key)}
                        >
                          {t.retry}
                        </button>
                      </span>
                    ) : (
                      <span className="sr-only">{t.sending}</span>
                    )}
                  </li>
                ))}
              </ol>
            </div>
          </div>
        </div>

        {newBelow && (
          <button
            type="button"
            onClick={() => scrollToEnd(true)}
            className="absolute bottom-3 left-1/2 z-30 flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-primary px-3.5 py-1.5 text-sm font-semibold text-primary-foreground shadow-lg"
          >
            {t.newBelow}
            <ArrowDown size={16} aria-hidden />
          </button>
        )}
      </div>
      <p aria-live="polite" className="sr-only">
        {announce}
      </p>

      <div className={cn(inner, "composer-dock flex shrink-0 flex-col gap-2 border-t pt-3")}>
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

const LONG_PRESS_MS = 450;

function Bubble({
  message: m,
  ours,
  showName,
  startsRun,
  tail,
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
  startsRun: boolean;
  tail: boolean;
  seen: boolean;
  editing: string | null;
  onEditChange: (body: string) => void;
  onEditCancel: () => void;
  onEditSave: () => void;
  actions: MenuAction[];
  locale: Locale;
  t: MessagesStrings;
}) {
  const [menu, setMenu] = useState(false);
  const press = useRef<{ timer: number; x: number; y: number } | null>(null);
  const when = timeLabel(new Date(m.created_at), locale);
  const sender = m.mine ? t.group.you : m.sender_name || t.formerMember;
  const hasMenu = actions.length > 0 && editing === null;

  // Phones: a long press opens the message's menu, as in Messages. A move (scrolling, swiping) cancels it.
  const cancelPress = () => {
    if (press.current) window.clearTimeout(press.current.timer);
    press.current = null;
  };
  const onPointerDown = (event: React.PointerEvent) => {
    if (!hasMenu || event.pointerType !== "touch") return;
    const { clientX: x, clientY: y } = event;
    press.current = {
      x,
      y,
      timer: window.setTimeout(() => {
        press.current = null;
        navigator.vibrate?.(10);
        setMenu(true);
      }, LONG_PRESS_MS),
    };
  };
  const onPointerMove = (event: React.PointerEvent) => {
    const start = press.current;
    if (start && Math.hypot(event.clientX - start.x, event.clientY - start.y) > 8) cancelPress();
  };

  return (
    <li
      aria-label={`${sender}, ${when}`}
      className={cn(
        "group flex flex-col",
        ours ? "items-end" : "items-start",
        startsRun ? "mt-2" : "mt-0.5",
        // An open menu sits above the bubbles that follow.
        menu && "relative z-30",
      )}
    >
      {showName && (
        <span className="mb-0.5 px-3 text-[11px] text-muted-foreground">
          {m.sender_name || t.formerMember}
        </span>
      )}
      <div
        className={cn(
          "relative flex w-full items-center gap-1",
          ours ? "flex-row-reverse" : "flex-row",
        )}
      >
        <div
          className={cn(
            "relative flex max-w-[78%] items-center gap-1 sm:max-w-[65%]",
            ours ? "thread-shift flex-row-reverse" : "flex-row",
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
              data-side={ours ? "mine" : "theirs"}
              // The exact time and sender on hover, where the headings group the times.
              title={`${sender} · ${when}`}
              onPointerDown={onPointerDown}
              onPointerMove={onPointerMove}
              onPointerUp={cancelPress}
              onPointerCancel={cancelPress}
              onContextMenu={(event) => {
                if (!hasMenu) return;
                event.preventDefault();
                setMenu(true);
              }}
              className={cn(
                "relative min-w-0 rounded-[18px] px-3 py-[7px] leading-snug whitespace-pre-wrap break-words transition-transform",
                ours ? "bg-brand text-white" : "bg-[#e9e9eb] text-foreground",
                tail && !m.deleted && "bubble-tail",
                m.deleted && "bg-transparent text-muted-foreground italic ring-1 ring-border",
                menu && "scale-[0.97]",
              )}
            >
              {m.deleted ? t.deleted : <Linked text={m.body ?? ""} />}
            </div>
          )}
          {hasMenu && (
            <ActionsMenu
              label={t.messageMenu}
              icon={<Ellipsis size={16} aria-hidden />}
              actions={actions}
              align={ours ? "end" : "start"}
              open={menu}
              onOpenChange={setMenu}
              // Phones: the menu opens under the bubble, on its side, so it stays on screen.
              className={cn(
                "pointer-coarse:absolute pointer-coarse:top-full pointer-coarse:mt-1",
                ours ? "pointer-coarse:right-0" : "pointer-coarse:left-0",
              )}
              // Laptops: the button shows on hover or focus. Phones: a long press; the button stays for screen
              // readers only.
              buttonClassName="size-8 opacity-0 group-hover:opacity-100 focus-visible:opacity-100 aria-expanded:opacity-100 pointer-coarse:sr-only"
            />
          )}
        </div>
        <span
          aria-hidden
          className="thread-time px-2 text-[11px] text-muted-foreground tabular-nums pointer-fine:hidden"
        >
          {when}
        </span>
      </div>
      {(seen || (m.edited_at && !m.deleted)) && (
        <span className="thread-shift mt-0.5 px-1 text-[11px] text-muted-foreground">
          {m.edited_at && !m.deleted && t.edited}
          {m.edited_at && !m.deleted && seen && " · "}
          {seen && <span className="font-semibold">{t.seen}</span>}
        </span>
      )}
    </li>
  );
}

function Composer({ onSend, t }: { onSend: (body: string) => void; t: MessagesStrings }) {
  const [body, setBody] = useState("");
  const field = useRef<HTMLTextAreaElement>(null);
  const lastLength = useRef(0);
  const left = MAX_MESSAGE - body.length;

  // Grows from one line to six, then scrolls. scrollHeight leaves out the borders, so they are added back: without
  // them the box is always a hair short and shows a scroll bar. No scroll bar either way (spec §3: a chat field).
  // The box is only collapsed to measure when text got shorter: collapsing a focused field on every keystroke makes
  // iOS re-scroll to the caret, which flickered the screen. The height is only written when it changes.
  useLayoutEffect(() => {
    const el = field.current;
    if (!el) return;
    const shrank = body.length < lastLength.current;
    lastLength.current = body.length;
    const before = el.style.height;
    if (shrank) el.style.height = "auto";
    const full = el.scrollHeight + el.offsetHeight - el.clientHeight;
    const max = 6 * 24 + 22;
    const height = `${Math.min(full, max)}px`;
    if (shrank || height !== before) el.style.height = height;
    const overflow = full > max ? "auto" : "hidden";
    if (el.style.overflowY !== overflow) el.style.overflowY = overflow;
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
        onPointerDown={(event) => {
          if (document.activeElement === field.current) event.preventDefault();
        }}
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
