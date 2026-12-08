// The app's service worker (ADR 0024). It does three things only:
// 1. Opening the app with no connection shows the school's offline page instead of the browser's error.
// 2. Build files (/_next/static, content-hashed and the same for everyone) are kept to open faster.
// Pages and API responses are NEVER stored: phones get shared, and the directory, profiles and /me hold other
// people's personal information (Law 25). Every page comes from the network or not at all.
// 3. Push notifications (ADR 0025): show them, and open their page when tapped.

const VERSION = "v1";
const OFFLINE_CACHE = `offline-${VERSION}`;
const STATIC_CACHE = `static-${VERSION}`;
const OFFLINE_URL = "/api/app/offline";
const OFFLINE_ASSETS = [OFFLINE_URL, "/api/app/icon/192"];

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches
      .open(OFFLINE_CACHE)
      .then((cache) => cache.addAll(OFFLINE_ASSETS))
      .then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  const keep = [OFFLINE_CACHE, STATIC_CACHE];
  event.waitUntil(
    caches
      .keys()
      .then((names) =>
        Promise.all(
          names.filter((name) => !keep.includes(name)).map((name) => caches.delete(name)),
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
    // Network only. The offline page answers only when there is no network at all, never a stored page.
    event.respondWith(page(event).catch(() => offlinePage()));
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

// The page from the network: the preloaded response when the browser started one (never stored either).
async function page(event) {
  const preloaded = await event.preloadResponse;
  return preloaded || fetch(event.request);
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
