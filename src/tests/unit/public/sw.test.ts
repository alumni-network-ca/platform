// @vitest-environment node
import { readFileSync } from "node:fs";
import path from "node:path";
import { beforeEach, describe, expect, it, vi } from "vitest";

// public/sw.js (ADR 0024) run against a fake browser: what it stores, and what it never stores. Pages and API
// responses must never reach a cache, because phones get shared (Law 25).

const ORIGIN = "https://herzliah.alumninetwork.ca";
const source = readFileSync(path.join(process.cwd(), "public/sw.js"), "utf8");

type Listener = (event: FakeEvent) => void;
type FakeEvent = {
  request?: Request;
  data?: { json: () => unknown } | null;
  notification?: { close: () => void; data?: { link?: string } };
  respondWith: (response: Promise<Response> | Response) => void;
  waitUntil: (work: Promise<unknown>) => void;
  responded?: Promise<Response>;
  preloadResponse?: Promise<Response | undefined>;
  work?: Promise<unknown>;
};

function fakeCaches() {
  const stores = new Map<string, Map<string, Response>>();
  const keyOf = (request: Request | string) =>
    typeof request === "string" ? new URL(request, ORIGIN).href : request.url;
  const open = async (name: string) => {
    if (!stores.has(name)) stores.set(name, new Map());
    const store = stores.get(name)!;
    return {
      match: async (request: Request | string) => store.get(keyOf(request))?.clone(),
      put: async (request: Request | string, response: Response) => {
        store.set(keyOf(request), response);
      },
      addAll: async (urls: string[]) => {
        for (const url of urls) store.set(keyOf(url), new Response(`stored ${url}`));
      },
    };
  };
  return {
    stores,
    api: {
      open,
      keys: async () => [...stores.keys()],
      delete: async (name: string) => stores.delete(name),
      match: async (request: Request | string) => {
        for (const store of stores.values()) {
          const hit = store.get(keyOf(request));
          if (hit) return hit.clone();
        }
        return undefined;
      },
    },
  };
}

function boot(network: (request: Request) => Promise<Response>) {
  const listeners = new Map<string, Listener>();
  const caches = fakeCaches();
  const openWindows: {
    url: string;
    focus: ReturnType<typeof vi.fn>;
    navigate: ReturnType<typeof vi.fn>;
  }[] = [];
  const shown: { close: ReturnType<typeof vi.fn> }[] = [];
  const navigator = {
    setAppBadge: vi.fn(async (count: number) => void count),
    clearAppBadge: vi.fn(async () => {}),
  };
  const self = {
    navigator,
    location: new URL(ORIGIN),
    addEventListener: (type: string, listener: Listener) => listeners.set(type, listener),
    skipWaiting: vi.fn(async () => {}),
    clients: {
      claim: vi.fn(async () => {}),
      matchAll: vi.fn(async () => openWindows),
      openWindow: vi.fn(async () => null),
    },
    registration: {
      showNotification: vi.fn(async () => {}),
      getNotifications: vi.fn(async () => shown),
    },
  };
  const fetch = vi.fn((input: Request | string) =>
    network(typeof input === "string" ? new Request(new URL(input, ORIGIN)) : input),
  );
  new Function("self", "caches", "fetch", source)(self, caches.api, fetch);

  const dispatch = (type: string, request?: Request, extra: Partial<FakeEvent> = {}) => {
    const event: FakeEvent = {
      ...extra,
      request,
      respondWith: (response) => {
        event.responded = Promise.resolve(response);
      },
      waitUntil: (work) => {
        event.work = work;
      },
    };
    listeners.get(type)!(event);
    return event;
  };
  return { dispatch, caches, fetch, self, openWindows, shown };
}

const page = (pathname: string) => {
  const request = new Request(`${ORIGIN}${pathname}`);
  Object.defineProperty(request, "mode", { value: "navigate" });
  return request;
};
const online = async (request: Request) => new Response(`network ${new URL(request.url).pathname}`);
const offline = async () => {
  throw new TypeError("Failed to fetch");
};

async function installed(network = online) {
  const sw = boot(network);
  await sw.dispatch("install").work;
  await sw.dispatch("activate").work;
  return sw;
}

/** Every URL in every cache. */
const storedUrls = (sw: Awaited<ReturnType<typeof installed>>) =>
  [...sw.caches.stores.values()].flatMap((store) => [...store.keys()]);

