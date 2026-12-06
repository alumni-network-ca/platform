import "server-only";
import { after } from "next/server";
import { getOrigin } from "@/lib/tenant/server";
import { deliverOutbox } from "./outbox";
import { deliverPush } from "@/lib/push/outbox";

/**
 * Sends the emails a server action just queued for this request or profile, and the pushes that are due, after the
 * response is sent, so the person never waits on the mail or push server. If this fails, the cron sweepers
 * (/api/cron/email, /api/cron/push) retry the rows.
 */
export async function sendQueuedEmails(subjectId: string) {
  // The links in the email point at the school's address on this deployment; read it while the request is live.
  const origin = await getOrigin();
  after(async () => {
    try {
      await deliverOutbox({ origin, subjectId });
    } catch (error) {
      console.error(
        `[email] immediate send for ${subjectId} failed; the sweeper will retry`,
        error,
      );
    }
    // The same action wrote its notifications (ADR 0025): push what is due now, this one's and any other.
    try {
      await deliverPush();
    } catch (error) {
      console.error(
        `[push] immediate send after ${subjectId} failed; the sweeper will retry`,
        error,
      );
    }
  });
}
