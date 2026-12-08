# 0024: Service worker — an offline page, never stored pages

- **Status:** Accepted · **Date:** 2026-12-06 · **Related:** [install-app spec](../design/install-app.md), EPIC-NOTIF (push, next)

## Context

The platform installs as a home-screen app per school. Opened with no connection, an installed app without a
service worker shows the browser's error page, which looks broken. Push notifications (EPIC-NOTIF) also need a
service worker.

A service worker can also store pages so they open offline. Here that would put the directory, profiles and `/me`
(other alumni's names, jobs, contact details) on the phone, readable by anyone who picks it up, after sign-out and
long after the person lost access. Phones get shared and lent; Law 25 asks us to keep personal information only
where it is needed.

## Decision

- **One service worker, `public/sw.js`, plain JavaScript**, registered at `/` on production builds only
  (`components/ServiceWorker.tsx`). In development it would serve stale build files over hot reload, so there it is
  unregistered. Served with `no-cache` so a new version is picked up on the next visit.
- **Pages and API responses are never stored**, except an alumnus's main tabs where the school has turned on
  [ADR 0027](0027-pages-on-device.md) (proposed; the feature ships off). Every page request goes to the network. When the network fails
  (no connection at all, not an error page from the server), the worker answers with the address's **offline page**.
  API, data (`_rsc`), images and other sites' requests are not touched.
- **What it stores**, and nothing else:
  - the offline page (`/api/app/offline`, per school: its name, colour and icon, in English and French, no personal
    data) and its 192 px icon, stored at install;
  - build files under `/_next/static/`: content-hashed, identical for every visitor, no personal data.
- **Navigation preload** is on where the browser has it: a page request leaves while the worker starts, and the
  worker answers with that response. It is the network's answer, stored nowhere, so the rule above still holds.
- **Each version has its own caches**; activating a new version deletes the old ones.
- **Push** handlers join this file with EPIC-NOTIF (ADR to follow).
- `public/sw.js` is unit-tested by running it against a fake browser: the test fails if a page or API response
  is ever stored.

## Consequences

- An installed app with no connection shows a branded "You're offline" page that reloads itself when the
  connection returns, instead of the browser's error.
- No page opens offline, even one seen a minute ago. This is deliberate: offline reading of the directory or
  profiles would need its own decision (what is stored, for how long, wiped at sign-out) and is out of scope.
- `proxy.ts` skips `/sw.js` so the root site does not rewrite it into `/site`.
