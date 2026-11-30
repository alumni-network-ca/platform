"use client";
import { useActionState, useState } from "react";
import { EVENT_LIMITS } from "@/lib/events/events";
import { reviewEvent, type ReviewState } from "@/app/posts/events/actions";
import type { EventsCopy } from "@/components/events/EventForm";
import { ui } from "@/components/admin/parts";
import { Alert } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cn } from "@/lib/utils";

/** Approve, or reject with the reason the organizers get (design A7.6). */
export function ReviewForm({ id, t }: { id: string; t: EventsCopy }) {
  const [state, action, pending] = useActionState<ReviewState, FormData>(reviewEvent, {
    error: null,
  });
  const [decision, setDecision] = useState<"approve" | "reject">("approve");

  return (
    <form action={action} className={cn(ui.panel, "gap-3.5 px-5 py-4.5")}>
      <input type="hidden" name="id" value={id} />
      <h2>{t.decision}</h2>
      <div role="radiogroup" aria-label={t.decision} className="grid grid-cols-2 gap-2">
        {(
          [
            ["approve", t.approve, "border-success bg-success-soft text-success"],
            ["reject", t.reject, "border-destructive bg-destructive-soft text-destructive"],
          ] as const
        ).map(([key, label, on]) => (
          <label
            key={key}
            className={cn(
              "flex h-11 cursor-pointer items-center justify-center rounded-md border-2 text-base font-bold has-[:focus-visible]:ring-[3px] has-[:focus-visible]:ring-ring/45",
              decision === key ? on : "border-border-strong bg-card text-foreground",
            )}
          >
            <input
              type="radio"
              name="decision"
              value={key}
              checked={decision === key}
              onChange={() => setDecision(key)}
              className="sr-only"
            />
            {label}
          </label>
        ))}
      </div>
      {decision === "approve" ? (
        <label className="flex items-start gap-2.5 text-base">
          <input
            type="checkbox"
            name="notify"
            defaultChecked
            className="mt-1 size-4 accent-primary"
          />
          <span>
            <span className="font-semibold">{t.notifyAudience}</span>
            <span className="block text-sm text-muted-foreground">{t.notifyAudienceHint}</span>
          </span>
        </label>
      ) : (
        <label className={ui.field}>
          {t.reasonLabel}
          <Textarea
            name="reason"
            rows={4}
            required
            maxLength={EVENT_LIMITS.reason}
            aria-invalid={state.error === "reason" || undefined}
          />
          <span className={ui.fieldHint}>{t.reasonHint}</span>
        </label>
      )}
      {state.error && (
        <Alert variant="error" role="alert">
          {t.reviewErrors[state.error]}
        </Alert>
      )}
      <div className="flex flex-col gap-2 border-t border-border-subtle pt-3">
        <Button loading={pending} variant={decision === "approve" ? "default" : "destructive"}>
          {decision === "approve" ? t.approveAndPublish : t.rejectAndSend}
        </Button>
        <span className={cn(ui.fieldHint, "text-center")}>{t.auditNote}</span>
      </div>
    </form>
  );
}
