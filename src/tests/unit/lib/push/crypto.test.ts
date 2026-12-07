// @vitest-environment node
import { createDecipheriv, createECDH, createPublicKey, hkdfSync, verify } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import { fromBase64Url, toBase64Url } from "@/lib/push/bytes";
import { encryptPayload } from "@/lib/push/encrypt";
import { sendPush } from "@/lib/push/send";
import { generateVapidKeys, vapidAuthorization } from "@/lib/push/vapid";

// Web Push with Web Crypto (ADR 0025): RFC 8291's own example, an independent decryption with Node's crypto, and a
// VAPID JWT that verifies with the public key. node:crypto appears only here, to check our Web Crypto code.

// RFC 8291 Appendix A.
const RFC = {
  plaintext: "When I grow up, I want to be a watermelon",
  asPrivate: "yfWPiYE-n46HLnH0KqZOF1fJJU3MYrct3AELtAQ-oRw",
  asPublic:
    "BP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A8",
  uaPrivate: "q1dXpw3UpT5VOmu_cf_v6ih07Aems3njxI-JWgLcM94",
  uaPublic:
    "BCVxsr7N_eNgVRqvHtD0zTZsEc6-VV-JvLexhqUzORcxaOzi6-AYWXvTBHm4bjyPjs7Vd8pZGH6SRpkNtoIAiw4",
  salt: "DGv6ra1nlYgDCS1FRnbzlw",
  authSecret: "BTBZMqHH6r4Tts7J_aSIgg",
  body: "DGv6ra1nlYgDCS1FRnbzlwAAEABBBP4z9KsN6nGRTbVYI_c7VJSPQTBtkgcy27mlmlMoZIIgDll6e3vCYLocInmYWAmS6TlzAC8wEqKK6PBru3jl7A_yl95bQpu6cVPTpK4Mqgkf1CXztLVBSt2Ks3oZwbuwXPXLWyouBWLVWGNWQexSgSxsj_Qulcy4a-fN",
};

/** Decrypts a push body as a browser would, with Node's own crypto: an implementation independent of ours. */
function decrypt(
  body: Uint8Array,
  uaPrivate: string,
  uaPublic: string,
  authSecret: string,
): string {
  const salt = body.slice(0, 16);
  const idLength = body[20]!;
  const senderPublic = body.slice(21, 21 + idLength);
  const ciphertext = body.slice(21 + idLength);
  const ecdh = createECDH("prime256v1");
  ecdh.setPrivateKey(fromBase64Url(uaPrivate));
  const secret = ecdh.computeSecret(senderPublic);
  const info = Buffer.concat([
    Buffer.from("WebPush: info\0"),
    fromBase64Url(uaPublic),
    senderPublic,
  ]);
  const ikm = Buffer.from(hkdfSync("sha256", secret, fromBase64Url(authSecret), info, 32));
  const cek = Buffer.from(hkdfSync("sha256", ikm, salt, "Content-Encoding: aes128gcm\0", 16));
  const nonce = Buffer.from(hkdfSync("sha256", ikm, salt, "Content-Encoding: nonce\0", 12));
  const decipher = createDecipheriv("aes-128-gcm", cek, nonce);
  decipher.setAuthTag(ciphertext.slice(-16));
  const record = Buffer.concat([decipher.update(ciphertext.slice(0, -16)), decipher.final()]);
  expect(record.at(-1)).toBe(2);
  return record.subarray(0, -1).toString("utf8");
}

