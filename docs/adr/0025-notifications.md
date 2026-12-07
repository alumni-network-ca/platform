# 0025: Notifications — in-app feed and Web Push

- **Status:** Accepted (Gab, 2026-12-06, with the push defaults below) · **Date:** 2026-12-06 · **Related:** EPIC-NOTIF (NOTIF-01 … NOTIF-08), [0005](0005-authorization-model.md), [0007](0007-transactional-email.md), [0017](0017-configuration.md), [0023](0023-events-and-reunions.md), [0024](0024-service-worker.md)

## Context

The platform installs as a home-screen app per school (install-app spec, ADR 0024). Today members only hear about
new events, reviews and sign-ups by email. A phone notification is faster, and the in-app list gives one place to
catch up. Constraints:

- **Hosting moves to Cloudflare Workers.** Server code must use Web Crypto and no Node-only library, so the common
  `web-push` package (Node `crypto`, `https`) is out.
- **Phones get shared (Law 25).** A notification shows on a lock screen and passes through Apple's, Google's or
  Mozilla's push service. A phone that changes hands must stop receiving the previous person's notifications.
- **iPhone** receives Web Push only in the installed app (iOS 16.4+), and only after the person taps a button
  that asks for permission.
- **Every school is its own address** (ADR 0001): its own service worker, its own session, its own subscriptions.

## Decision

### Data (one migration, scoped to the school like every other table)

| Table | Holds | Who reads / writes |
|---|---|---|
| `notifications` | One row per recipient: school, user, `type`, subject (event, post, request id), a short title and link built by SQL, `created_at`, `read_at` | The recipient reads and marks read (RLS). Only the SQL functions below insert. |
| `notification_preferences` | Per user, school and type: `push` and `email` on/off (null = the default of §Types) | The person themself |
| `push_subscriptions` | Per device: user, school, endpoint, `p256dh`, `auth`, a device label ("iPhone · Safari"), `created_at`, `last_success_at`, `failures` | The person lists and removes their own; the endpoint and keys are never returned to the browser after saving |
| `push_outbox` | One row per notification × subscription: status, attempts, next attempt, last error code | Server only (secret key), like `email_outbox` |

- **Created in the same transaction as the business event**, by the SQL functions that already enqueue email
  (`submit_event`, `review_event`, `cancel_event`, `publish_post`, `request_access`…), through one helper
  `notify(institution, users[], type, subject, title, link)`. It writes the `notifications` rows, and a
  `push_outbox` row for each of the recipient's subscriptions where push is on for that type.
- **Audience comes from the database rules**: an event notification goes to exactly the people
  `visible_event_ids()` lets see it, a sign-up notification to holders of `requests.decide` (ADR 0005). Nobody is
  notified about something they can't open.
- **Retention:** notifications are deleted after 90 days, outbox rows after 30 days, and a subscription after
  5 failures in a row or a `404`/`410` from the push service (the browser dropped it).

### Delivery: Web Push with Web Crypto

- `src/lib/push/` implements the two standards with `crypto.subtle` only:
  - **VAPID** (RFC 8292): an ES256 JWT signed with the server's P-256 key;
  - **message encryption** (RFC 8291, `aes128gcm`): ECDH P-256 with the browser's key, HKDF, AES-128-GCM.
  Tested against the RFC 8291 test vectors, so it runs unchanged on Node today and on Workers later.
- **Sending:** right away after the transaction (Next.js `after()`), and by a sweeper `/api/cron/push` with backoff,
  behind `CRON_SECRET`, like the email outbox. The outbox id is the push `Topic`, so a retry replaces rather than
  duplicates on the phone. TTL 24 h; reminders use `Urgency: high`, the rest `normal`. On staging the sweepers
  run every 5 minutes from GitHub Actions (`.github/workflows/cron.yml`, 2026-12-07): Vercel Cron allows one run a
  day on the Hobby plan and only calls production.
- **One device never stops the batch** (2026-12-09): each push is sent and recorded on its own, and keys that cannot
  be encrypted to count as a permanent failure for that device. Saving a device checks that `p256dh` is a
  65-byte uncompressed P-256 point and `auth` 16 bytes.
