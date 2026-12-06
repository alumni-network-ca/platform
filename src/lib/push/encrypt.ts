// Web Push message encryption, RFC 8291 (aes128gcm, RFC 8188), with Web Crypto only (ADR 0025).
// Tested against the RFC's own example in Appendix A.
import { concat, fromBase64Url, p256Jwk, utf8 } from "./bytes";

/** The browser's keys from its PushSubscription: `keys.p256dh` and `keys.auth`, base64url. */
export type SubscriptionKeys = { p256dh: string; auth: string };

/** Fixed for tests (the RFC example); random otherwise. */
export type EncryptOptions = {
  /** The sender's one-time key pair: private `d` and uncompressed public key, base64url. */
  senderKeys?: { privateKey: string; publicKey: string };
  salt?: Uint8Array;
};

const RECORD_SIZE = 4096;

async function hkdf(
  salt: Uint8Array<ArrayBuffer>,
  ikm: Uint8Array<ArrayBuffer>,
  info: Uint8Array<ArrayBuffer>,
  length: number,
) {
  const key = await crypto.subtle.importKey("raw", ikm, "HKDF", false, ["deriveBits"]);
  return new Uint8Array(
    await crypto.subtle.deriveBits({ name: "HKDF", hash: "SHA-256", salt, info }, key, length * 8),
  );
}

async function senderKeyPair(options: EncryptOptions) {
  if (options.senderKeys) {
    const publicKey = fromBase64Url(options.senderKeys.publicKey);
    const privateKey = await crypto.subtle.importKey(
      "jwk",
      p256Jwk(publicKey, options.senderKeys.privateKey),
      { name: "ECDH", namedCurve: "P-256" },
      false,
      ["deriveBits"],
    );
    return { privateKey, publicKey };
  }
  const pair = (await crypto.subtle.generateKey({ name: "ECDH", namedCurve: "P-256" }, true, [
    "deriveBits",
  ])) as CryptoKeyPair;
  const publicKey = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  return { privateKey: pair.privateKey, publicKey };
}

/** The request body for a push: the aes128gcm header (salt, record size, sender key) then one encrypted record. */
export async function encryptPayload(
  payload: Uint8Array,
  keys: SubscriptionKeys,
  options: EncryptOptions = {},
): Promise<Uint8Array<ArrayBuffer>> {
  // One record holds the payload, its delimiter and the 16-byte tag.
  if (payload.length > RECORD_SIZE - 17) throw new Error("push payload too large");
  const uaPublic = fromBase64Url(keys.p256dh);
  const authSecret = fromBase64Url(keys.auth);
  const salt = new Uint8Array(options.salt ?? crypto.getRandomValues(new Uint8Array(16)));
  const sender = await senderKeyPair(options);

  const browserKey = await crypto.subtle.importKey(
    "jwk",
    p256Jwk(uaPublic),
    { name: "ECDH", namedCurve: "P-256" },
    false,
    [],
  );
  const ecdhSecret = new Uint8Array(
    await crypto.subtle.deriveBits({ name: "ECDH", public: browserKey }, sender.privateKey, 256),
  );

  // RFC 8291 §3.4: the input keying material mixes the auth secret and both public keys in.
  const keyInfo = concat(utf8("WebPush: info\0"), uaPublic, sender.publicKey);
  const ikm = await hkdf(authSecret, ecdhSecret, keyInfo, 32);
  const cek = await hkdf(salt, ikm, utf8("Content-Encoding: aes128gcm\0"), 16);
  const nonce = await hkdf(salt, ikm, utf8("Content-Encoding: nonce\0"), 12);

  const key = await crypto.subtle.importKey("raw", cek, "AES-GCM", false, ["encrypt"]);
  // 0x02: the last (and only) record, no padding.
  const record = concat(payload, new Uint8Array([2]));
  const ciphertext = new Uint8Array(
    await crypto.subtle.encrypt({ name: "AES-GCM", iv: nonce }, key, record),
  );

  const header = new Uint8Array(16 + 4 + 1);
  header.set(salt, 0);
  new DataView(header.buffer).setUint32(16, RECORD_SIZE);
  header[20] = sender.publicKey.length;
  return concat(header, sender.publicKey, ciphertext);
}