describe("encryptPayload (RFC 8291)", () => {
  it("produces the RFC's example message byte for byte", async () => {
    const body = await encryptPayload(
      new TextEncoder().encode(RFC.plaintext),
      { p256dh: RFC.uaPublic, auth: RFC.authSecret },
      {
        senderKeys: { privateKey: RFC.asPrivate, publicKey: RFC.asPublic },
        salt: fromBase64Url(RFC.salt),
      },
    );
    expect(toBase64Url(body)).toBe(RFC.body);
  });

  it("with fresh keys, a browser can read it", async () => {
    const payload = JSON.stringify({ title: "New event: Gala", link: "/posts/events/1" });
    const body = await encryptPayload(new TextEncoder().encode(payload), {
      p256dh: RFC.uaPublic,
      auth: RFC.authSecret,
    });
    expect(decrypt(body, RFC.uaPrivate, RFC.uaPublic, RFC.authSecret)).toBe(payload);
    // A new salt and sender key every time.
    const again = await encryptPayload(new TextEncoder().encode(payload), {
      p256dh: RFC.uaPublic,
      auth: RFC.authSecret,
    });
    expect(toBase64Url(again.slice(0, 16))).not.toBe(toBase64Url(body.slice(0, 16)));
  });

  it("refuses a payload too large for one record", async () => {
    await expect(
      encryptPayload(new Uint8Array(5000), { p256dh: RFC.uaPublic, auth: RFC.authSecret }),
    ).rejects.toThrow(/too large/);
  });
});

describe("sendPush", () => {
  it("reports keys that are not a P-256 point as a permanent failure, without throwing or sending", async () => {
    const fetch = vi.fn();
    const outcome = await sendPush(
      // Right size and prefix (0x04, 65 bytes), but not on the curve.
      { endpoint: "https://push.test/1", p256dh: "B".repeat(87), auth: "a".repeat(22) },
      { title: "t", body: "b", link: "/", tag: "n", type: "event_published" },
      {
        keys: { ...(await generateVapidKeys()), subject: "mailto:support@alumninetwork.ca" },
        topic: "n",
        fetch,
      },
    );
    expect(outcome).toEqual({
      ok: false,
      status: null,
      error: "unusable device keys",
      permanent: true,
    });
    expect(fetch).not.toHaveBeenCalled();
  });
});

describe("vapidAuthorization (RFC 8292)", () => {
  it("signs a JWT for the push service's origin that verifies with the public key", async () => {
    const keys = { ...(await generateVapidKeys()), subject: "mailto:support@alumninetwork.ca" };
    const now = new Date("2026-12-06T12:00:00Z");
    const header = await vapidAuthorization("https://fcm.googleapis.com/fcm/send/abc", keys, now);
    const match = header.match(/^vapid t=([^.]+)\.([^.]+)\.([^,]+), k=(.+)$/);
    expect(match).not.toBeNull();
    const [, head, claims, signature, k] = match!;
    expect(k).toBe(keys.publicKey);
    expect(JSON.parse(new TextDecoder().decode(fromBase64Url(head!)))).toEqual({
      typ: "JWT",
      alg: "ES256",
    });
    expect(JSON.parse(new TextDecoder().decode(fromBase64Url(claims!)))).toEqual({
      aud: "https://fcm.googleapis.com",
      exp: now.getTime() / 1000 + 12 * 60 * 60,
      sub: "mailto:support@alumninetwork.ca",
    });
    const publicKey = createPublicKey({
      key: {
        kty: "EC",
        crv: "P-256",
        x: toBase64Url(fromBase64Url(keys.publicKey).slice(1, 33)),
        y: toBase64Url(fromBase64Url(keys.publicKey).slice(33)),
      },
      format: "jwk",
    });
    expect(
      verify(
        "sha256",
        Buffer.from(`${head}.${claims}`),
        { key: publicKey, dsaEncoding: "ieee-p1363" },
        fromBase64Url(signature!),
      ),
    ).toBe(true);
  });
});

describe("src/lib/push", () => {
  it("imports nothing Node-only, so it runs on Cloudflare Workers", () => {
    const dir = path.join(process.cwd(), "src/lib/push");
    for (const file of readdirSync(dir)) {
      const source = readFileSync(path.join(dir, file), "utf8");
      expect(source, file).not.toMatch(
        /from "(node:)?(crypto|https?|buffer|net|tls)"|\bBuffer\.|web-push/,
      );
    }
  });
});
