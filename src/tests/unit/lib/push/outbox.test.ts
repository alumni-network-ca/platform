// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));
vi.mock("@/lib/supabase/admin", () => ({ createAdminClient: vi.fn() }));

import { deliverPush, type PushDeps } from "@/lib/push/outbox";

// The push worker (NOTIF-03): what it sends, how it reads the push service's answer, and what it never logs.

const KEYS = { publicKey: "pub", privateKey: "priv", subject: "mailto:support@alumninetwork.ca" };
const NOW = new Date("2026-12-06T12:00:00Z");

const row = (overrides: Record<string, unknown> = {}) => ({
  id: "o-1",
  attempts: 1,
  notification_id: "aaaaaaaa-0000-4000-8000-000000000001",
  subscription_id: "s-1",
  endpoint: "https://push.test/1",
  p256dh: "key",
  auth: "secret",
  type: "event_published",
  title: "New event: Gala",
  body: "Open it to see the details and answer.",
  link: "/posts/events/e-1",
  institution_id: "i-1",
  badge: 3,
  ...overrides,
});

function fakeClient(rows: ReturnType<typeof row>[]) {
  const rpc = vi.fn(async (name: string) =>
    name === "claim_push_outbox" ? { data: rows, error: null } : { data: null, error: null },
  );
  return { rpc } as unknown as PushDeps["client"] & { rpc: typeof rpc };
}

describe("deliverPush", () => {
  beforeEach(() => vi.spyOn(console, "info").mockImplementation(() => {}));

  it("does nothing, and says so once, without keys", async () => {
    const warn = vi.spyOn(console, "warn").mockImplementation(() => {});
    const client = fakeClient([row()]);
    expect(await deliverPush({}, { client, keys: null })).toEqual({
      sent: 0,
      retried: 0,
      failed: 0,
      gone: 0,
    });
    await deliverPush({}, { client, keys: null });
    expect(client.rpc).not.toHaveBeenCalled();
    expect(warn).toHaveBeenCalledTimes(1);
  });

  it("sends the notification's title, text, link and unread count, with its id as the topic", async () => {
    const client = fakeClient([row({ type: "event_reminder" })]);
    const send = vi.fn(async () => ({ ok: true, status: 201 }));
    const result = await deliverPush(
      { subjectId: "e-1" },
      { client, keys: KEYS, send, now: () => NOW },
    );
    expect(result.sent).toBe(1);
    expect(client.rpc).toHaveBeenCalledWith("claim_push_outbox", { p_subject: "e-1", p_limit: 20 });
    expect(send).toHaveBeenCalledWith(
      { endpoint: "https://push.test/1", p256dh: "key", auth: "secret" },
      {
        title: "New event: Gala",
        body: "Open it to see the details and answer.",
        link: "/posts/events/e-1",
        tag: "aaaaaaaa-0000-4000-8000-000000000001",
        type: "event_reminder",
        badge: 3,
      },
      { keys: KEYS, topic: "aaaaaaaa000040008000000000000001", urgent: true },
    );
    expect(client.rpc).toHaveBeenCalledWith("finish_push", {
      p_id: "o-1",
      p_ok: true,
      p_status: 201,
      p_error: undefined,
      p_retry_at: undefined,
    });
  });

  it.each([
    [{ ok: false, status: 410 }, "gone", undefined],
    [{ ok: false, status: 404 }, "gone", undefined],
    [{ ok: false, status: 413 }, "failed", undefined],
    [{ ok: false, status: 503 }, "retried", "2026-12-06T12:01:00.000Z"],
    [{ ok: false, status: 429 }, "retried", "2026-12-06T12:01:00.000Z"],
    [{ ok: false, status: null, error: "TimeoutError" }, "retried", "2026-12-06T12:01:00.000Z"],
    [
      { ok: false, status: null, error: "unusable device keys", permanent: true },
      "failed",
      undefined,
    ],
  ])("reads %j as %s", async (outcome, verdict, retryAt) => {
    const client = fakeClient([row()]);
    const result = await deliverPush(
      {},
      { client, keys: KEYS, send: async () => outcome, now: () => NOW },
    );
    expect(result[verdict as keyof typeof result]).toBe(1);
    expect(client.rpc).toHaveBeenLastCalledWith(
      "finish_push",
      expect.objectContaining({ p_ok: false, p_retry_at: retryAt }),
    );
  });

  it("gives up after the fifth attempt", async () => {
    const client = fakeClient([row({ attempts: 5 })]);
    const result = await deliverPush(
      {},
      { client, keys: KEYS, send: async () => ({ ok: false, status: 503 }), now: () => NOW },
    );
    expect(result.failed).toBe(1);
  });

  it("never logs a title, link or endpoint", async () => {
    const info = vi.spyOn(console, "info").mockImplementation(() => {});
    await deliverPush(
      {},
      { client: fakeClient([row()]), keys: KEYS, send: async () => ({ ok: true, status: 201 }) },
    );
    const logged = info.mock.calls.flat().join(" ");
    expect(logged).not.toMatch(/Gala|posts\/events|push\.test/);
  });

  it("keeps going when one device's send throws, and records it as a failed attempt", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    const client = fakeClient([row({ id: "o-bad" }), row({ id: "o-good" })]);
    const send = vi.fn(async (target: { endpoint: string }) => {
      if (send.mock.calls.length === 1) throw new TypeError("bad key " + target.endpoint);
      return { ok: true, status: 201 };
    });
    const result = await deliverPush({}, { client, keys: KEYS, send, now: () => NOW });
    expect(result).toEqual({ sent: 1, retried: 1, failed: 0, gone: 0 });
    expect(client.rpc).toHaveBeenCalledWith(
      "finish_push",
      expect.objectContaining({ p_id: "o-bad", p_ok: false, p_error: "TypeError" }),
    );
    expect(client.rpc).toHaveBeenCalledWith(
      "finish_push",
      expect.objectContaining({ p_id: "o-good", p_ok: true }),
    );
  });

  it("keeps going when one row cannot be recorded", async () => {
    const error = vi.spyOn(console, "error").mockImplementation(() => {});
    const rpc = vi.fn(async (name: string, args: { p_id?: string }) => {
      if (name === "claim_push_outbox")
        return { data: [row({ id: "o-1" }), row({ id: "o-2" })], error: null };
      return args.p_id === "o-1"
        ? { data: null, error: { code: "57014" } }
        : { data: null, error: null };
    });
    const client = { rpc } as unknown as PushDeps["client"];
    const result = await deliverPush(
      {},
      { client, keys: KEYS, send: async () => ({ ok: true, status: 201 }), now: () => NOW },
    );
    expect(result.sent).toBe(1);
    expect(error).toHaveBeenCalledTimes(1);
  });
});
