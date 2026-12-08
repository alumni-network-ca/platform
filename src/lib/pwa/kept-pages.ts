// Last-seen main tabs kept on the phone (ADR 0027). The page decides who the store belongs to; the service worker
// (public/sw.js) only fills and reads the store the page opened. Keep the names in step with sw.js.
import { homeFor, type AccountState } from "@/lib/auth/home";

export const KEPT_PREFIX = "pages-";

/** A page drawn this long before the app started on it came from the phone: it refreshes itself. */
export const KEPT_AFTER_MS = 30_000;

/**
 * Whether the person's main tabs may be kept on this phone: the school has the feature and the person is an
 * alumnus who uses the network. Staff, reviewers and platform admins never: what they see is far wider.
 */
export function keepsPages(state: AccountState | null, featureOn: boolean): boolean {
  if (!featureOn || !state || state.platformAdmin) return false;
  return state.membership?.role === "alumni" && homeFor(state) === "/home";
}

/** When the server drew the page: the page compares it with the phone's clock when it starts. */
export const drawnAt = () => Date.now();

/** The store's key, also written in the page as its marker: the worker keeps only pages that carry it. */
export const keptKey = (user: string, build: string) => `${user}-${build}`;

/**
 * Makes the phone's stores match who is signed in: deletes every store but this key's, and opens this key's.
 * With no key (signed out, not an alumnus, the feature off), every kept page goes. Never throws.
 */
export async function syncKeptPages(key: string | null): Promise<void> {
  try {
    if (typeof caches === "undefined") return;
    const keep = key && `${KEPT_PREFIX}${key}`;
    const names = await caches.keys();
    await Promise.all(
      names
        .filter((name) => name.startsWith(KEPT_PREFIX) && name !== keep)
        .map((name) => caches.delete(name)),
    );
    if (keep) await caches.open(keep);
  } catch {
    // Storage blocked (private mode): nothing was kept either.
  }
}
