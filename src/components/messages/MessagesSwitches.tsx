"use client";

import { useState, useTransition } from "react";
import type { MessagesStrings } from "@/lib/messages/format";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import { Switch } from "@/components/ui/switch";

type Save = (messages: boolean, alumni: boolean) => Promise<{ ok: boolean }>;

/**
 * The school's two switches (docs/design/messages.md §6b), in School settings and in the platform console. Turning
 * one off asks first; conversations are kept either way. set_school_messages checks who may change them.
 */
export function MessagesSwitches({
  initial,
  save,
  t,
  cancel,
}: {
  initial: { messages: boolean; alumni: boolean };
  save: Save;
  t: MessagesStrings["switches"];
  cancel: string;
}) {
  const [value, setValue] = useState(initial);
  const [confirm, setConfirm] = useState<{ messages: boolean; alumni: boolean } | null>(null);
  const [status, setStatus] = useState<"saved" | "failed" | null>(null);
  const [pending, start] = useTransition();

  const apply = (next: { messages: boolean; alumni: boolean }) =>
    start(async () => {
      setStatus(null);
      const result = await save(next.messages, next.messages && next.alumni);
      if (result.ok) {
        setValue({ messages: next.messages, alumni: next.messages && next.alumni });
        setStatus("saved");
      } else setStatus("failed");
    });

  const change = (next: { messages: boolean; alumni: boolean }) => {
    const turningOff = (value.messages && !next.messages) || (value.alumni && !next.alumni);
    if (turningOff) setConfirm(next);
    else apply(next);
  };

  return (
    <div className="flex flex-col gap-4" aria-busy={pending}>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-bold">{t.messages}</p>
          <p className="text-sm text-muted-foreground">{t.messagesHint}</p>
        </div>
        <Switch
          on={value.messages}
          label={t.messages}
          onChange={(on) => change({ messages: on, alumni: on && value.alumni })}
        />
      </div>
      <div className="flex items-start justify-between gap-4">
        <div>
          <p className="font-bold">{t.alumni}</p>
          <p className="text-sm text-muted-foreground">
            {value.messages ? t.alumniHint : t.alumniNeedsMessages}
          </p>
        </div>
        <fieldset disabled={!value.messages} className="contents">
          <Switch
            on={value.alumni}
            label={t.alumni}
            onChange={(on) => change({ messages: value.messages, alumni: on })}
          />
        </fieldset>
      </div>
      {status && (
        <p
          role={status === "failed" ? "alert" : "status"}
          className="text-sm text-muted-foreground"
        >
          {status === "saved" ? t.saved : t.failed}
        </p>
      )}
      <ConfirmDialog
        open={!!confirm}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={t.offTitle}
        description={t.offBody}
        confirmLabel={t.offConfirm}
        cancelLabel={cancel}
        destructive
        onConfirm={() => {
          if (confirm) apply(confirm);
          setConfirm(null);
        }}
      />
    </div>
  );
}
