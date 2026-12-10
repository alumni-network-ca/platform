# Settings page — design spec

Approved by Gab on 2026-12-10 from a mock in chat; not on the design canvas yet, so this file is the source until it
is drawn. Every string has an FR entry in `src/lib/i18n.ts` (`settings`).

## Where it is

- Route `/settings`, open to anyone signed in at the school (`canOpen`). The rows decide what each person sees.
- The account menu's **Settings** item (nav-bar.md §4) leads here for alumni and school staff. It replaced the menu's
  Notifications and (for alumni) Email and sign-in items.
- Same page on a computer and a phone: one column, max 680px wide, under the shared top bar (and above the floating
  tab bar on phones).

## Layout

Title "Settings" with a one-line intro, then titled groups. Each group is a bordered card of rows (`divide-y`); a
row is an icon tile (36px, radius 10px, primary tint), a label, a hint or the current value, an optional chip, and a
chevron. Rows are at least 60px tall. Each row opens a screen that already exists; nothing is edited on this page
except the language.

| Group | Row | Opens | Shown when |
|---|---|---|---|
| Alerts and messages | Notifications · "Email and push" | `/notifications/settings` | active member |
| | Messages · "Who can message you, blocked people" | `/messages/settings` | alumni membership and the school has messages on |
| Sign-in | Email · the current address | `/account/email` | always |
| | Password | `/account/password` | always |
| | Language · chip "English · Français" | switches in place, like the menu item | always |
| Privacy and data | Who can see me · chip = visibility | `/me/visibility` | active alumni profile |
| | Download my data | `/me#your-data` | active alumni profile |
| | Delete my profile (danger red) | `/me/delete` | active alumni profile |

A group with no rows is left out. The rule is `settingsGroups()` in `src/lib/settings/rows.ts` (unit-tested).

## Back links

Notifications settings, message settings, the email page and the password page lead back to Settings. Who can see me
and Delete my profile keep their link to /me, where they are also reached from.
