"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { saveContact, blockPerson } from "@/app/messages/actions";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { CONTACT_CHOICES, type MessageContact, type MessagesStrings } from "@/lib/messages/format";
import { cn } from "@/lib/utils";

/**
 * "Who can message me" (docs/design/messages.md §6a): three choices, Nobody by default (Law 25 s. 9.1). Shown as a
 * card the first time someone opens Messages, and on the settings page.
 */
export function ContactChoice({
  initial,
  t,
  card = false,
  alumniOn,
}: {
  initial: MessageContact;
  t: MessagesStrings;
  card?: boolean;
  /** Messages between alumni are on at this school; otherwise that choice is still saved for later. */
  alumniOn: boolean;
}) {
  const [choice, setChoice] = useState<MessageContact>(initial);
  const [status, setStatus] = useState<"idle" | "saved" | "failed">("idle");
  const [pending, start] = useTransition();
  const router = useRouter();
  const hints = {
    nobody: t.contact.nobodyHint,
    school: t.contact.schoolHint,
    alumni: t.contact.alumniHint,
  };

  return (
    <section
      aria-labelledby="contact-title"
      className={cn(
        "flex flex-col gap-4",
        card && "rounded-lg border border-primary/30 bg-primary-tint/40 p-5",
      )}
    >
      <div>
        <h2 id="contact-title" className="text-lg font-bold">
          {t.contact.title}
        </h2>
        <p className="text-sm text-muted-foreground">{t.contact.intro}</p>
      </div>
      <fieldset className="flex flex-col gap-2">
        <legend className="sr-only">{t.contact.legend}</legend>
        {CONTACT_CHOICES.filter(
          (value) => value !== "alumni" || alumniOn || initial === "alumni",
        ).map((value) => (
          <label
            key={value}
            className={cn(
              "flex cursor-pointer items-start gap-3 rounded-lg border bg-card p-3.5 has-[:checked]:border-primary has-[:checked]:ring-1 has-[:checked]:ring-primary has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-brand",
            )}
          >
            <input
              type="radio"
              name="contact"
              value={value}
              checked={choice === value}
              onChange={() => {
                setChoice(value);
                setStatus("idle");
              }}
              className="mt-1 size-4 accent-[var(--brand)]"
            />
            <span className="flex flex-col">
              <span className="font-bold">{t.contact[value]}</span>
              <span className="text-sm text-muted-foreground">{hints[value]}</span>
            </span>
          </label>
        ))}
      </fieldset>
      <div className="flex flex-wrap items-center gap-3">
        <Button
          loading={pending}
          onClick={() =>
            start(async () => {
              const result = await saveContact(choice, null);
              setStatus(result.ok ? "saved" : "failed");
              if (result.ok) router.refresh();
            })
          }
        >
          {t.contact.save}
        </Button>
        {status === "saved" && (
          <span role="status" className="text-sm font-semibold text-success">
            {t.contact.saved}
          </span>
        )}
      </div>
      {status === "failed" && (
        <Alert variant="error" role="alert">
          {t.errors.failed}
        </Alert>
      )}
    </section>
  );
}

/** "Show when I've seen messages" (spec §6a), saved as soon as it is switched. */
export function SeenSwitch({ initial, t }: { initial: boolean; t: MessagesStrings }) {
  const [on, setOn] = useState(initial);
  const [failed, setFailed] = useState(false);
  return (
    <div className="flex items-start justify-between gap-4">
      <div>
        <p className="font-bold">{t.contact.showSeen}</p>
        <p className="text-sm text-muted-foreground">{t.contact.showSeenHint}</p>
        {failed && (
          <p role="alert" className="text-sm text-destructive">
            {t.errors.failed}
          </p>
        )}
      </div>
      <Switch
        on={on}
        label={t.contact.showSeen}
        onChange={async (next) => {
          setOn(next);
          const result = await saveContact(null, next);
          setFailed(!result.ok);
          if (!result.ok) setOn(!next);
        }}
      />
    </div>
  );
}

/** The blocked list with "Unblock" (spec §6a). */
export function BlockedList({
  people,
  t,
}: {
  people: { user_id: string; name: string }[];
  t: MessagesStrings;
}) {
  const [pending, start] = useTransition();
  const router = useRouter();
  if (people.length === 0)
    return <p className="text-sm text-muted-foreground">{t.contact.noBlocked}</p>;
  return (
    <ul className="flex flex-col divide-y rounded-lg border bg-card">
      {people.map((person) => (
        <li key={person.user_id} className="flex items-center justify-between gap-3 px-4 py-3">
          <span className="font-semibold">{person.name || t.formerMember}</span>
          <Button
            variant="secondary"
            size="sm"
            disabled={pending}
            onClick={() =>
              start(async () => {
                await blockPerson(person.user_id, false);
                router.refresh();
              })
            }
          >
            {t.unblock}
          </Button>
        </li>
      ))}
    </ul>
  );
}
