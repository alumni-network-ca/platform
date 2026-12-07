import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { publicEnv } from "@/config/env/public";
import { secrets } from "@/config/env/secrets";
import { serverEnv } from "@/config/env/server";
import {
  PUSH_IMMEDIATE_BATCH,
  PUSH_MAX_ATTEMPTS,
  PUSH_PERMANENT_STATUSES,
  PUSH_RETRY_MINUTES,
  URGENT_PUSH_TYPES,
} from "@/config/push";
import type { Database } from "@/lib/database";
import { createAdminClient } from "@/lib/supabase/admin";
import { sendPush, type PushOutcome, type PushPayload, type PushTarget } from "./send";
import type { VapidKeys } from "./vapid";

// The push outbox worker (NOTIF-03, ADR 0025). Notifications queue one push per device in their own transaction;
// this sends them: right after the action (lib/email/send.ts) and from the cron sweeper (/api/cron/push).
// Logs carry ids and status codes only, never titles, links or endpoints.

export type PushResult = { sent: number; retried: number; failed: number; gone: number };

export type PushDeps = {
  client: SupabaseClient<Database>;
  send: (
    target: PushTarget,
    payload: PushPayload,
    options: { keys: VapidKeys; topic: string; urgent: boolean },
  ) => Promise<PushOutcome>;
  keys: VapidKeys | null;
  now: () => Date;
};

/** The keys, or null when push is not set up in this environment. */
export function vapidKeys(): VapidKeys | null {
  const publicKey = publicEnv.vapidPublicKey;
  const privateKey = secrets.vapidPrivateKey;
  if (!publicKey || !privateKey) return null;
  return { publicKey, privateKey, subject: serverEnv.vapidSubject };
}

let warned = false;

export async function deliverPush(
  options: { subjectId?: string; limit?: number } = {},
  deps?: Partial<PushDeps>,
): Promise<PushResult> {
  const result: PushResult = { sent: 0, retried: 0, failed: 0, gone: 0 };
  const keys = deps?.keys === undefined ? vapidKeys() : deps.keys;
  if (!keys) {
    if (!warned)
      console.warn(
        "[push] VAPID keys are not set: phone notifications are off, the in-app list still works",
      );
    warned = true;
    return result;
  }
  const client = deps?.client ?? createAdminClient();
  const send = deps?.send ?? sendPush;
  const now = deps?.now ?? (() => new Date());

  const { data: rows, error } = await client.rpc("claim_push_outbox", {
    p_subject: options.subjectId,
    p_limit: options.limit ?? PUSH_IMMEDIATE_BATCH,
  });
  if (error) throw new Error(`[push] could not claim outbox rows: ${error.code}`);

  // One device's trouble never stops the others' pushes: each row is sent and recorded on its own.
  for (const row of rows ?? []) {
    try {
      await deliverRow(client, send, keys, row, now, result);
    } catch (cause) {
      // Not recorded: the row stays claimed and the sweeper takes it again in 10 minutes.
      console.error(`[push] ${row.id} attempt ${row.attempts}: not recorded`, errorName(cause));
    }
  }
  return result;
}

type PushRow = Database["public"]["Functions"]["claim_push_outbox"]["Returns"][number];

const errorName = (cause: unknown) => (cause instanceof Error ? cause.name : "error");

async function deliverRow(
  client: SupabaseClient<Database>,
  send: PushDeps["send"],
  keys: VapidKeys,
  row: PushRow,
  now: () => Date,
  result: PushResult,
) {
  let outcome: PushOutcome;
  try {
    outcome = await send(
      { endpoint: row.endpoint, p256dh: row.p256dh, auth: row.auth },
      {
        title: row.title,
        body: row.body,
        link: row.link,
        tag: row.notification_id,
        type: row.type,
        badge: row.badge,
      },
      {
        keys,
        topic: row.notification_id.replace(/-/g, ""),
        urgent: URGENT_PUSH_TYPES.includes(row.type),
      },
    );
  } catch (cause) {
    outcome = { ok: false, status: null, error: errorName(cause) };
  }
  const verdict = await finish(client, row.id, row.attempts, outcome, now());
  result[verdict] += 1;
  console.info(
    `[push] ${row.id} attempt ${row.attempts}: ${verdict} (${outcome.status ?? outcome.error})`,
  );
}

async function finish(
  client: SupabaseClient<Database>,
  id: string,
  attempts: number,
  outcome: PushOutcome,
  now: Date,
): Promise<keyof PushResult> {
  let verdict: keyof PushResult;
  let retryAt: string | undefined;
  if (outcome.ok) verdict = "sent";
  else if (outcome.status === 404 || outcome.status === 410) verdict = "gone";
  else if (
    outcome.permanent ||
    (outcome.status !== null && PUSH_PERMANENT_STATUSES.includes(outcome.status)) ||
    attempts >= PUSH_MAX_ATTEMPTS
  )
    verdict = "failed";
  else {
    verdict = "retried";
    const minutes =
      PUSH_RETRY_MINUTES[Math.min(Math.max(attempts, 1), PUSH_RETRY_MINUTES.length) - 1]!;
    retryAt = new Date(now.getTime() + minutes * 60_000).toISOString();
  }
  const { error } = await client.rpc("finish_push", {
    p_id: id,
    p_ok: outcome.ok,
    p_status: outcome.status ?? undefined,
    p_error: outcome.ok ? undefined : (outcome.error ?? `HTTP ${outcome.status}`),
    p_retry_at: retryAt,
  });
  if (error) throw new Error(`[push] could not record push ${id}: ${error.code}`);
  return verdict;
}
