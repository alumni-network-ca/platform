# Nav bar — design spec

Source design: the "Layout" page of the **Alumni Full Flow** canvas (frames L0–L6). The markup in
[`nav-bar.reference.html`](nav-bar.reference.html) is a design mock (a canvas component, not React): copy its
look and structure, not its code. Copy below is English; every string needs an FR entry in `src/lib/i18n.ts`.

One component renders the top bar on **every** page. What it shows depends on one derived value, the
**nav role** of the signed-in person *at the school of the current address* (DEC-13).

## 1. Nav role

Derive it on the server from `getAccount()` (`src/lib/auth/account.ts`) and the same helpers as `homeFor()` in
`src/lib/auth/home.ts`. Never decide it in the client; pass it down as a prop.

| Nav role | When | Pill |
|---|---|---|
| `guest` | Not signed in | none |
| `applicant` | Signed in, no active membership; latest request is pending / needs_info (also rejected, withdrawn) | none |
| `invitee` | Signed in, no active membership, an open staff invitation for this account's email at this school, and no alumni request (staff invitation design, A6) | none |
| `alumnus` | Active `alumni` membership with an active profile (onboarding done or not) | none |
| `reviewer` | Active `reviewer` membership | **Reviewer** |
| `school_admin` | Active `school_admin` membership | **School admin** |
| `platform_admin` | Row in `platform_admins`, on the root domain console (`/console`) | **Platform admin** |

- Alumni and applicants never see a role pill.
- Staff who also have an active alumni profile at the same school ("staff who graduated") keep their staff
  pill and get the extra menu section in §4. Flag: `alsoAlumnus = staff && profile?.status === 'active'`.
- A platform admin on a school's address without a support grant is not staff there: they follow
  `homeFor()` (`/account/platform`). With an active grant, show the bar as `platform_admin` themed
  (§2) so it's obvious they are acting as support.

## 2. Bar layout

Left → right: **brand** · **primary links** · **right cluster** (role pill + avatar button).
Height ≈ 66px, padding `12px 32px`, `flex-wrap: wrap` so it stacks on phones. Sticky top, existing `.topnav`. On phones (≤720px) a bar that wraps onto several rows (staff, applicants) tucks away as the page scrolls down and returns as it scrolls up. It moves with the page, pixel for pixel, like Safari's bar, then glides the rest of the way (360ms, iOS's deceleration curve `cubic-bezier(.32,.72,0,1)`; none with reduced motion) once the page comes to rest, so it is never left half-tucked; its shadow fades as it goes. It stays visible at the top of the page and while focus or the account menu is inside it (`components/useHideOnScroll.ts`). For alumni on phones the primary links move to the floating tab bar (§2a) and the top bar is a single row that stays put (§2a).

| Theme | Bar background | Brand | Sub-label |
|---|---|---|---|
| School (all roles except platform) | `--brand`: the school's primary colour, `#0b2159` by default (ADR 0019) | School logo on a 42px white tile (r 10px, p 4px) + "{School} Alumni Network" | "Private · verified · connected" |
| Platform | `#15172b` | 42px `#4b2a8a` tile with "AN" + "Alumni Network" | "Platform console" |

Brand links to the person's home (`homeFor()`; console for platform admins).

Primary links (pill-shaped, 9px 14px, radius 999px; active = `rgba(255,255,255,.12)` bg, white, 700;
inactive = `#d2d7e4`, 500):

| Nav role | Links |
|---|---|
| guest, applicant, invitee | none |
| alumnus | Home · Directory · News & events (always, once events exist: active alumni can plan one; until then only when the school has a published post. EPIC-POSTS and EPIC-EVT, [`school-posts.md`](school-posts.md), [`reunions.md`](reunions.md); drawn 2026-11-30, not built) · School (only when the school filled in its page; EPIC-SCHOOL, SCH-03) |
| reviewer, school_admin | Admin (badge = pending sign-ups) · Directory |
| platform_admin | Schools · Support (badge = active grants) · Health |

Badge: min-width 20px, radius 999px, `#eab6ce` bg, `#0b2159` text, 11px/800.

Right cluster:
- **guest**: "FR" text link (language switch) + "Sign in" outlined button (`1px solid #6b7a9e`, radius 7px) + **Join now** filled burgundy button, at the far right. The approved November 1 design is drawn in `alumni-full-flow/NavBar.dc.html`; the application implements this guest navigation. Sign in opens the existing-account password form; Join now opens new-account creation and the school admission flow.
- **everyone else**: role pill (if any) + avatar button.

