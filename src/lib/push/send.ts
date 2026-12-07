// One push to one device (ADR 0025): encrypt the payload for the browser (RFC 8291), sign for the push service
// (RFC 8292), POST. Web Crypto and fetch only, so it runs on Workers.
import { PUSH_TIMEOUT_MS, PUSH_TTL_SECONDS } from "@/config/push";
import { utf8 } from "./bytes";
import { encryptPayload, type SubscriptionKeys } from "./encrypt";
import { vapidAuthorization, type VapidKeys } from "./vapid";

/** What the service worker receives (public/sw.js). No other person's name, ever: see ADR 0025. */
export type PushPayload = {
  title: string;
  body: string;
  link: string;
  tag: string;
  type: string;
  /** The recipient's unread count at that school, for the app icon. */
  badge?: number;
};

export type PushTarget = SubscriptionKeys & { endpoint: string };

/** `permanent`: retrying cannot help (the device's keys are unusable). */
export type PushOutcome = {
  ok: boolean;
  status: number | null;
  error?: string;
  permanent?: boolean;
};

export async function sendPush(
  target: PushTarget,
  payload: PushPayload,
  options: { keys: VapidKeys; topic: string; urgent?: boolean; fetch?: typeof fetch; now?: Date },
): Promise<PushOutcome> {
  let body: Uint8Array<ArrayBuffer>;
  try {
    body = await encryptPayload(utf8(JSON.stringify(payload)), target);
  } catch {
    // Keys the browser never made (a crafted or corrupted subscription): this device fails, the batch goes on.
    return { ok: false, status: null, error: "unusable device keys", permanent: true };
  }
  const doFetch = options.fetch ?? fetch;
  try {
    const response = await doFetch(target.endpoint, {
      method: "POST",
      headers: {
        authorization: await vapidAuthorization(target.endpoint, options.keys, options.now),
        "content-encoding": "aes128gcm",
        "content-type": "application/octet-stream",
        ttl: String(PUSH_TTL_SECONDS),
        // Same topic: a retry replaces the push still waiting on the phone instead of adding one.
        topic: options.topic,
        urgency: options.urgent ? "high" : "normal",
      },
      body,
      signal: AbortSignal.timeout(PUSH_TIMEOUT_MS),
    });
    return { ok: response.ok, status: response.status };
  } catch (cause) {
    return { ok: false, status: null, error: cause instanceof Error ? cause.name : "fetch failed" };
  }
}
