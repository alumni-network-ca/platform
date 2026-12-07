"use client";

import { useState, useTransition } from "react";
import { createGroup, groupSource } from "@/app/messages/actions";
import { format } from "@/lib/i18n";
import { errorKey, type MessagesStrings } from "@/lib/messages/format";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { NativeSelect } from "@/components/ui/native-select";
import { Switch } from "@/components/ui/switch";
import { Textarea } from "@/components/ui/textarea";
import { PeoplePicker, type Person } from "./PeoplePicker";

/**
 * New group (docs/design/messages.md §4). Staff can also add a whole class year or an event's Going list; only the
 * people who allow it are added, and the form says how many of them that is.
 */
export function GroupForm({
  staff,
  events,
  t,
}: {
  staff: boolean;
  events: { id: string; title: string }[];
  t: MessagesStrings;
}) {
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [announcements, setAnnouncements] = useState(false);
  const [people, setPeople] = useState<Person[]>([]);
  const [bulk, setBulk] = useState<string[]>([]);
  const [bulkNote, setBulkNote] = useState<string | null>(null);
  const [year, setYear] = useState("");
  const [event, setEvent] = useState("");
  const [error, setError] = useState<keyof MessagesStrings["errors"] | null>(null);
  const [pending, start] = useTransition();

  const picked = new Set(people.map((p) => p.user_id));
  const extra = bulk.filter((id) => !picked.has(id));

  const addSource = (source: { year?: number; event?: string }) =>
    start(async () => {
      const result = await groupSource(source);
      if (!result.ok || !result.data)
        return setError(result.ok ? errorKey(undefined) : result.error);
      const ids = result.data.user_ids ?? [];
      setBulk((current) => [...new Set([...current, ...ids])]);
      setBulkNote(format(t.group.canAdd, { added: ids.length, total: result.data.total }));
    });

  return (
    <form
      className="flex flex-col gap-5"
      onSubmit={(e) => {
        e.preventDefault();
        if (!name.trim()) return;
        start(async () => {
          setError(null);
          const result = await createGroup({
            name,
            description,
            announcementsOnly: announcements,
            members: [...people.map((p) => p.user_id), ...extra],
          });
          if (result && !result.ok) setError(result.error);
        });
      }}
    >
      {error && (
        <Alert variant="error" role="alert">
          {t.errors[error]}
        </Alert>
      )}
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="group-name">{t.group.name}</Label>
        <Input
          id="group-name"
          required
          maxLength={60}
          value={name}
          onChange={(e) => setName(e.target.value)}
        />
      </div>
      <div className="flex flex-col gap-1.5">
        <Label htmlFor="group-description">{t.group.description}</Label>
        <Textarea
          id="group-description"
          maxLength={200}
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          className="min-h-16"
        />
      </div>
      <Switch on={announcements} label={t.group.announcements} onChange={setAnnouncements} />

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1.5 text-sm font-semibold">{t.group.people}</legend>
        <PeoplePicker selected={people} onChange={setPeople} extra={extra.length} t={t} />
        {staff && (
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="flex items-end gap-2">
              <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                <Label htmlFor="group-year">{t.group.addClass}</Label>
                <Input
                  id="group-year"
                  type="number"
                  inputMode="numeric"
                  min={1940}
                  max={new Date().getFullYear() + 1}
                  placeholder={t.group.classYear}
                  value={year}
                  onChange={(e) => setYear(e.target.value)}
                />
              </div>
              <Button
                type="button"
                variant="secondary"
                disabled={!year || pending}
                onClick={() => addSource({ year: Number(year) })}
              >
                {t.group.add}
              </Button>
            </div>
            {events.length > 0 && (
              <div className="flex items-end gap-2">
                <div className="flex min-w-0 flex-1 flex-col gap-1.5">
                  <Label htmlFor="group-event">{t.group.addEvent}</Label>
                  <NativeSelect
                    id="group-event"
                    value={event}
                    onChange={(e) => setEvent(e.target.value)}
                  >
                    <option value="">{t.group.event}</option>
                    {events.map((ev) => (
                      <option key={ev.id} value={ev.id}>
                        {ev.title}
                      </option>
                    ))}
                  </NativeSelect>
                </div>
                <Button
                  type="button"
                  variant="secondary"
                  disabled={!event || pending}
                  onClick={() => addSource({ event })}
                >
                  {t.group.add}
                </Button>
              </div>
            )}
          </div>
        )}
        {bulkNote && (
          <p role="status" className="text-sm text-muted-foreground">
            {bulkNote}
          </p>
        )}
      </fieldset>

      <div className="flex justify-end">
        <Button type="submit" disabled={!name.trim() || pending}>
          {t.group.create}
        </Button>
      </div>
    </form>
  );
}
