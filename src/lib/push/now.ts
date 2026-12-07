import "server-only";
import { after } from "next/server";
import { deliverPush } from "./outbox";

/**
 * Sends the pushes that are due right after the response, for an action that wrote notifications but no email
 * (a message, a report; ADR 0025, 0026). If it fails, /api/cron/push retries within minutes.
 */
export function pushNow(reason: string) {
  after(async () => {
    try {
      await deliverPush();
    } catch (error) {
      console.error(`[push] immediate send after ${reason} failed; the sweeper will retry`, error);
    }
  });
}
