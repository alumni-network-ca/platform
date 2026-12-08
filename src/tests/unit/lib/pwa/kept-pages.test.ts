import { afterEach, describe, expect, it, vi } from "vitest";
import type { AccountState } from "@/lib/auth/home";
import { keepsPages, keptKey, syncKeptPages } from "@/lib/pwa/kept-pages";

// ADR 0027: whose tabs a phone may keep, and the page keeping the phone's stores in step with who is signed in.

const alumnus: AccountState = {
  membership: { role: "alumni", status: "active" },
  profile: { status: "active", onboardingComplete: true },
  request: "approved",
};

describe("keepsPages", () => {
  it("keeps an alumnus's tabs only where the school has the feature", () => {
    expect(keepsPages(alumnus, true)).toBe(true);
    expect(keepsPages(alumnus, false)).toBe(false);
    expect(keepsPages(null, true)).toBe(false);
  });

  it("never for staff, reviewers, platform admins, or alumni not yet using the network", () => {
    for (const role of ["school_admin", "reviewer", "student"] as const)
      expect(keepsPages({ ...alumnus, membership: { role, status: "active" } }, true)).toBe(false);
    expect(keepsPages({ ...alumnus, platformAdmin: true }, true)).toBe(false);
    expect(
      keepsPages({ ...alumnus, profile: { status: "active", onboardingComplete: false } }, true),
    ).toBe(false);
    expect(
      keepsPages({ ...alumnus, membership: { role: "alumni", status: "suspended" } }, true),
    ).toBe(false);
  });
});

describe("syncKeptPages", () => {
  afterEach(() => vi.unstubAllGlobals());

  function fakeCaches(names: string[]) {
    const stores = new Set(names);
    vi.stubGlobal("caches", {
      keys: async () => [...stores],
      delete: async (name: string) => stores.delete(name),
      open: async (name: string) => void stores.add(name),
    });
    return stores;
  }

  it("opens this person's store and deletes every other person's or build's", async () => {
    const stores = fakeCaches(["pages-user-2-b1", "pages-user-1-b0", "static-v1"]);
    await syncKeptPages(keptKey("user-1", "b1"));
    expect([...stores].sort()).toEqual(["pages-user-1-b1", "static-v1"]);
  });

  it("with no one to keep for (sign-out, feature off), deletes every kept tab", async () => {
    const stores = fakeCaches(["pages-user-1-b1", "offline-v1"]);
    await syncKeptPages(null);
    expect([...stores]).toEqual(["offline-v1"]);
  });

  it("never throws when storage is blocked", async () => {
    vi.stubGlobal("caches", {
      keys: async () => {
        throw new Error("SecurityError");
      },
    });
    await expect(syncKeptPages(null)).resolves.toBeUndefined();
  });
});
