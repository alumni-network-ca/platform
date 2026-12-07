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
  - blocked in the browser: "Notifications are blocked for this site" and how to unblock (site settings).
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

## 4. Turn-on card

- The install card's style (install-app.md §3): "Get notified about your events" / "Turn on notifications to hear
  about new events, changes and reminders." with "Turn on" and "Not now".
- After a meaningful action (RSVP, creating an event, saving the profile), only when push can work on this device
  and permission was never asked. On phones and tablets only inside the installed app (outside it, the install card
  comes first). At most twice, 30 days apart; remembered on the device (`alumni.alerts`).
- The browser's permission prompt only ever opens from the "Turn on" tap.

## 5. Sign-out

Signing out removes this device's subscription (the database row and the browser's), so a shared phone stops
showing the previous person's notifications.

## 6. Differences from the ADR and the canvas

- Settings live at `/notifications/settings` for everyone (the ADR said `/me/notifications`): staff have no `/me`.
- The canvas has no notifications design; layout follows the canvas's card, list and switch styles.
