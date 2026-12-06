"use client";
import { useActionState, useEffect, useState } from "react";
import { offerInstall } from "@/lib/pwa/install-client";
import { EVENT_LIMITS, type RsvpAnswer } from "@/lib/events/events";
import type { EventsCopy } from "@/components/events/EventForm";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { NativeSelect } from "@/components/ui/native-select";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";
import { answerEvent, withdrawAnswer, type RsvpState } from "../actions";

const ANSWERS: RsvpAnswer[] = ["going", "maybe", "declined"];

/** Going, maybe or can't go, with guests and a note (design 3.9). "Going" is closed when the event is full. */
export function RsvpForm({
  id,
  current,
  full,
  t,
}: {
  id: string;
  current: { answer: RsvpAnswer; guests: number; note: string | null } | null;
  /** No place left for a new "going" answer (someone already going keeps theirs). */
  full: boolean;
  t: EventsCopy;
}) {
  const [state, action, pending] = useActionState<RsvpState, FormData>(answerEvent, {
    error: null,
  });
  const [answer, setAnswer] = useState<RsvpAnswer | null>(current?.answer ?? null);
  const goingClosed = full && current?.answer !== "going";
  // An answer saved: a moment to offer the app (docs/design/install-app.md).
  useEffect(() => {
    if (state.saved) offerInstall();
  }, [state]);

  return (
    <form action={action} className="flex flex-col gap-3.5">
      <input type="hidden" name="id" value={id} />
      <h2 className="text-md font-bold">{current ? t.answered[current.answer] : t.rsvpTitle}</h2>
      <div role="radiogroup" aria-label={t.rsvpTitle} className="grid grid-cols-3 gap-2">
        {ANSWERS.map((key) => {
          const closed = key === "going" && goingClosed;
          return (
            <label
              key={key}
              className={cn(
                "flex h-11 cursor-pointer items-center justify-center rounded-md border text-base font-bold has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/45",
                answer === key
                  ? "border-event bg-event text-white"
                  : "border-border-strong bg-card text-foreground hover:border-input",
                closed && "cursor-not-allowed bg-muted text-muted-foreground line-through",
              )}
            >
              <input
                type="radio"
                name="answer"
                value={key}
                checked={answer === key}
                disabled={closed}
                onChange={() => setAnswer(key)}
                className="sr-only"
              />
              {t.answers[key]}
            </label>
          );
        })}
      </div>
      {goingClosed && (
        <p className="rounded-md bg-warning-soft px-3 py-2 text-sm text-warning">{t.full}</p>
      )}
      {answer && answer !== "declined" && (
        <label className="flex items-center justify-between gap-3 text-base">
          {t.guests}
          <NativeSelect
            name="guests"
            defaultValue={String(current?.guests ?? 0)}
            wrapperClassName="w-24 flex-none"
          >
            {Array.from({ length: EVENT_LIMITS.guests + 1 }, (_, n) => (
              <option key={n} value={n}>
                {n}
              </option>
            ))}
          </NativeSelect>
        </label>
      )}
      {answer && (
        <label className="flex flex-col gap-1.5 text-sm font-semibold">
          <span>
            {t.note} <span className="font-normal text-muted-foreground">{t.optional}</span>
          </span>
          <Textarea
            name="note"
            rows={2}
            maxLength={EVENT_LIMITS.note}
            defaultValue={current?.note ?? ""}
          />
        </label>
      )}
      {state.error && (
        <Alert variant="error" role="alert">
          {t.rsvpErrors[state.error]}
        </Alert>
      )}
      {state.saved && !state.error && !pending && (
        <p role="status" className="text-sm font-semibold text-success">
          {t.answerSaved}
        </p>
      )}
      {answer && (
        <Button loading={pending} className="w-full">
          {t.saveAnswer}
        </Button>
      )}
      {current && (
        <Button
          type="submit"
          variant="ghost"
          size="sm"
          formAction={withdrawAnswer}
          // The form starts over: no answer picked, and no guests or note left on screen.
          onClick={() => setAnswer(null)}
          className="self-center"
        >
          {t.removeAnswer}
        </Button>
      )}
    </form>
  );
}