Role pill (12px/800, padding 6px 12px, radius 999px, small shield icon before the text):

| Role | Background | Text | Border |
|---|---|---|---|
| Reviewer | transparent | `#d6e2ff` | `1px solid #8fa6d6` |
| School admin | `#eab6ce` | `#0b2159` | none |
| Platform admin | `#7b5bc4` | `#ffffff` | none |

Avatar button: a real `<button>` with `aria-haspopup="menu"`, `aria-expanded`, `aria-label="Account menu for {name}"`.
Pill-shaped (padding 3px 8px 3px 3px), 34px initials circle + chevron (down when closed, up when open).
Closed: `1px solid rgba(255,255,255,.3)` border; open: white border + `rgba(255,255,255,.14)` bg.
Initials-circle colours: alumni `#eab6ce`, school staff `#c9d6f2`, platform `#d9cdf3`.

## 2a. Phone layout: floating tab bar (alumni and school staff)

Added 2026-12-05 for the installable app (EPIC-PWA), restyled 2026-12-06 as a floating bar after Google Photos.
The canvas has no phone frame for this yet; this section is the source until it is drawn. Sizes and the iPhone
fixes below come from a pattern already proven on real iPhones (installed and in Safari).

**Who:** nav roles `alumnus`, `reviewer` and `school_admin`, at ≤720px. Guests, applicants, invitees and the
platform console keep the bar of §2 unchanged on phones. Staff were added 2026-12-06 (Gab): their bar took three
rows on a phone (brand and tagline, role pill and avatar, the Admin link). Their tabs are Admin (with the
pending-requests count on its icon), Directory, and Me when they are also alumni, each only where `canOpen`
allows. With a single tab (staff who can't use the directory) there is no tab bar: the logo already leads there,
and the admin sub-navigation shows the count. The top bar is one row either way.

**Role pill (staff, ≤720px):** the shield alone in a 32px circle; the role's name stays as screen-reader text and
tooltip.

**Top bar (alumnus and staff, ≤720px):** one row, brand left, right cluster right; the primary-links `<nav>` is not shown
there.
- Brand: logo tile 36px; name 15px/700 on one line with ellipsis; the sub-label is hidden.
- Right cluster: the Messages button (while the school has messages on, messages.md §1), the notifications bell,
  then the avatar button. Same menu as §3–§4.
- Stays put on scroll, like an app's title bar. (It used to tuck away as in §2; in the installed iPhone app that
  left a status-bar-tall strip of the bar's colour, which read as a bar stuck halfway.) Height ≈ 56px plus the
  top safe area.
- Pulling the page down past the top (the iPhone's rubber-band) shows the bar's colour above it, as if the bar
  stretched, never a white gap.

### Floating tab bar

The same `<nav aria-label="Main">` landmark, drawn as a floating pill near the bottom of the screen instead of
in the top bar. Only one of the two is ever displayed, so screen readers meet a single main nav.

| Tab (short label EN / FR) | Icon (lucide) | Href | Current on | Shown |
|---|---|---|---|---|
| Home / Accueil | `House` | `homeFor()` (onboarding until done) | that path | always |
| Directory / Répertoire | `Users` | `/directory` | `/directory`, `/profile` | always |
| News / Nouvelles | `Newspaper` | `/posts` | `/posts` (events live under it) | same rule as the top link (§2) |
| School / École | `School` | `/school` | `/school` | only when the School page is filled in (SCH-03) |
| Me / Moi | `CircleUser` | `/me` | `/me` | always |

- The tab shows a **short label**; its accessible name (`aria-label`) is the full link label ("News & events",
  "Nouvelles et événements"), which starts with the short one (axe `label-content-name-mismatch`).

- **Me** is new to the alumni links. It shows only in the tab bar; on wider screens /me stays in the account
  menu ("My profile"), so the desktop bar of §2 does not change.

**Bar (the pill):**
- `position: fixed`, centred (`left: 50%; translateX(-50%)`), `width: auto` (it hugs its tabs).
- Height 56px, padding 6px, gap 4px between tabs, radius 999px.
- Background white at 88% with `backdrop-filter: blur(20px)` (and `-webkit-`), `1px solid #e2e5ee` border,
  shadow `0 8px 24px rgba(11,33,89,.14)`. Where blur isn't supported, solid white.
- Bottom: `max(10px, calc(env(safe-area-inset-bottom) - 14px))`. On an iPhone with a home indicator
  (inset 34px) that puts it 20px from the bottom edge, just over the indicator, like Google Photos; on phones
  without one it floats 10px up. Do not use `calc(20px + inset)`: it sits visibly too high on iPhone.
- `z-index` above page content, below the account menu and dialogs.

**Tabs:**
- Each tab is a link with a **fixed width**, so the pill never resizes when the current tab changes:
  inactive 48px; current `min(136px, 100vw − 32px − 12px − (n−1)×52px)` for n tabs, i.e. the room left once
  the pill keeps 16px from each screen edge (5 tabs: 136px at 390px wide, 108px at 360px). Height 44px (the
  touch minimum).
- Inactive: icon only (22px), colour `#4a5575`, hover `rgba(11,33,89,.06)` background.
- Current: `aria-current="page"`; a filled `--brand` pill behind it with white icon and its short **label**
  (14px/700) beside the icon, 8px gap, 10px side padding, single line with ellipsis as a last resort.
- The label stays in the DOM on every tab (visually collapsed with `max-width: 0; opacity: 0` when not
  current); every tab carries its full label as `aria-label`. Focus ring as elsewhere (2px, offset 2px,
  `--brand`), and visible on the white pill.
- Motion: one `--brand` indicator slides between tabs (`transform`/`width`, 380ms, spring
  `cubic-bezier(.34,1.4,.64,1)`); the label opens with `max-width` 320ms ease-out, opacity delayed 80ms;
  press feedback `scale(.92)`. The bar rises in once on first paint. All of it off under
  `prefers-reduced-motion: reduce`.
- Link-pending feedback (`LinkPending`) as on the top links.

**Behaviour:**
- It stays put on scroll, as does the alumni top bar.
- It hides while a text field, textarea or select has focus, so the on-screen keyboard doesn't carry it
  over the form.
- Content scrolls underneath it. The alumni layout's main area reserves `calc(88px + env(safe-area-inset-bottom))`
  of bottom padding at ≤720px so the last card and any footer can be scrolled clear of the pill.

### Full screen and safe areas (all pages)

- Viewport: `width=device-width, initial-scale=1, viewport-fit=cover`. iOS meta:
  `apple-mobile-web-app-capable=yes`, `apple-mobile-web-app-status-bar-style=black-translucent` (the top bar's
  colour runs up behind the status bar), `apple-mobile-web-app-title` = the short name. Manifest `display:
  standalone` (iOS has no `fullscreen`).
- Top bar: `padding-top: max(12px, env(safe-area-inset-top))`, sides `max(16px, env(safe-area-inset-left/right))`
  on phones (`32px` minimum on desktop). Where it tucks away on scroll (§2: multi-row bars), it moves up by its height minus the top inset, so a strip of the bar's colour stays behind
  the status bar and the page never scrolls under the clock.
- Full-width footers (landing and site pages) add `env(safe-area-inset-bottom)` to their bottom padding.
- Heights: no `100vh` on phones (iPhone Safari's 100vh ignores its toolbars). Use `dvh`
  (`min-h-[calc(100dvh-66px)]`, account menu `max-h-[calc(100dvh-90px)]`).
- **iPhone Home Screen bug:** an installed iOS app with a translucent status bar often reports a viewport
  shorter than the screen by about the status-bar height, and sometimes corrects it late (after launch or a
  navigation, without a `resize`), so anything pinned with `bottom` (this tab bar, the install and alerts cards)
  sat too high on one page and half off the screen on another. Fixed 2026-12-06 without measuring the window: a
  tiny client script, only when iOS **and** running standalone, sets `--app-screen-h` to the screen's height for
  the orientation (always right) and adds `data-ios-app` to `<html>`. A tiny script in `<head>` does it before the first paint
  (`lib/pwa/ios-app-script.ts`), so the bar is never drawn in the wrong place first; `AppViewport` keeps it right, rerun on `resize`, `pageshow` and 300ms after
  `orientationchange`. Under `[data-ios-app]` the page starts at the screen's top (viewport-fit=cover), so the tab bar
  takes `top: calc(var(--app-screen-h) - 56px - gap)` and the cards `top: var(--app-screen-h)` with
  `translate: 0 calc(-100% - gap)`. The body is at least `--app-screen-h` tall, so a short page (an empty
  notifications list) is laid out like a long one; that case put the bar out of place before. Stacking: tab bar 90 < floating cards 95 < top bar 100 < first-load splash 150 < dialogs
  200 < `?viewport` readout 300.
- A `?viewport` debug readout (display mode, screen, window, safe-area insets, `--app-screen-h`) helps check the fit
  on a real phone. It is off unless asked for and never shows personal data.
- Standalone only: `-webkit-text-size-adjust: 100%` and no zoom, so the installed app feels like an app
  (Gab, 2026-12-06): `touch-action: manipulation` (no double-tap zoom),
  `AppViewport` adds `maximum-scale=1, user-scalable=no` to the viewport tag and, on iOS (which ignores those for
  pinching), cancels `gesturestart`. A browser tab keeps zoom (WCAG 1.4.4).
- Touch screens (`hover: none` and `pointer: coarse`), in the app and in a browser tab: no tap highlight, and no
  text selection or long-press callout on the page (Gab, 2026-12-06). Text fields stay selectable so editing,
  copy and paste work. Computers with a mouse keep text selection.
  Inputs are 16px on phones, so focusing one never zooms either.
- Switching tabs: the tab bar's and the top bar's links prefetch their pages in full, data included (`prefetch`),
  and a page seen in the last 60s shows again from the router's in-memory cache, so a tab opens at once; what it
  shows is at most a minute old (`experimental.staleTimes`, `dynamic` and `static` both 60s), and its `loading.tsx`
  skeleton shows only when neither has it. Memory only: a reload or sign-out empties it, and the service worker
  still never stores a page (ADR 0024).
- Pulled past the top, the installed iPhone app paints the page's background colour, not what lies above the page,
  so the bar's stretched block (§2) shows only in Safari tabs. There `<html>`'s background is the top bar's colour
  from the very first frame (globals.css, on `data-ios-app`), so the first pull after a launch already shows it; the
  bar isn't on the page yet then (the splash stands in for it). `AppViewport` then sets the bar's exact colour and,
  near the bottom of a page, switches to the page colour, where the page bounces past its end. WebKit lays the body's background colour over `<html>`'s for that area, so in the installed app the body paints the page colour as a background image and keeps its background colour transparent.

**Model:** `navModel()` stays the single source. It adds `tabs: NavLink[]` (each with an `icon` key), equal to
the `links` plus Me (each where `canOpen` allows) for alumni and school staff, and empty for every other role. `NavBar` draws both from the same model; no page
draws its own bar.

## 2b. First load and page loads

Not on the design canvas; added for the installed app (Dec 2026).

- **Launch (installed iPhone app):** from the tap on the icon until the first page paints, iOS shows the page's
  `apple-touch-startup-image` for the screen, or a white screen if there is none. Each iPhone screen size gets one
  (`lib/pwa/startup.ts`, drawn at `/api/app/splash/{px width}x{px height}`): the same picture as the first-load splash
  below, without its bar, so one hands over to the other without a jump. No bar there: a picture can't move, and a
  bar that sat still while iOS reached the server looked stuck (Gab, 2026-12-09). iOS reads them when the app is added to
  the Home Screen: an app added before must be added again to get them. The app opens on `/`, which sends a signed-in
  person on from behind Suspense, so the splash streams at once instead of after the sign-in check.
- **First load:** while the bar reads who the person is, a splash fills the screen instead of a blank white page: the school's nav bar colour, its logo (or its first letter), its short name and a filling bar. It sits in the root layout ahead of the bar, so it goes out with the page's first bytes. Its bar fills like progress, not an endless sweep: quickly at first, then slower and slower, never quite full, and it starts where the time already spent since the tap or the address puts it (up to 4s), not at empty (`lib/pwa/splash-script.ts`, an inline script that runs before it paints). When the bar streams in (`AppReady`, inside the bar's Suspense boundary) the fill runs to the end and the splash fades out; after that it never shows again (`data-booted`: a save that re-renders the bar must not cover the page). It is hidden from screen readers: the page's skeleton announces "Loading…". Reduced-motion users see the logo and name without the bar.
- **Moving between pages:** the bar stays; the page shows its skeleton (`loading.tsx`) at once and fills in when its data arrives. Pages that can answer "not found" (the school page, one post, one event) have none: a skeleton streams the page before it decides, and the 404 status would become a 200.

## 3. Dropdown

Anchored under the avatar: `top: 70px; right: 24px`, width 320px, white, `1px solid #e2e5ee`, radius 14px,
shadow `0 24px 60px -20px rgba(11,33,89,.4)`. `role="menu"`; items are links with `role="menuitem"`.
Closes on: click outside, Escape, choosing an item, route change. Focus moves into the menu on open and
back to the button on close; arrow keys move between items.

Structure:
1. **Header** (padding 18px, bg `#f7f7f6`, platform `#f4f0fc`): 46px avatar · name (15px/800) · email
   (13px, ellipsis) · one status line (12px/700, colour by meaning — green `#1b5e33`, amber `#7a4b00`,
   neutral `#3a4a70`, purple `#4b2a8a`).
2. **Sections** separated by `1px solid #eef0f4`, each padding 6px; optional section title (11px/800,
   uppercase, `#4a5575`).
3. **Items**: min-height 40px, padding 8px 12px, radius 8px, 14px/500 `#0b2159`; optional right-aligned
   meta chip (12px/700, radius 999px). Chip kinds: count (`#7b1e3d`/white), info (`#eef0f4`/`#3a4a70`),
   good (`#e3f3e8`/`#1b5e33`), warn (`#fff4dc`/`#7a4b00`). Destructive items: `#a1173b`, 700.
4. Last section is always **Sign out** (destructive style). Keep the existing behaviour:
   `signOut({ scope: "local" })` — this school's session only (DEC-13).

## 4. Menu items by role

Routes in `code` exist today or are planned in the backlog; use `#` placeholders where a page doesn't
exist yet and leave a TODO with the backlog key.

**alumnus** — status line "Class of {year} · Verified graduate" (green)
- My profile → `/me`
- Edit profile → `/onboarding` (or the profile editor)
- Who can see me → `/me` visibility section · chip = current visibility (good)
- *Account*: Email and sign-in → `/account/email` · Notifications → `/notifications/settings` (added 2026-12-08, notifications.md §3) · Language (chip "English · Français") · Download my data (PUB-02 / Law 25)
- Contact the alumni office (mailto institution reply-to) · Privacy policy and terms (PUB-02)
- Sign out

**applicant** — status line "Request pending with {School}" (amber; use the real request state)
- My request → `/account/pending` (or the state page from `homeFor()`) · chip = state (warn)
- Edit my request → `/join`
- *Account*: Language
- Contact the alumni office · Withdraw my request (destructive; existing withdraw action)
- Sign out

**invitee** — status line "Staff invitation · {role}" (amber); see [`staff-invite.md`](staff-invite.md)
- Finish staff setup → `/staff/accept` · chip = role (info)
- *Account*: Language
- Sign out

**reviewer** — status line = school name
- *Admin*: Dashboard → `/admin` · Approvals → queue · chip = pending count (count) · Alumni → roster · chip "Read-only" (info) · Audit log
- *Account*: Two-factor and sign-in · chip "On" (good) · Notifications → `/notifications/settings` · Language
- Sign out

**school_admin** — status line = school name
- *Admin*: Dashboard · Approvals (count chip) · Alumni · Posts (`posts.manage`; EPIC-POSTS) · Staff · School settings
- *Account*: Two-factor and sign-in (chip "On") · Notifications → `/notifications/settings` · Language
- Sign out

**school_admin or reviewer with `alsoAlumnus`** — status line "{School} · Class of {year}"; insert after *Admin*:
- *You are also an alumnus*: Alumni home → `/home` · My alumni profile → `/me` · Browse as an alumnus → `/directory` · News & events → `/posts` (only when the school has a published post; once events are built, always)

**platform_admin** — status line "All schools" (purple)
- *Console*: Schools (chip = count) · Support access (chip "{n} active", warn) · Platform health (chip "{n} alert(s)" when any, warn)
- *Open a school*: one row per school; chip "Grant · {time} left" (good) when a grant is active, else "Needs a grant" (info) and the link goes to Support access
- *Account*: Two-factor and sign-in
- Sign out

Only show what the role can actually do (ADR 0005 permissions): hide items whose permission is missing,
and let server route guards stay the real check.

## 5. Acceptance

- Each nav role renders exactly the links, pill and items above (unit test the role → menu mapping as a pure function, like `homeFor()`).
- No role pill for guest / applicant / invitee / alumnus.
- Menu is fully keyboard-usable; axe passes in the Playwright suite (`npm run test:e2e`).
- All strings exist in EN and FR.
- Works at phone width: bar wraps, menu stays inside the viewport (max-width `calc(100vw - 32px)`).
- Phone, alumnus: top bar is one row (brand + account button); the floating tab bar shows the tabs of §2a in that
  order, one current tab, every tab ≥ 44px, the pill inside the viewport at 360px, reachable by Tab key, and axe
  passes on the Playwright `mobile` project.
- Phone, every other role: unchanged, no bottom bar.
- Unit test: `tabs` per role (alumnus with / without News & events and School; empty for the others).
