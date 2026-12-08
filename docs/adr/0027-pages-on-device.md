# 0027: Last-seen pages kept on the phone, so the app reopens at once

- **Status:** Proposed (needs Noah, DEC-19: privacy) · **Date:** 2026-12-07 · **Related:**
  [0024](0024-service-worker.md) (amends it), [0002](0002-accounts-and-memberships.md),
  [0005](0005-authorization-model.md), [0021](0021-school-features.md), [0026](0026-messages.md),
  [nav-bar spec §2b](../design/nav-bar.md)

## Context

Gab asked (2026-12-07) for the installed app to reopen like a native one: the pages are already on the phone and
show at once, then only the data changes.

PR #347 made opening faster without storing anything personal:

- iOS shows the school's launch screen instead of white, and the first-load splash streams at once;
- the main tabs prefetch their whole page, and pages seen in the last minute show again from memory;
- the service worker uses navigation preload; JS and CSS already come from the phone (ADR 0024).

What is still slow is a **cold reopen**. iOS kills a backgrounded app after a while, and opening it again is a full
page load. Nothing can show until the server has woken, checked the session and read the database for that page.
On a phone network that is one to three seconds of splash screen. Memory caches are gone by then, and ADR 0024
forbids anything else: pages and data are never stored on the device, because phones get shared and the
directory, profiles and `/me` hold other people's personal information (Law 25).

So "instant reopen" is not a speed fix. It means **keeping personal information on the phone**, which is a
privacy decision. ADR 0026 already said the same for messages ("nothing private may be cached on the device").

### What a page holds

| Kind | Pages | Personal information |
|---|---|---|
| School and layout | splash, nav frame, skeletons, school page, translations | none |
| The person's own | `/me`, the bar's name and counts, notification settings | theirs |
| Other members' | `/home` (recently joined), `/directory`, profiles, posts and events (Going lists) | other alumni's names, jobs, cities, contact choices |
| Private conversations | `/messages` | message text: sensitive |
| Staff | `/admin/**` | full records, sign-up requests, audit log |

### Who could read what the phone keeps

While the person is signed in, the stored pages add **nothing** an attacker can't already see: anyone holding the
unlocked phone can open the app and read the same pages live, because the session lasts. The added exposure is:

1. **After sign-out.** The pages would still be on the phone unless sign-out wipes them.
2. **After access ends on the server** (membership revoked, profile hidden, a person who asked to be removed).
   The phone shows the old copy until the app next reaches the server.
3. **Without the app.** Someone reads the browser's storage directly (a backup, a jailbroken or unlocked shared
   computer). The storage is not encrypted by us.
4. **Another person on the same phone**, signed in to the same school with a different account.

## Options

1. **Keep ADR 0024 as is.** No personal information on the phone. A cold reopen shows the launch screen and then
   the splash until the page arrives (1–3 s). This is the status quo after #347.
2. **A cached shell only.** Store each main tab's frame and skeleton, with no data, and show it at once on a cold
   reopen while the page loads. Nothing personal is stored. The gain over option 1 is small: the person sees a
   skeleton instead of the splash for the same wait. The Next.js mechanics for it (Cache Components, partial
   prefetching, `useOffline`) are experimental and would mean moving every page to Cache Components.
3. **Last-seen main tabs, alumni only, wiped at sign-out** (recommended, rules below). A cold reopen shows the page
   the person last saw at once, marked as updating, then swaps in the fresh one.
4. **A local data store** (IndexedDB) with pages drawn in the browser. This is the most native-like, and a
   rewrite of every page from server components to client ones. Out of scope.

## Decision (proposed): option 3

### What is kept

- **Only the main tabs, as the person last saw them:** `/home`, `/directory` (its first page with no filters),
  `/posts`, `/school`, `/me`. One copy per address; a new visit replaces it.
- **Never kept:** profiles (`/profile/**`), `/messages/**` (ADR 0026 stands), notifications, any `/admin/**`,
  `/console/**` or `/staff/**` page, onboarding and sign-in pages, search results and filtered directory pages,
  anything answered with an error, a redirect or a `Set-Cookie` header.
- **Alumni only.** Staff, reviewers and platform admins never get pages kept, on any device: what they see is
  far wider than what an alumnus sees.
- **Each school's address is its own** (ADR 0002): the store belongs to the origin, and is keyed by the person's
  user id too.

### How it is kept

- The service worker keeps the page **documents** (HTML) of those addresses in a cache of its own, named for the
  school, the user id and the build. It does not keep RSC data requests: they depend on the router's state and
  change shape with every build.
- **Reopening:** when the app starts on one of those addresses, the worker answers with the kept copy at once, if
  it belongs to the user signed in on this phone, was made by the current build and is less than 24 hours old.
  It fetches the real page at the same time. Once the page has started, it refreshes itself (`router.refresh()`),
  so the data on screen changes and nothing else does. A thin "Updating…" bar shows until then.
