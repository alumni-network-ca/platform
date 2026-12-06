// Web Push settings (EPIC-NOTIF, ADR 0025). Keys are read through config/env/; everything fixed lives here.

/** Wait before attempt 2, 3, 4 and 5; after the fifth failure the push is failed for good. */
export const PUSH_RETRY_MINUTES = [1, 5, 30, 120] as const;
export const PUSH_MAX_ATTEMPTS = PUSH_RETRY_MINUTES.length + 1;

/** Pushes one immediate send claims, and one cron sweep. */
export const PUSH_IMMEDIATE_BATCH = 20;
export const PUSH_SWEEP_BATCH = 100;

/** A push service call that takes longer is abandoned and retried later. */
export const PUSH_TIMEOUT_MS = 10_000;

/** How long a push service keeps a push for a phone that is off: after a day it is stale news. */
export const PUSH_TTL_SECONDS = 24 * 60 * 60;

/** Pushes that may wake a phone in power saving; the rest wait for a good moment. */
export const URGENT_PUSH_TYPES: readonly string[] = ["event_reminder", "event_cancelled"];

/** Push service answers that retrying can't fix: the push fails at once. 404 and 410 also forget the device. */
export const PUSH_PERMANENT_STATUSES: readonly number[] = [400, 401, 403, 404, 410, 413];
