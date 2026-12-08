// The app's service worker (ADR 0024). It does four things only:
// 1. Opening the app with no connection shows the school's offline page instead of the browser's error.
// 2. Build files (/_next/static, content-hashed and the same for everyone) are kept to open faster.
// 3. Push notifications (ADR 0025): show them, and open their page when tapped.
// 4. Last-seen main tabs (ADR 0027), only where the page has opened a store for its signed-in alumnus: a reopen
//    shows the kept copy at once while the real page loads. Nothing else is stored: no other page, no API or data
//    response, never messages, profiles or staff pages. Phones get shared (Law 25).

const VERSION = "v1";
const OFFLINE_CACHE = `offline-${VERSION}`;
const STATIC_CACHE = `static-${VERSION}`;
const OFFLINE_URL = "/api/app/offline";
const OFFLINE_ASSETS = [OFFLINE_URL, "/api/app/icon/192"];

// ADR 0027. The page itself opens the store "pages-<user id>-<build>" (lib/pwa/kept-pages.ts) when the person is an
// alumnus at a school that has the feature, and deletes it otherwise: at sign-out, for anyone else, when the school
// turns it off. The worker never opens one; with no store, it keeps nothing and shows nothing.
const KEPT_PREFIX = "pages-";
const KEPT_TABS = ["/home", "/directory", "/posts", "/school", "/me"];
const KEPT_FOR = 24 * 60 * 60 * 1000;
const KEPT_AT = "x-kept-at";
const SESSION_USER = "x-session-user";

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(OFFLINE_CACHE)
      .then((cache) => cache.addAll(OFFLINE_ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  // Every other cache goes, kept tabs included: the page opens its store again when it next starts.
  const current = [OFFLINE_CACHE, STATIC_CACHE];
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names.filter((name) => !current.includes(name)).map((name) => caches.delete(name)),
        ),
      )
      // Navigation preload: the page request leaves while the worker is still starting, instead of after. Opening
      // the app from the Home Screen starts the worker first, so this is time the page no longer waits.
      .then(
        () => self.registration.navigationPreload && self.registration.navigationPreload.enable(),
      )
      .catch(() => {})
      .then(() => self.clients.claim()),
  );
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  if (request.mode === "navigate") {
    if (!url.search && KEPT_TABS.includes(url.pathname)) return keptTab(event, url.pathname);
    if (!url.search && url.pathname === "/") return start(event);
    // Network only. The offline page answers only when there is no network at all.
    const network = page(event);
    event.respondWith(network.catch(() => offlinePage()));
    event.waitUntil(network.then(checkOwner).catch(() => {}));
    return;
  }
  if (OFFLINE_ASSETS.includes(url.pathname)) {
    event.respondWith(fetch(request).catch(() => caches.match(url.pathname)));
    return;
  }
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(staticFile(request));
  }
  // Everything else (API, data, images) goes to the browser as if there were no service worker.
});

// The page from the network: the preloaded response when the browser started one.
async function page(event) {
  const preloaded = await event.preloadResponse;
  return preloaded || fetch(event.request);
}

// A main tab: the kept copy at once if there is a fresh one, the network otherwise. Either way the network page
// is fetched, and becomes the kept copy if it qualifies. The kept page refreshes itself once it starts.
function keptTab(event, pathname) {
  const network = page(event);
  const copy = network.then((response) => response.clone());
  event.respondWith(
    freshCopy(pathname)
      .then((kept) => kept || network)
      .catch(() => offlinePage()),
  );
  event.waitUntil(copy.then((response) => keep(pathname, response)).catch(() => {}));
}

// The app opens at "/", which sends an alumnus to /home. With a fresh kept /home, go there at once.
function start(event) {
  const network = page(event);
  event.respondWith(
    freshCopy("/home")
      .then((kept) => (kept ? Response.redirect(`${self.location.origin}/home`, 302) : network))
      .catch(() => offlinePage()),
  );
}

async function keptStore() {
  const names = await caches.keys();
  return names.find((name) => name.startsWith(KEPT_PREFIX)) || null;
}

async function dropKept() {
  const names = await caches.keys();
  await Promise.all(
    names.filter((name) => name.startsWith(KEPT_PREFIX)).map((name) => caches.delete(name)),
  );
}

/** The kept copy of a tab if it is less than 24 hours old. Never opens a store: opening one would create it. */
async function freshCopy(pathname) {
  try {
    const cacheName = await keptStore();
    if (!cacheName) return null;
    const kept = await caches.match(pathname, { cacheName });
    return kept && isFresh(kept, Date.now()) ? kept : null;
  } catch {
    return null;
  }
}