describe("service worker", () => {
  let sw: Awaited<ReturnType<typeof installed>>;
  beforeEach(async () => {
    sw = await installed();
  });

  it("stores only the offline page and its icon when it installs", () => {
    expect(storedUrls(sw).sort()).toEqual([
      `${ORIGIN}/api/app/icon/192`,
      `${ORIGIN}/api/app/offline`,
    ]);
  });

  it("never stores a page, private or not", async () => {
    for (const pathname of ["/home", "/directory", "/directory/abc", "/me", "/posts", "/"]) {
      const response = await sw.dispatch("fetch", page(pathname)).responded;
      expect(await response!.text()).toBe(`network ${pathname}`);
    }
    expect(storedUrls(sw)).not.toContain(`${ORIGIN}/me`);
    expect(storedUrls(sw).every((url) => /\/api\/app\/(offline|icon\/192)$/.test(url))).toBe(true);
  });

  it("leaves API, data and other requests to the browser, untouched", () => {
    for (const url of [
      "/api/directory?q=a",
      "/me?_rsc=1",
      "/herzliah-logo.png",
      "https://example.supabase.co/rest/v1/profiles",
    ])
      expect(sw.dispatch("fetch", new Request(new URL(url, ORIGIN))).responded).toBeUndefined();
    expect(
      sw.dispatch("fetch", new Request(`${ORIGIN}/me`, { method: "POST" })).responded,
    ).toBeUndefined();
  });

  it("keeps build files, which are the same for everyone", async () => {
    const chunk = new Request(`${ORIGIN}/_next/static/chunks/app-1a2b.js`);
    await sw.dispatch("fetch", chunk).responded;
    expect(storedUrls(sw)).toContain(chunk.url);
    sw.fetch.mockClear();
    const again = await sw.dispatch("fetch", chunk).responded;
    expect(await again!.text()).toBe("network /_next/static/chunks/app-1a2b.js");
    expect(sw.fetch).not.toHaveBeenCalled();
  });

  it("uses the page the browser preloaded while it started, and stores it neither", async () => {
    const preloadSw = boot(online);
    const enable = vi.fn(async () => {});
    Object.assign(preloadSw.self.registration, { navigationPreload: { enable } });
    await preloadSw.dispatch("install").work;
    await preloadSw.dispatch("activate").work;
    expect(enable).toHaveBeenCalled();
    preloadSw.fetch.mockClear();
    const response = await preloadSw.dispatch("fetch", page("/me"), {
      preloadResponse: Promise.resolve(new Response("preloaded /me")),
    }).responded;
    expect(await response!.text()).toBe("preloaded /me");
    expect(preloadSw.fetch).not.toHaveBeenCalled();
    expect(storedUrls(preloadSw)).not.toContain(`${ORIGIN}/me`);
  });

  it("with no connection, any page opens the offline page", async () => {
    const offlineSw = await installed();
    offlineSw.fetch.mockImplementation(offline);
    const response = await offlineSw.dispatch("fetch", page("/directory")).responded;
    expect(await response!.text()).toBe("stored /api/app/offline");
  });

  it("drops caches of older versions when it activates", async () => {
    const fresh = boot(online);
    await (
      await fresh.caches.api.open("static-v0")
    ).put(`${ORIGIN}/_next/static/old.js`, new Response("old"));
    await fresh.dispatch("install").work;
    await fresh.dispatch("activate").work;
    expect([...fresh.caches.stores.keys()]).not.toContain("static-v0");
  });
});

describe("service worker notifications", () => {
  const push = (payload: unknown) => ({ data: { json: () => payload } });

  it("shows a push with the school's icon, its title and text", async () => {
    const sw = await installed();
    await sw.dispatch(
      "push",
      undefined,
      push({
        title: "New event: Gala",
        body: "Open it to see the details and answer.",
        link: "/posts/events/e-1",
        tag: "n-1",
      }),
    ).work;
    expect(sw.self.registration.showNotification).toHaveBeenCalledWith("New event: Gala", {
      body: "Open it to see the details and answer.",
      icon: "/api/app/icon/192",
      tag: "n-1",
      data: { link: "/posts/events/e-1" },
    });
  });

  it("replaces the notification already on screen for the same thing (iOS ignores tag)", async () => {
    const sw = await installed();
    const earlier = { close: vi.fn() };
    sw.shown.push(earlier);
    await sw.dispatch(
      "push",
      undefined,
      push({ title: "New message", body: "3 new messages", tag: "n-1" }),
    ).work;
    expect(sw.self.registration.getNotifications).toHaveBeenCalledWith({ tag: "n-1" });
    expect(earlier.close).toHaveBeenCalled();
    expect(sw.self.registration.showNotification).toHaveBeenCalledOnce();
  });

  it("puts the unread count on the app icon, and clears it at zero", async () => {
    const sw = await installed();
    await sw.dispatch("push", undefined, push({ title: "New message", tag: "n-1", badge: 4 })).work;
    expect(sw.self.navigator.setAppBadge).toHaveBeenCalledWith(4);
    await sw.dispatch("push", undefined, push({ title: "New message", tag: "n-1", badge: 0 })).work;
    expect(sw.self.navigator.clearAppBadge).toHaveBeenCalled();
  });

  it("never keeps a link to another site", async () => {
    const sw = await installed();
    for (const link of ["https://evil.test/x", "//evil.test/x", "javascript:alert(1)"]) {
      await sw.dispatch("push", undefined, push({ title: "Hi", link })).work;
      expect(sw.self.registration.showNotification).toHaveBeenLastCalledWith(
        "Hi",
        expect.objectContaining({ data: { link: "/" } }),
      );
    }
  });

  it("ignores an empty or unreadable push", async () => {
    const sw = await installed();
    sw.dispatch("push", undefined, { data: null });
    sw.dispatch("push", undefined, {
      data: {
        json: () => {
          throw new SyntaxError("bad");
        },
      },
    });
    expect(sw.self.registration.showNotification).not.toHaveBeenCalled();
  });

  it("a tap opens the page, in the app if it is already open", async () => {
    const sw = await installed();
    const close = vi.fn();
    await sw.dispatch("notificationclick", undefined, {
      notification: { close, data: { link: "/posts/events/e-1" } },
    }).work;
    expect(close).toHaveBeenCalled();
    expect(sw.self.clients.openWindow).toHaveBeenCalledWith(`${ORIGIN}/posts/events/e-1`);

    const navigate = vi.fn(async () => null);
    const open = { url: `${ORIGIN}/home`, navigate, focus: vi.fn() };
    open.focus.mockResolvedValue(open);
    sw.openWindows.push(open);
    await sw.dispatch("notificationclick", undefined, {
      notification: { close, data: { link: "/admin/approvals" } },
    }).work;
    expect(navigate).toHaveBeenCalledWith(`${ORIGIN}/admin/approvals`);
  });
});
