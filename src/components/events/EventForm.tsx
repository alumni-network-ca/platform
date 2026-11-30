"use client";
import { useActionState, useState } from "react";
import { format, type translations } from "@/lib/i18n";
import {
  EVENT_LIMITS,
  type EventAudience,
  type EventKind,
  type EventStatus,
} from "@/lib/events/events";
import { saveEvent, type EventFormState, type Person } from "@/app/posts/events/actions";
import { PeoplePicker } from "@/components/events/PeoplePicker";
import { ui } from "@/components/admin/parts";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

export type EventsCopy = (typeof translations)["en" | "fr"]["events"];

export type EventFormValues = {
  id: string | null;
  kind: EventKind;
  status: EventStatus | null;
  title: string;
  description: string;
  /** "YYYY-MM-DDTHH:mm" in the school's zone. */
  startsAt: string;
  endsAt: string;
  online: boolean;
  placeName: string;
  placeAddress: string;
  onlineUrl: string;
  ticketUrl: string;
  capacity: string;
  audience: EventAudience;
  years: string;
  organizers: Person[];
  invitees: Person[];
};

/**
 * The event form (design 3.8, A7.5): kind, when, where, description, who's invited, co-organizers and the optional
 * capacity and ticket link, with what happens next beside it. Alumni send their event for review; a school admin
 * publishes it at once. The same form edits an event.
 */
