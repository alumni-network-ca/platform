"use client";

import { useEffect, useState } from "react";
import { X } from "lucide-react";
import { searchPeople } from "@/app/messages/actions";
import { format } from "@/lib/i18n";
import type { MessagesStrings } from "@/lib/messages/format";
import { Input } from "@/components/ui/input";

export type Person = { user_id: string; name: string; grad_year?: number | null };

/**
 * Pick people to add to a group (docs/design/messages.md §4): search the people the database says may be added
 * (messageable_people: published profiles who allow it, or the roster for staff), shown as removable chips.
 */
export function PeoplePicker({
  selected,
  onChange,
  exclude = [],
  extra = 0,
  t,
}: {
  selected: Person[];
  onChange: (people: Person[]) => void;
  /** Already in the group. */
  exclude?: string[];
  /** People added in bulk (a class year, an event), counted but not listed. */
  extra?: number;
  t: MessagesStrings;
}) {
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Person[] | null>(null);

  useEffect(() => {
    const q = query.trim();
    if (q.length < 2) return;
    let stale = false;
    const timer = window.setTimeout(async () => {
      const result = await searchPeople(q);
      if (!stale) setResults(result.ok ? ((result.data as Person[] | null) ?? []) : []);
    }, 250);
    return () => {
      stale = true;
      window.clearTimeout(timer);
    };
  }, [query]);

  const chosen = new Set([...selected.map((p) => p.user_id), ...exclude]);
  const shown =
    query.trim().length < 2 ? null : (results ?? []).filter((p) => !chosen.has(p.user_id));

  return (
    <div className="flex flex-col gap-2">
      <Input
        type="search"
        value={query}
        placeholder={t.group.search}
        aria-label={t.group.search}
        onChange={(event) => setQuery(event.target.value)}
      />
      {shown && (
        <ul className="max-h-60 overflow-y-auto rounded-lg border bg-card">
          {shown.length === 0 ? (
            <li className="px-3 py-2.5 text-sm text-muted-foreground">{t.group.noResults}</li>
          ) : (
            shown.map((person) => (
              <li key={person.user_id}>
                <button
                  type="button"
                  className="flex w-full items-center justify-between gap-2 px-3 py-2.5 text-left hover:bg-muted focus-visible:bg-muted focus-visible:outline-none"
                  onClick={() => {
                    onChange([...selected, person]);
                    setQuery("");
                    setResults(null);
                  }}
                >
                  <span className="font-semibold">{person.name}</span>
                  {person.grad_year ? (
                    <span className="text-sm text-muted-foreground tabular-nums">
                      {person.grad_year}
                    </span>
                  ) : null}
                </button>
              </li>
            ))
          )}
        </ul>
      )}
      {(selected.length > 0 || extra > 0) && (
        <>
          <p className="text-sm text-muted-foreground">
            {format(t.group.selected, { count: selected.length + extra })}
          </p>
          <ul className="flex flex-wrap gap-1.5">
            {selected.map((person) => (
              <li key={person.user_id}>
                <button
                  type="button"
                  aria-label={format(t.group.remove, { name: person.name })}
                  onClick={() => onChange(selected.filter((p) => p.user_id !== person.user_id))}
                  className="flex items-center gap-1 rounded-full bg-primary-tint py-1 pr-2 pl-3 text-sm font-semibold text-primary hover:bg-primary-tint/70"
                >
                  {person.name}
                  <X size={14} aria-hidden />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}
