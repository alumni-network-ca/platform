import { timingSafeEqual } from "node:crypto";
import { PUSH_SWEEP_BATCH } from "@/config/push";
import { secrets } from "@/config/env/secrets";
import { createAdminClient } from "@/lib/supabase/admin";
import { deliverPush } from "@/lib/push/outbox";

// The push sweeper (NOTIF-03, ADR 0025): sends what the immediate send missed and what came due (reminders),
// retries failures with backoff, and applies retention (notifications 90 days, pushes 30 days). Called by the
// scheduler with `Authorization: Bearer <CRON_SECRET>`, like /api/cron/email.
export const dynamic = "force-dynamic";

function authorized(request: Request) {
  const expected = Buffer.from(`Bearer ${secrets.cronSecret}`);
  const given = Buffer.from(request.headers.get("authorization") ?? "");
  return given.length === expected.length && timingSafeEqual(given, expected);
}

export async function GET(request: Request) {
  if (!authorized(request)) return new Response("Unauthorized", { status: 401 });
  const result = await deliverPush({ limit: PUSH_SWEEP_BATCH });
  const { error } = await createAdminClient().rpc("purge_notifications");
  if (error) console.error(`[push] retention purge failed: ${error.code}`);
  return Response.json(result);
}
