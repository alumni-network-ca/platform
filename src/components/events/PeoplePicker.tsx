"use client";
import { useId, useRef, useState, useTransition } from "react";
import { X } from "lucide-react";
import { format } from "@/lib/i18n";
import { searchPeople, type Person } from "@/app/posts/events/actions";
import { Input } from "@/components/ui/input";
import { ui } from "@/components/admin/parts";

/**
 * Picks alumni of this school by name, for co-organizers or an invite list. Only people whose profile is visible to
 * members can be found (the directory's rule); the database checks again that each one is an active alumnus here.
 * Each pick is a hidden input named `name`, holding the person's account id.
 */
export function PeoplePicker({
  name,
  label,
  hint,
  initial,
  t,
}: {
  name: string;
  label: string;
  hint?: string;
  initial: Person[];
  t: {
    searchPeople: string;
    searching: string;
    noMatches: string;
    remove: string;
    classOf: string;
  };
}) {
  const [picked, setPicked] = useState<Person[]>(initial);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<Person[]>([]);
  const [searched, setSearched] = useState(false);
  const [pending, start] = useTransition();
  const id = useId();
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const shown = results.filter((p) => !picked.some((x) => x.userId === p.userId));

  // Searches a quarter second after the last keystroke, so typing a name sends one request.
  function onQuery(value: string) {
    setQuery(value);
    if (timer.current) clearTimeout(timer.current);
    const q = value.trim();
    if (q.length < 2) {
      setResults([]);
      setSearched(false);
      return;
    }
    timer.current = setTimeout(
      () =>
        start(async () => {
          setResults(await searchPeople(q));
          setSearched(true);
        }),
      250,
    );
  }

  return (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={id} className="text-sm font-semibold">
        {label}
      </label>
      {picked.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {picked.map((p) => (
            <li
              key={p.userId}
              className="inline-flex items-center gap-1.5 rounded-full bg-secondary py-1 pr-1.5 pl-3 text-sm font-semibold"
            >
              <input type="hidden" name={name} value={p.userId} />
              {p.gradYear ? `${p.name} · ${p.gradYear}` : p.name}
              <button
                type="button"
                aria-label={format(t.remove, { name: p.name })}
                onClick={() => setPicked(picked.filter((x) => x.userId !== p.userId))}
                className="grid size-6 place-items-center rounded-full text-subtle-foreground outline-none hover:bg-accent focus-visible:ring-[3px] focus-visible:ring-ring/45"
              >
                <X aria-hidden="true" className="size-3.5" />
              </button>
            </li>
          ))}
        </ul>
      )}
      <div className="relative">
        <Input
          id={id}
          type="search"
          autoComplete="off"
          placeholder={t.searchPeople}
          value={query}
          onChange={(e) => onQuery(e.target.value)}
          onKeyDown={(e) => e.key === "Enter" && e.preventDefault()}
          aria-describedby={hint ? `${id}-hint` : undefined}
        />
        {(shown.length > 0 || searched || pending) && query.trim().length >= 2 && (
          <ul
            aria-label={label}
            className="absolute inset-x-0 top-full z-10 mt-1 flex flex-col overflow-hidden rounded-md border bg-popover p-1 shadow-md"
          >
            {pending && !shown.length ? (
              <li className="px-3 py-2 text-sm text-muted-foreground">{t.searching}</li>
            ) : shown.length ? (
              shown.map((p) => (
                <li key={p.userId}>
                  <button
                    type="button"
                    onClick={() => {
                      setPicked([...picked, p]);
                      onQuery("");
                    }}
                    className="flex w-full items-center justify-between rounded-sm px-3 py-2 text-left text-base outline-none hover:bg-accent focus-visible:bg-accent"
                  >
                    <span className="font-semibold">{p.name}</span>
                    <span className="text-sm text-muted-foreground">
                      {format(t.classOf, { year: p.gradYear })}
                    </span>
                  </button>
                </li>
              ))
            ) : (
              <li className="px-3 py-2 text-sm text-muted-foreground">{t.noMatches}</li>
            )}
          </ul>
        )}
      </div>
      {hint && (
        <span id={`${id}-hint`} className={ui.fieldHint}>
          {hint}
        </span>
      )}
    </div>
  );
}