export function EventForm({
  values,
  mode,
  school,
  defaultYear,
  t,
}: {
  values: EventFormValues;
  mode: "alumni" | "admin";
  school: string;
  /** The alumnus's class, preset as the audience of a class reunion. */
  defaultYear: number | null;
  t: EventsCopy;
}) {
  const [state, action, pending] = useActionState<EventFormState, FormData>(saveEvent, {
    error: null,
  });
  const [kind, setKind] = useState<EventKind>(values.kind);
  const [audience, setAudience] = useState<EventAudience>(values.audience);
  const [online, setOnline] = useState(values.online);
  const [description, setDescription] = useState(values.description);
  const [intent, setIntent] = useState<"submit" | "draft">("submit");
  const isNew = !values.id;
  const admin = mode === "admin";
  // Draft and rejected events can be sent; a pending or live one is only saved.
  const canSend = !values.status || values.status === "draft" || values.status === "rejected";
  const bad = (key: EventFormState["error"]) => state.error === key || undefined;

  const kinds = [
    ["reunion", t.kindReunion, t.kindReunionHint],
    ["other", t.kindOther, format(t.kindOtherHint, { school })],
  ] as const;
  const audiences = [
    ["school", format(t.audienceSchool, { school }), t.audienceSchoolHint],
    ["years", t.audienceYears, t.audienceYearsHint],
    ["invite", t.audienceInvite, t.audienceInviteHint],
  ] as const;
  const pickerCopy = {
    searchPeople: t.searchPeople,
    searching: t.searching,
    noMatches: t.noMatches,
    remove: t.remove,
    classOf: t.classOf,
  };

  return (
    <form action={action} className="flex flex-col gap-5">
      <input type="hidden" name="id" value={values.id ?? ""} />
      <input type="hidden" name="from" value={mode} />
      <input type="hidden" name="kind" value={kind} />

      {isNew && (
        <fieldset className="grid grid-cols-[repeat(auto-fit,minmax(280px,1fr))] gap-3.5">
          <legend className="mb-2.5 text-sm font-semibold">{t.whatPlanning}</legend>
          {kinds.map(([key, label, hint]) => (
            <label
              key={key}
              className={cn(
                "flex cursor-pointer items-start gap-3.5 rounded-lg border-2 bg-card p-4 has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/45",
                kind === key ? "border-event bg-event-soft/40" : "border-border",
              )}
            >
              <input
                type="radio"
                name="kind_choice"
                value={key}
                checked={kind === key}
                onChange={() => {
                  setKind(key);
                  setAudience(key === "reunion" ? "years" : "school");
                }}
                className="mt-1 size-4 accent-[var(--color-event)]"
              />
              <span className="flex flex-col gap-1">
                <span className="text-md font-extrabold">{label}</span>
                <span className="text-base leading-normal text-subtle-foreground">{hint}</span>
              </span>
            </label>
          ))}
        </fieldset>
      )}

      <div className="flex flex-wrap items-start gap-5">
        <section className={cn(ui.panel, "min-w-0 flex-[999_1_560px] gap-5")}>
          <label className={ui.field}>
            {t.title}
            <Input
              name="title"
              required
              maxLength={EVENT_LIMITS.title}
              defaultValue={values.title}
              aria-invalid={bad("title")}
              className="text-md font-bold"
            />
          </label>

          <div className={ui.formRow}>
            <label className={ui.field}>
              {t.starts}
              <Input
                name="starts_at"
                type="datetime-local"
                required
                defaultValue={values.startsAt}
                aria-invalid={bad("start")}
                aria-describedby="event-zone"
              />
            </label>
            <label className={ui.field}>
              {t.ends}
              <Input
                name="ends_at"
                type="datetime-local"
                required
                defaultValue={values.endsAt}
                aria-invalid={bad("end")}
                aria-describedby="event-zone"
              />
            </label>
          </div>
          <span id="event-zone" className={cn(ui.fieldHint, "-mt-3")}>
            {t.timeZoneHint}
          </span>

          <fieldset className="flex flex-col gap-2.5">
            <legend className="mb-2 text-sm font-semibold">{t.where}</legend>
            <div className="flex flex-wrap gap-5">
              {(
                [
                  [false, t.inPerson],
                  [true, t.online],
                ] as const
              ).map(([value, label]) => (
                <label key={label} className="flex items-center gap-2.5 text-base">
                  <input
                    type="radio"
                    name="where"
                    value={value ? "online" : "place"}
                    checked={online === value}
                    onChange={() => setOnline(value)}
                    className="size-4 accent-primary"
                  />
                  {label}
                </label>
              ))}
            </div>
            {online ? (
              <label className={ui.field}>
                {t.onlineUrl}
                <Input
                  name="online_url"
                  type="url"
                  inputMode="url"
                  required
                  maxLength={EVENT_LIMITS.url}
                  defaultValue={values.onlineUrl}
                  aria-invalid={bad("link") || bad("place")}
                />
                <span className={ui.fieldHint}>{t.onlineHint}</span>
              </label>
            ) : (
              <div className={ui.formRow}>
                <label className={ui.field}>
                  {t.placeName}
                  <Input
                    name="place_name"
                    required
                    maxLength={EVENT_LIMITS.placeName}
                    defaultValue={values.placeName}
                    aria-invalid={bad("place")}
                  />
                </label>
                <label className={ui.field}>
                  <span>
                    {t.placeAddress}{" "}
                    <span className="font-normal text-muted-foreground">{t.optional}</span>
                  </span>
                  <Input
                    name="place_address"
                    maxLength={EVENT_LIMITS.placeAddress}
                    defaultValue={values.placeAddress}
                  />
                </label>
              </div>
            )}
          </fieldset>

          <label className={ui.field}>
            {t.description}
            <Textarea
              name="description"
              rows={4}
              maxLength={EVENT_LIMITS.description}
              value={description}
              onChange={(e) => setDescription(e.target.value)}
              aria-invalid={bad("description")}
              aria-describedby="event-description-count"
            />
            <span
              id="event-description-count"
              className={cn(ui.fieldHint, "self-end tabular-nums")}
            >
              {format(t.characters, { count: description.length, max: EVENT_LIMITS.description })}
            </span>
          </label>

          <div className="border-t border-border-subtle pt-4">
            <fieldset className="flex flex-col gap-3">
              <legend className="mb-2 text-sm font-semibold">{t.whoInvited}</legend>
              {audiences.map(([key, label, hint]) => (
                <div key={key} className="flex flex-col gap-2.5">
                  <label className="flex items-start gap-2.5 text-base">
                    <input
                      type="radio"
                      name="audience"
                      value={key}
                      checked={audience === key}
                      onChange={() => setAudience(key)}
                      className="mt-1 size-4 accent-primary"
                    />
                    <span>
                      <span className="font-semibold">{label}</span>
                      <span className="block text-sm text-muted-foreground">{hint}</span>
                    </span>
                  </label>
                  {key === "years" && audience === "years" && (
                    <label className={cn(ui.field, "pl-6.5")}>
                      {t.years}
                      <Input
                        name="years"
                        required
                        defaultValue={values.years || (defaultYear ? String(defaultYear) : "")}
                        aria-invalid={bad("years") || bad("ownClass")}
                        className="max-w-[260px]"
                      />
                      <span className={ui.fieldHint}>{t.yearsHint}</span>
                    </label>
                  )}
                  {key === "invite" && audience === "invite" && (
                    <div className="pl-6.5">
                      <PeoplePicker
                        name="invitees"
                        label={t.invitees}
                        initial={values.invitees}
                        t={pickerCopy}
                      />
                    </div>
                  )}
                </div>
              ))}
            </fieldset>
          </div>

          <div className="border-t border-border-subtle pt-4">
            <PeoplePicker
              name="organizers"
              label={admin ? t.organizers : t.coOrganizers}
              hint={admin ? t.organizersAdminHint : t.coOrganizersHint}
              initial={values.organizers}
              t={pickerCopy}
            />
          </div>

          <details
            className="border-t border-border-subtle pt-4"
            open={!!(values.capacity || values.ticketUrl) || undefined}
          >
            <summary className="cursor-pointer text-base font-bold">{t.moreOptions}</summary>
            <div className={cn(ui.formRow, "mt-3.5")}>
              <label className={ui.field}>
                <span>
                  {t.capacity}{" "}
                  <span className="font-normal text-muted-foreground">{t.optional}</span>
                </span>
                <Input
                  name="capacity"
                  type="number"
                  min={1}
                  max={EVENT_LIMITS.capacity}
                  defaultValue={values.capacity}
                  aria-invalid={bad("capacity")}
                />
                <span className={ui.fieldHint}>{t.capacityHint}</span>
              </label>
              <label className={ui.field}>
                <span>
                  {t.ticketUrl}{" "}
                  <span className="font-normal text-muted-foreground">{t.optional}</span>
                </span>
                <Input
                  name="ticket_url"
                  type="url"
                  inputMode="url"
                  maxLength={EVENT_LIMITS.url}
                  defaultValue={values.ticketUrl}
                  aria-invalid={bad("link")}
                />
                <span className={ui.fieldHint}>{t.ticketHint}</span>
              </label>
            </div>
          </details>
        </section>

        <aside className="flex min-w-0 flex-[1_1_280px] flex-col gap-4">
          <section className={cn(ui.panel, "gap-3 px-5 py-5")}>
            <h2>{t.nextTitle}</h2>
            {admin ? (
              <>
                <p className="text-base leading-normal text-subtle-foreground">{t.nextAdmin}</p>
                {canSend && (
                  <label className="flex items-start gap-2.5 border-t border-border-subtle pt-3 text-base">
                    <input type="checkbox" name="notify" className="mt-1 size-4 accent-primary" />
                    <span>
                      <span className="font-semibold">{t.notify}</span>
                      <span className="block text-sm text-muted-foreground">{t.notifyHint}</span>
                    </span>
                  </label>
                )}
              </>
            ) : (
              <ol className="flex list-decimal flex-col gap-2 pl-4.5 text-base leading-normal text-subtle-foreground">
                <li>{format(t.next1, { school })}</li>
                <li>{t.next2}</li>
                <li>{t.next3}</li>
              </ol>
            )}
          </section>
          {state.error && (
            <Alert variant="error" role="alert">
              {t.errors[state.error]}
            </Alert>
          )}
          <div className="flex flex-col gap-2.5">
            {canSend ? (
              <>
                <Button
                  name="intent"
                  value="submit"
                  loading={pending && intent === "submit"}
                  onClick={() => setIntent("submit")}
                >
                  {admin ? t.publish : t.sendForReview}
                </Button>
                <Button
                  variant="ghost"
                  name="intent"
                  value="draft"
                  loading={pending && intent === "draft"}
                  onClick={() => setIntent("draft")}
                >
                  {t.saveDraft}
                </Button>
              </>
            ) : (
              <Button name="intent" value="draft" loading={pending}>
                {t.saveChanges}
              </Button>
            )}
          </div>
        </aside>
      </div>
    </form>
  );
}
