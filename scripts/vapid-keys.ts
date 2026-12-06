// Prints a new Web Push key pair (ADR 0025) for one environment: the public key goes in
// NEXT_PUBLIC_VAPID_PUBLIC_KEY, the private one in VAPID_PRIVATE_KEY (a secret: Vercel / Workers settings only).
// Same Web Crypto calls as src/lib/push/vapid.ts generateVapidKeys(); kept standalone so plain Node runs it.
const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, "-")
    .replace(/\//g, "_")
    .replace(/=+$/, "");

async function main() {
  const pair = (await crypto.subtle.generateKey({ name: "ECDSA", namedCurve: "P-256" }, true, [
    "sign",
    "verify",
  ])) as CryptoKeyPair;
  const raw = new Uint8Array(await crypto.subtle.exportKey("raw", pair.publicKey));
  const jwk = await crypto.subtle.exportKey("jwk", pair.privateKey);
  console.log(`NEXT_PUBLIC_VAPID_PUBLIC_KEY=${base64url(raw)}`);
  console.log(`VAPID_PRIVATE_KEY=${jwk.d}`);
}

void main();
