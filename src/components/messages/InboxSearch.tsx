"use client";

import { useEffect, useState, type ReactNode } from "react";
import Link from "next/link";
import { useFormStatus } from "react-dom";
import { Loader2, Search } from "lucide-react";
import { openDirect, searchDirectPeople } from "@/app/messages/actions";
import { format } from "@/lib/i18n";
import { initials, type MessagesStrings } from "@/lib/messages/format";
import { cn } from "@/lib/utils";
import { Avatar } from "@/components/alumni/parts";
import { Input } from "@/components/ui/input";

export const INBOX_SEARCH_ID = "inbox-search";

type Chat = { id: string; title: string; kind: string; other_user_id: string | null };
type Person = { user_id: string; profile_id: string; name: string; grad_year: number | null };

const fold = (text: string) =>
  text
    .normalize("NFD")
    .replace(/\p{Diacritic}/gu, "")
    .toLowerCase();

const row =
  "flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted focus-visible:outline-2 focus-visible:-outline-offset-2 focus-visible:outline-brand";

/**
 * Search on the inbox (docs/design/messages.md §2, "New message"): typing filters the person's chats by name and,
 * where messages between alumni are on, finds alumni they could message (direct_message_people). Picking one opens
 * the existing conversation or starts one (a request first). With an empty query the inbox shows as usual.
 */
export function InboxSearch({
  chats,
  findPeople,
  children,
  t,
}: {
  chats: Chat[];
  /** The caller is an alumnus and the school has messages between alumni on. */
  findPeople: boolean;
  children: ReactNode;
  t: MessagesStrings;
}) {
  const [query, setQuery] = useState("");
  const [people, setPeople] = useState<{ query: string; list: Person[]; failed: boolean } | null>(
    null,
  );
  const q = query.trim();
  const searchPeople = findPeople && q.length >= 2;

  useEffect(() => {
    if (!searchPeople) return;
    let stale = false;
    const timer = window.setTimeout(async () => {
      const result = await searchDirectPeople(q);
      if (stale) return;
      setPeople({
        query: q,
        list: result.ok ? ((result.data as Person[] | null) ?? []) : [],
        failed: !result.ok,
      });
    }, 250);
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
  }, [q, searchPeople]);

  const needle = fold(q);
  const matches = q ? chats.filter((chat) => fold(chat.title).includes(needle)) : [];
  // Someone you already talk to shows once, as the chat.
  const talking = new Set(chats.filter((c) => c.kind === "direct").map((c) => c.other_user_id));
  const loading = searchPeople && people?.query !== q;
  const failed = searchPeople && !loading && !!people?.failed;
  const found =
    searchPeople && !loading ? (people?.list ?? []).filter((p) => !talking.has(p.user_id)) : [];

  return (
    <div className="flex flex-col gap-4">
      <div className="relative">
        <Search
          size={18}
          aria-hidden
          className="pointer-events-none absolute top-1/2 left-3.5 -translate-y-1/2 text-muted-foreground"
        />
        <Input
          id={INBOX_SEARCH_ID}
          type="search"
          value={query}
          autoComplete="off"
          aria-label={t.search.label}
          placeholder={findPeople ? t.search.placeholder : t.search.label}
          onChange={(event) => setQuery(event.target.value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") setQuery("");
          }}
          className="h-11 rounded-full pl-10"
        />
      </div>

      {!q ? (
        children
      ) : (
        <div
          role="region"
          aria-label={t.search.label}
          aria-live="polite"
          className="flex flex-col gap-4"
        >
          {matches.length > 0 && (
            <Section title={t.search.chats}>
              {matches.map((chat) => (
                <li key={chat.id}>
                  <Link href={`/messages/${chat.id}`} className={row}>
                    <Avatar
                      initials={initials(chat.title || "?")}
                      className={chat.kind === "group" ? "bg-primary-tint text-primary" : undefined}
                    />
                    <span className="truncate font-semibold">{chat.title || t.formerMember}</span>
                  </Link>
                </li>
              ))}
            </Section>
          )}

          {found.length > 0 && (
            <Section title={t.search.people}>
              {found.map((person) => (
                <li key={person.user_id}>
                  <form action={openDirect}>
                    <input type="hidden" name="profile" value={person.profile_id} />
                    <PersonButton person={person} />
                  </form>
                </li>
              ))}
            </Section>
          )}

          {loading && (
            <p className="flex items-center gap-2 px-1 text-sm text-muted-foreground">
              <Loader2 size={16} aria-hidden className="animate-spin" />
              {t.search.people}…
            </p>
          )}
          {failed && <p className="px-1 text-sm text-destructive">{t.search.failed}</p>}
          {!loading && matches.length === 0 && found.length === 0 && !failed && (
            <p className="px-1 text-sm text-muted-foreground">
              {format(findPeople && searchPeople ? t.search.none : t.search.noneChats, {
                query: q,
              })}
            </p>
          )}
        </div>
      )}
    </div>
  );
}

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="flex flex-col gap-1.5">
      <h2 className="px-1 text-xs font-bold tracking-wide text-muted-foreground uppercase">
        {title}
      </h2>
      <ul className="flex flex-col divide-y overflow-hidden rounded-lg border bg-card">
        {children}
      </ul>
    </section>
  );
}

function PersonButton({ person }: { person: Person }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" disabled={pending} className={cn(row, pending && "opacity-60")}>
      <Avatar initials={initials(person.name || "?")} />
      <span className="flex min-w-0 flex-1 items-baseline justify-between gap-2">
        <span className="truncate font-semibold">{person.name}</span>
        {person.grad_year ? (
          <span className="shrink-0 text-sm text-muted-foreground tabular-nums">
            {person.grad_year}
          </span>
        ) : null}
      </span>
      {pending && <Loader2 size={16} aria-hidden className="shrink-0 animate-spin" />}
    </button>
  );
}
