"use client";

import { useState, useTransition } from "react";
import { useRouter } from "next/navigation";
import { decideReport } from "@/app/messages/actions";
import type { MessagesStrings } from "@/lib/messages/format";
import { Button } from "@/components/ui/button";

/** Remove the message, remove it and its sender from the group, or dismiss (audited by decide_message_report). */
export function ReportActions({
  report,
  group,
  t,
  errors,
}: {
  report: string;
  group: boolean;
  t: MessagesStrings["reports"];
  errors: MessagesStrings["errors"];
}) {
  const router = useRouter();
  const [status, setStatus] = useState<string | null>(null);
  const [pending, start] = useTransition();
  const decide = (action: "remove" | "remove_member" | "dismiss") =>
    start(async () => {
      const result = await decideReport(report, action);
      setStatus(result.ok ? t.done : errors[result.error]);
      if (result.ok) router.refresh();
    });
  return (
    <div className="flex flex-wrap items-center gap-2">
      <Button variant="destructive" size="sm" disabled={pending} onClick={() => decide("remove")}>
        {t.remove}
      </Button>
      {group && (
        <Button
          variant="secondary"
          size="sm"
          disabled={pending}
          onClick={() => decide("remove_member")}
        >
          {t.removeMember}
        </Button>
      )}
      <Button variant="ghost" size="sm" disabled={pending} onClick={() => decide("dismiss")}>
        {t.dismiss}
      </Button>
      {status && (
        <span role="status" className="text-sm text-muted-foreground">
          {status}
        </span>
      )}
    </div>
  );
}