- **Anything else** (no copy, a copy that is too old, another user's, another build's) goes to the network as today.
- The page tells the worker who is signed in (user id and role) when it starts. The worker can't read the session
  itself.

### When it is wiped

- **Sign-out** (`signOutHere`) wipes this school's store before the session ends. So does "sign out everywhere":
  the next time a phone reaches the server, it is told to wipe.
- **The server says the person no longer has access:** a refresh that answers with a redirect to sign-in,
  onboarding or "no access" wipes the store, and the kept copy is never shown again.
- **Another user** signs in at the same address: the previous user's store is wiped first.
- **Age:** a copy older than 24 hours is never shown; the whole store is deleted after 7 days without use.
- **A new build** of the app drops the old build's copies.
- **Per school:** a school can turn it off (a school feature, ADR 0021), which wipes every phone's store at its next
  start. It ships off by default and is turned on per school by a platform admin.

### Law 25

- Update the privacy impact assessment (EFVP) started for messages: a new place personal information is stored
  (the member's own phone), its purpose (open the app at once), its scope (the main tabs, alumni only), its
  lifetime (24 h shown, 7 days at most, wiped at sign-out) and who can read it (whoever holds the unlocked phone,
  which can already open the app).
- The privacy notice says the app keeps the last pages seen on the phone until sign-out, and how to clear them.
- Exposure 2 above is bounded: at most until the app next reaches the server, and never more than 24 hours. A
  person removed for cause is a case for "sign out everywhere", which ends it at that phone's next start.

### Tests

- `public/sw.js` stays tested against a fake browser (ADR 0024). The test changes from "never stores a page" to:
  stores only the listed addresses, only for an alumnus, never a response with `Set-Cookie`, a redirect or an
  error; never shows a copy that belongs to another user, is older than 24 h or comes from another build; wipes on
  sign-out, on a redirect to sign-in and when the school turns it off.
- An end-to-end test: sign out, go offline, reopen: no kept page shows.

## Consequences

- A cold reopen of a main tab shows the last-seen page at once instead of a splash. The data catches up a moment
  later.
- The person may see, for a moment, something already out of date: a profile that has just been hidden, a post
  that has ended. The "Updating…" bar says so, and the refresh replaces it.
- The service worker grows from "an offline page and build files" to a user-aware cache with wipe rules. That is
  more code on the most security-sensitive path, kept small by covering only five addresses.
- ADR 0024 is amended: its rule "pages are never stored" becomes "pages are never stored, except the main tabs
  under ADR 0027". Its offline page and build-file rules stay.
- ADR 0026 stands: messages are never kept.
- Offline reading follows almost for free (a kept tab could show with no connection). It is **not** part of this
  decision: the offline page still answers when there is no network, until a later decision says otherwise.

## Implementation (built ahead of the decision, off for every school)

The code ships with the `pages_on_device` school feature off, so nothing is kept anywhere until a platform admin
turns it on for a school, which waits for DEC-19. Where it differs from the text above:

- **The page owns the store.** `components/PagesOnDevice.tsx` reads, on the server, whether this person may have
  tabs kept (`keepsPages`: the feature on, an active alumnus who uses the network, not a platform admin). The page
  then opens the store `pages-<user id>-<build>` and deletes every other one (`lib/pwa/kept-pages.ts`), or deletes
  them all. The worker never opens a store, so with none open it keeps nothing.
- **A marker, not a message.** The page carries `data-kept-pages="<user id>-<build>"`; the worker keeps a page only
  if its marker matches the open store. A page drawn for anyone else, or for no one, is never kept.
- **Stricter age rule.** A copy older than 24 hours is deleted the next time a tab is kept, not after 7 days.
- **Opening at `/`.** The app starts at `/`; with a fresh kept `/home`, the worker sends it straight there.
- **Refresh.** A page drawn more than 30 seconds before it started came from the phone: it calls
  `router.refresh()` and shows a thin "Updating…" bar until the fresh data is in.
- **Redirects.** A 3xx, 401 or 403, or Next's streamed redirect (the `__next-page-redirect` meta element, never
  text a member typed), deletes every kept tab.
- **Who the server says it is.** Every response carries `x-session-user` (the signed-in user id, or empty), set by
  `proxy.ts`. Any page that comes back for someone else, or for no one, deletes every kept tab. A copy left by a
  session that ended without a sign-out can still show once on the next open, for the seconds until that page
  arrives (exposure 2 above, bounded by 24 hours).
- **Not done yet:** the EFVP and privacy notice updates, and the end-to-end test (it needs a production build with
  the worker). Both come before the feature is turned on for a school.

## Open questions for Noah

1. Is the 24-hour window acceptable, or should a kept page show only for a shorter time (for example 1 hour)?
2. Should `/directory` be included? It is the tab with the most other people's information, and the one alumni
   open most.
3. Off by default per school, or on by default with a school able to turn it off?