const isFresh = (response, now) => now - Number(response.headers.get(KEPT_AT)) < KEPT_FOR;

// Keeps a page only if a store is open and the page says it was drawn for that store's person and build (the
// marker lib/pwa/kept-pages.ts renders). A redirect or a refusal means the person may no longer see the tab:
// every kept copy goes.
// Every page the server sends says who it is for (proxy.ts). Kept tabs that belong to anyone else, or kept while
// no one is signed in any more (session ended, signed out elsewhere), are deleted.
async function checkOwner(response) {
  const user = response.headers.get(SESSION_USER);
  if (user === null) return;
  const name = await keptStore();
  if (name && (!user || !name.startsWith(`${KEPT_PREFIX}${user}-`))) await dropKept();
}

async function keep(pathname, response) {
  await checkOwner(response);
  const name = await keptStore();
  if (!name) return;
  if (
    response.type === "opaqueredirect" ||
    response.redirected ||
    [301, 302, 303, 307, 308, 401, 403].includes(response.status)
  ) {
    await dropKept();
    return;
  }
  if (
    response.status !== 200 ||
    !(response.headers.get("content-type") || "").includes("text/html")
  )
    return;
  const html = await response.text();
  // Next's streamed redirect is a <meta> element; text a member typed is escaped and can never be one.
  if (/<meta[^>]*\sid="__next-page-redirect"/.test(html)) {
    await dropKept();
    return;
  }
  if (!html.includes(`data-kept-pages="${name.slice(KEPT_PREFIX.length)}"`)) return;
  // The person may have signed out while the page loaded: never reopen a store that was deleted.
  if ((await keptStore()) !== name) return;
  const store = await caches.open(name);
  // Copies more than 24 hours old are never shown: delete them rather than leave them on the phone.
  const now = Date.now();
  for (const request of await store.keys()) {
    const stored = await store.match(request);
    if (!stored || !isFresh(stored, now)) await store.delete(request);
  }
  await store.put(
    pathname,
    new Response(html, {
      status: 200,
      headers: {
        "content-type": response.headers.get("content-type"),
        [KEPT_AT]: String(now),
      },
    }),
  );
}

async function offlinePage() {
  const page = await caches.match(OFFLINE_URL);
  return (
    page ?? new Response("Offline", { status: 503, headers: { "content-type": "text/plain" } })
  );
}

async function staticFile(request) {
  const cache = await caches.open(STATIC_CACHE);
  const stored = await cache.match(request);
  if (stored) return stored;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

// A path on this site only: a push can never send the person elsewhere.
function safeLink(link) {
  return typeof link === "string" && link.startsWith("/") && !link.startsWith("//") ? link : "/";
}

// The unread count on the installed app's icon (iPhone home screen, desktop dock). Not every browser has it.
function setBadge(count) {
  const nav = self.navigator;
  if (typeof count !== "number" || !nav || !nav.setAppBadge) return Promise.resolve();
  return (count > 0 ? nav.setAppBadge(count) : nav.clearAppBadge()).catch(() => {});
}

self.addEventListener("push", (event) => {
  let data = {};
  try {
    data = event.data ? event.data.json() : {};
  } catch {
    data = {};
  }
  if (!data.title) return;
  // One notification per conversation (or event, or request): a new push replaces the one already on screen.
  // `tag` should do that, but iOS stacks them ("13 new messages", "14 new messages"…), so close it first.
  const earlier = data.tag
    ? self.registration.getNotifications({ tag: data.tag }).catch(() => [])
    : Promise.resolve([]);
  event.waitUntil(
    Promise.all([earlier, setBadge(data.badge)])
      .then(([shown]) => shown.forEach((n) => n.close()))
      .then(() =>
        self.registration.showNotification(data.title, {
          body: data.body || "",
          icon: "/api/app/icon/192",
          tag: data.tag,
          data: { link: safeLink(data.link) },
        }),
      ),
  );
});

self.addEventListener("notificationclick", (event) => {
  event.notification.close();
  const url = new URL(
    safeLink(event.notification.data && event.notification.data.link),
    self.location.origin,
  ).href;
  event.waitUntil(
    self.clients.matchAll({ type: "window", includeUncontrolled: true }).then((windows) => {
      const open = windows.find((client) => new URL(client.url).origin === self.location.origin);
      if (open) return open.focus().then((client) => (client || open).navigate(url));
      return self.clients.openWindow(url);
    }),
  );
});
