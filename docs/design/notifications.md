# Notifications — design spec

Decision: [ADR 0025](../adr/0025-notifications.md). There is no frame for this on the Alumni Full Flow canvas: this
spec is the source of truth until the canvas gets one. It reuses the canvas's nav bar, card, list and switch styles
(`ui-foundation.md`). Copy below is English; every string has an FR entry in `src/lib/i18n.ts` (`notifications`).

## 1. The bell

- In the top bar for **members** (alumni, reviewers, school admins), just before the account button. On phones it
  sits in the one-row top bar; the floating tab bar keeps its four tabs (nav-bar.md §2a).
- A bell icon in a 40 px round button, the bar's hover and focus styles. With unread notifications, a small badge with
  the count (9+ above nine), the same accent as the Admin link's pending count.
- Accessible name: "Notifications" or "Notifications, 3 unread". Links to `/notifications`.
- Never for guests, applicants, invitees or the platform console.

## 2. `/notifications`

- Title "Notifications", then "Mark all as read" (only when something is unread) and a "Settings" link.
- **This device banner**, under the title, while this device doesn't get notifications (Gab, 2026-12-08: alumni
  shouldn't have to guess where to set them up, and the bell is where they look). "Notifications are off on this
  device" and, by state: not asked yet, "Turn them on to hear about events, messages and school news as they
  happen." + "Turn on" (one tap, the browser's prompt); blocked, where to unblock (§3); on an iPhone outside the
  installed app, §3's text + "Show me how". Nothing when it's on or can't work here. Read again when the app comes
  back to the front, so it goes away once unblocked in the phone's Settings.
- A list, newest first, at most the last 90 days (older ones are deleted). Each row: an icon for the kind (calendar for
  events, megaphone for posts, inbox for sign-ups), the title in bold when unread, the text, and when ("2 h ago",
  "Yesterday", then the date). Unread rows have a dot and a tinted background.
- A row is a link: opening it marks it read and goes to its page (`/notifications/{id}`).
- Empty: "Nothing yet. Events, reviews and school news will show up here."

## 3. Settings, `/notifications/settings`

- **This device** card, by state:
  - push can't work here (no service worker / Push API, or no keys): "Notifications on this device aren't
    available in this browser."; on an iPhone outside the installed app: "On iPhone, notifications work in the
    installed app." with "Show me how" (the install steps, install-app.md §5);
  - not asked yet: "Get notified on this device" + "Turn on";
  - on: "This device gets notifications" + "Turn off";
  - blocked: where to unblock, for this device. In a browser: "Notifications are blocked for this site" and the
    site settings. In the installed app on an iPhone or iPad: "Open your iPhone’s Settings, tap Notifications, find
    this app and turn on Allow Notifications." On Android: "Touch and hold its icon, tap App info, then
    Notifications, and turn them on."
- Also reachable from the account menu: **Notifications** in its Account section, for alumni and staff (nav-bar.md
  §3), so it isn't only behind the bell.
- **What you get, and how** (ADR 0025 amendment): one row per type the person can receive (alumni don't see staff
  types), with two switches, **Email** and **Push**, under column heads. A type without an email shows "—" in the
  Email column. Push switches apply to all of the person's devices (and to devices added later), so they stay
  usable with none yet. In-app notifications are always on; the line under the title says
  so. Each switch is a `role="switch"` named "{type}: email" / "{type}: push". It is the system's own switch on
  an iPhone (`<input type="checkbox" switch>`, `components/ui/switch.tsx`) in the school's colour, and a same-size
  look-alike elsewhere (Gab, 2026-12-06: the native one feels better). On phones the row keeps the label
  on the left and the two switches on the right, column heads above them.
- **Unsubscribe page, `/email/unsubscribe/{token}/{type}`** (from an email's footer): no sign-in needed. "Stop
  emails about {type}?" + "Stop these emails"; once done: "You won't get these emails any more. You'll still see
  them in the app." + "All notification settings". An unknown token or type: "This link doesn't work any more." A
  GET never changes anything.
- **Your devices**: label ("iPhone · Safari"), added date, last notification, "Remove". "This device" marked.

## 4. Asking to turn them on

Changed 2026-12-08 (Gab): the app asks **as soon as it opens**, not only after a meaningful action.

- **On opening**, about a second after the first page shows (after the launch screen), once per browser session:
  - **In the installed app** (phone, tablet or computer): a sheet (the install guide's sheet: bottom sheet on
    phones, centred dialog wider): a bell in a 64 px brand tile, "Turn on notifications", "Hear about what matters
    to you as it happens.", three rows with icons (calendar "New events, changes and reminders", chat "Messages from
    classmates" while the school has messages on, megaphone "News from the school"), a full-width "Turn on
    notifications", "Not now", and "You can change this any time from the bell." Escape or the backdrop is "Not now".
  - **In a computer's browser**: the card below.
  - Not on `/onboarding` (it waits for the next page), and never over the install card: on phones and tablets
    outside the installed app, the install card comes first.
- **Card**: the install card's style (install-app.md §3): "Get notified about your events" / "Turn on notifications
  to hear about new events, changes and reminders." with "Turn on" and "Not now", and "You can change this any
  time from the bell." under them. Also shown after a meaningful action (RSVP, creating an event, saving the
  profile).
- Only when push can work on this device and permission was never asked. "Not now" puts it away for 30 days, and
  for good after the second time; remembered on the device (`alumni.alerts`). After that the bell's banner (§2)
  and the account menu (§3) are the way in.
- The browser's permission prompt only ever opens from a "Turn on" tap (iPhones allow nothing else).

## 5. Sign-out

Signing out removes this device's subscription (the database row and the browser's), so a shared phone stops
showing the previous person's notifications.

## 6. Differences from the ADR and the canvas

- Settings live at `/notifications/settings` for everyone (the ADR said `/me/notifications`): staff have no `/me`.
- The canvas has no notifications design; layout follows the canvas's card, list and switch styles.