- **Keys** through `src/config/env` (ADR 0017): `NEXT_PUBLIC_VAPID_PUBLIC_KEY` (public), `VAPID_PRIVATE_KEY`
  (secrets, `server-only`), `VAPID_SUBJECT` (`mailto:` the platform's support address). One key pair per
  environment; `npm run vapid:keys` generates one with Web Crypto. Staging's pair is on Vercel's Preview
  environment for branch `dev` (2026-12-07). A missing key turns push off with a logged
  warning; the in-app list still works.
- **The service worker** (ADR 0024) gains `push` (show the notification) and `notificationclick` (focus an open
  window of the app or open the link). Still no page or API response is stored.

### What a notification may say (Law 25)

- **Title and text name the thing, never another person.** "New event: Class of 1988 reunion", "Your event was
  approved", "2 sign-ups to review". Not "Ari Ben-David asked to join" and never contact details, since the lock
  screen is public and the text crosses a third-party push service.
- The payload carries the title, the text, the link and the type: nothing else. The page it opens checks access as
  usual.
- **Signing out removes this device's subscription** (and the browser's), so a shared or handed-down phone stops
  receiving them. Removing a membership or deleting the profile removes all of that person's subscriptions and
  notifications at the school.

### Asking for permission

- Never on page load. A "Turn on notifications" card appears after a meaningful action (RSVP, creating an event,
  for staff the first review), at most twice, 30 days apart, and the settings page always has the switch.
- On an iPhone outside the installed app, the card offers the install steps instead (push only works there).
- If the person blocked notifications in the browser, the settings page explains how to unblock them for this
  browser instead of showing a dead switch.

### Types and defaults (confirmed 2026-12-06)

In-app notifications are always on. Push and email are per type, with these defaults (email: see §Email choices).

| Type | Who gets it | Push default |
|---|---|---|
| `event_published` | Alumni in the event's audience, when an event is published | On |
| `event_changed` | People who answered Going or Maybe, when the date, time or place changes | On |
| `event_cancelled` | People who answered Going or Maybe | On |
| `event_reminder` | People who answered Going, the day before | On |
| `event_reviewed` | The organizers of an alumni event, when it is approved or sent back | On |
| `event_rsvp` | Organizers, when someone answers (grouped: "3 new answers") | Off |
| `post_published` | Everyone the post is for, when the school publishes news or a fundraiser | Off |
| `event_pending` | School admins, when an alumnus submits an event for review | On |
| `access_received` | Reviewers and school admins, when someone asks to join | On |

### UI

- **Bell** in the nav bar for members, with the unread count; on phones it sits in the top bar next to the account
  button (the tab bar keeps its four tabs).
- **`/notifications`**: the list, newest first, unread marked, "Mark all as read".
- **Settings, `/me/notifications`** (staff: in the account menu): a push switch per type, this device's state,
  the person's other devices with "Remove".
- All copy in EN and FR; `docs/design/notifications.md` specs the screens before they are built, since the canvas has
  none.

## Consequences

- Our own Web Push code (two RFCs, about 200 lines) instead of a dependency; it must keep passing the RFC test vectors.
- Push reaches iPhones only once the app is installed; the install card and the enable card work together.
- Every new notifying feature adds a `type`, a default and its row in the table above.
- Not in scope: quiet hours, daily digests, and native app push (Phase 3, App Store and Google Play).

## Amendment 2026-12-06: email choices per type (accepted, Gab)

People choose, per type, whether it also comes by **email**, next to the push switch: a matrix on the settings page.

- **Which types:** the ones that already have an email: `event_published`, `event_changed`, `event_cancelled`,
  `event_reminder`, `event_reviewed`, `post_published`. All default **on** (as before the amendment, school news
  included). Staff types (`event_pending`, `access_received`, `event_rsvp`) have no email; a digest would be its own
  decision.
- **Not covered:** account and access emails (sign-up decisions, welcome, invitations, confirmations) are not
  notification types and always go out.
- **The bell always records everything**, whatever the switches say: it is the history.
- **Where it is enforced:** when an email is due, not when it is queued. `claim_email_outbox` marks a due row
  `opted_out` instead of sending it if its person turned that type's email off. A queued reminder therefore keeps
  following its event (rescheduled, dropped) and its notification, and a switch turned off after queuing still
  stops the email.
- **Unsubscribe from the email itself:** each such email carries "Stop these emails" in its footer and a
  `List-Unsubscribe` header with one-click POST (RFC 8058), as Gmail and Yahoo require of bulk senders. The link
  holds a random per-person token (`notification_email_tokens`), not a signature, so no new secret: the page asks
  for one tap (a GET never changes anything, so link scanners can't unsubscribe anyone), then links to the settings.
  Anyone holding the email can turn its emails off, never on, and never see anything else.
