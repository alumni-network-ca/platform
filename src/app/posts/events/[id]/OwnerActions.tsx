"use client";
import { useRef, useState, useTransition } from "react";
import { Button } from "@/components/ui/button";
import { ConfirmDialog } from "@/components/ui/confirm-dialog";
import type { EventsCopy } from "@/components/events/EventForm";
import { deleteEvent, submitEvent } from "../actions";

/** Send a draft or rejected event on, or withdraw (delete) one alumni never saw; withdrawing asks first. */
export function OwnerActions({
  id,
  from,
  canSend,
  canWithdraw,
  sendLabel,
  t,
}: {
  id: string;
  from: "alumni" | "admin";
  canSend: boolean;
  canWithdraw: boolean;
  sendLabel: string;
  t: EventsCopy;
}) {
  const [asking, setAsking] = useState(false);
  const [pending, start] = useTransition();
  const opener = useRef<HTMLButtonElement | null>(null);
  const form = () => {
    const data = new FormData();
    data.set("id", id);
    data.set("from", from);
    return data;
  };

  return (
    <>
      {canSend && (
        <Button loading={pending && !asking} onClick={() => start(() => submitEvent(form()))}>
          {sendLabel}
        </Button>
      )}
      {canWithdraw && (
        <Button
          variant="destructive-outline"
          loading={pending && asking}
          onClick={(e) => {
            opener.current = e.currentTarget;
            setAsking(true);
          }}
        >
          {t.withdraw}
        </Button>
      )}
      {asking && (
        <ConfirmDialog
          open
          onOpenChange={(open) => !open && !pending && setAsking(false)}
          title={t.withdrawTitle}
          description={t.withdrawBody}
          confirmLabel={t.withdraw}
          cancelLabel={t.cancel}
          destructive
          returnFocus={opener}
          onConfirm={() => start(() => deleteEvent(form()))}
        />
      )}
    </>
  );
}
