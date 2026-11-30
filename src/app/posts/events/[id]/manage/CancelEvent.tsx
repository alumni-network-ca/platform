"use client";
import { useRef, useState, useTransition } from "react";
import { format } from "@/lib/i18n";
import { EVENT_LIMITS } from "@/lib/events/events";
import type { EventsCopy } from "@/components/events/EventForm";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { cancelEvent } from "../../actions";

/** Cancel event, after a confirmation that can carry a message for everyone who answered (design 3.10). */
export function CancelEvent({
  id,
  title,
  from,
  t,
}: {
  id: string;
  title: string;
  from: "alumni" | "admin";
  t: EventsCopy;
}) {
  const [open, setOpen] = useState(false);
  const [message, setMessage] = useState("");
  const [pending, start] = useTransition();
  const opener = useRef<HTMLButtonElement | null>(null);

  return (
    <>
      <Button
        ref={opener}
        variant="destructive-outline"
        loading={pending}
        onClick={() => setOpen(true)}
      >
        {t.cancelEvent}
      </Button>
      <AlertDialog open={open} onOpenChange={(next) => !pending && setOpen(next)}>
        <AlertDialogContent
          onCloseAutoFocus={(e) => {
            e.preventDefault();
            opener.current?.focus();
          }}
        >
          <AlertDialogHeader>
            <AlertDialogTitle>{format(t.cancelTitle, { title })}</AlertDialogTitle>
            <AlertDialogDescription>{t.cancelBody}</AlertDialogDescription>
          </AlertDialogHeader>
          <label className="flex flex-col gap-1.5 text-sm font-semibold">
            {t.cancelMessage}
            <Textarea
              rows={3}
              maxLength={EVENT_LIMITS.reason}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
            />
          </label>
          <AlertDialogFooter>
            <AlertDialogCancel>{t.keepEvent}</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              onClick={() => {
                const form = new FormData();
                form.set("id", id);
                form.set("from", from);
                form.set("message", message);
                start(() => cancelEvent(form));
              }}
            >
              {t.cancelEvent}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
}
