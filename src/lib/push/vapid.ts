// VAPID, RFC 8292: proves to the push service that pushes come from us (ADR 0025). An ES256 JWT signed with Web
// Crypto; the push service checks it against the public key the browser subscribed with.
import { fromBase64Url, p256Jwk, toBase64Url, utf8 } from "./bytes";

export type VapidKeys = {
  /** Uncompressed P-256 public key, base64url (NEXT_PUBLIC_VAPID_PUBLIC_KEY). */
  publicKey: string;
  /** The private scalar `d`, base64url (VAPID_PRIVATE_KEY). */
  privateKey: string;
  /** mailto: or https: contact for the push service. */
  subject: string;
};

/** JWTs live 12 hours; the RFC allows at most 24. */
const LIFETIME_SECONDS = 12 * 60 * 60;

/** The Authorization header for a push to this endpoint. */
export async function vapidAuthorization(
  endpoint: string,
  keys: VapidKeys,
  now: Date = new Date(),
): Promise<string> {
  const header = toBase64Url(utf8(JSON.stringify({ typ: "JWT", alg: "ES256" })));
  const claims = toBase64Url(
    utf8(
      JSON.stringify({
        aud: new URL(endpoint).origin,
        exp: Math.floor(now.getTime() / 1000) + LIFETIME_SECONDS,
        sub: keys.subject,
      }),
    ),
  );
  const signingInput = `${header}.${claims}`;
  const key = await crypto.subtle.importKey(
    "jwk",
    p256Jwk(fromBase64Url(keys.publicKey), keys.privateKey),
    { name: "ECDSA", namedCurve: "P-256" },
    false,
    ["sign"],
  );
  // Web Crypto returns r ‖ s (64 bytes), which is exactly JWS's ES256 signature format.
  const signature = new Uint8Array(
    await crypto.subtle.sign({ name: "ECDSA", hash: "SHA-256" }, key, utf8(signingInput)),
  );
  return `vapid t=${signingInput}.${toBase64Url(signature)}, k=${keys.publicKey}`;
}

/** A new key pair for `npm run vapid:keys`. */
export async function generateVapidKeys(): Promise<{ publicKey: string; privateKey: string }> {
  const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
    "sign",
    "verify",
  ])) as CryptoKeyPair;
  const publicKey = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  return { publicKey: toBase64Url(publicKey), privateKey: jwk.d! };
}
