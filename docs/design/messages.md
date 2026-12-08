# Messages — design spec

Decision: [ADR 0026](../adr/0026-messages.md) (Accepted, DEC-18). Built in MSG-01…MSG-11. There is no frame for messages on the Alumni Full
Flow canvas: this spec is the source until the canvas gets one. It reuses the canvas's nav bar, card, list, switch
and dialog styles (`ui-foundation.md`). Copy below is English; every string gets an FR entry (`messages`
namespace).

## 1. Where it lives

- **Top bar, for members** (alumni, reviewers, school admins at a school that turned Messages on, §6b): a
  `MessageCircle` icon button just before the bell, 40 px round, the bar's hover and focus styles. Badge: the number
  of **conversations** with unread messages (9+ above nine), same accent as the bell. Accessible name "Messages" or
  "Messages, 2 unread conversations". Links to `/messages`.
- **Phones:** the same button in the one-row top bar (nav-bar.md §2a). The floating tab bar keeps its tabs: a sixth
  tab would not fit at 360 px (nav-bar.md §2a).
- **Entry points into a conversation:**
  - Profile (`/profile/[id]`): "Message" next to the contact buttons, when the school turned on messages between
    alumni and the person chose "The school and alumni" (§6a). Otherwise not shown (no dead button).
  - School page (`/school`) and the account menu: "Message the school".
  - Staff, the alumnus's record (`/admin/alumni/[id]`): "Message" opens or creates that alumnus's school
    conversation; shown only when the alumnus allows the school to message them (§6a) or already wrote to it.
  - Staff, an event's Going list and a class year in the roster: "Create a group from these people". Only people who
    allow it (§6a) are added; the dialog says "18 of 24 people can be added".

## 2. `/messages` — the inbox

- Title "Messages", a "New" button (menu: "Message the school" for alumni, "New group" for those who may create one,
  "Message alumni" for alumni ↔ alumni; it was "New message" until 2026-12-08, Gab), and a "Requests (2)" link when there are any.
- Staff see two tabs: **School inbox** (every alumnus's conversation with the school, unread first, then newest) and
  **Mine** (their groups and their own chats as an alumnus, if they are one).
- A list, newest activity first. Each row: avatar (the school's logo for the school conversation; initials circle for
  people; a group's initials on the brand tint), name, the last message's first line (for the viewer only, never in
  a notification), when ("14:02", "Yesterday", then the date), unread dot and bold name when unread, a muted icon
  when muted.
- Empty: "No messages yet. You can message the school, or anyone in the directory who accepts messages."
- Desktop (≥ 960 px): two panes, the list at 360 px and the open conversation beside it. Phones: one pane at a time,
  the conversation slides in from the right (the app's page transition) with a back button.
  *As built: one pane at every width for now (the inbox, then the conversation with a back button); the two-pane
  desktop layout is a follow-up. The "New" menu is built as separate buttons ("Message the school", "New group").*

## 3. A conversation, `/messages/[id]`

- **Header:** back (phones), avatar, name; for groups the member count ("24 members"), tapping opens §5. A `…` menu:
  Mute (8 hours, 1 week, Always), Block (direct), Leave (groups), Report (direct).
- **Messages:** laid out like Apple's Messages (Gab, 2026-12-07). Bubbles with 18 px corners, mine on the right in
  `--brand` with white text, others' on the left in light grey (`#e9e9eb`). Messages from one sender sit 2 px apart;
  the last of each run has a tail. One-to-one conversations (direct and school) show no names; groups show the
  sender's name, small and grey, above each run.
- **Times:** day headings stay ("Today", "Yesterday", "Mon 2 Dec"). On a laptop the heading also carries the time
  ("Today 14:02") and comes back after 15 minutes without messages; hovering a bubble shows its sender and exact
  time. On a phone only the day shows; swiping the thread left slides my bubbles over and brings every message's time
  in from the right edge, and letting go slides them back.
- **Message menu:** laptop, a `…` button beside the bubble on hover or focus (or a right-click); phone, a long press on
  the bubble, which shrinks slightly while its menu is open under it. Copy, Edit (mine, 15 min), Delete (mine; group
  admins and moderators on any in their group), Report (others'). Deleted messages show "Message deleted" in italics.
  "Edited" and "Seen" sit small under the bubble.
- Links are linked, never previewed. Text is selectable inside bubbles through the menu's Copy (the page itself
  disables selection on touch screens, nav-bar.md §2a).
- **Composer:** a growing textarea (1–6 lines), placeholder "Message", a send button (`SendHorizontal`), disabled when
  empty. Enter sends on desktop, Shift+Enter is a new line; on phones Enter is a new line. Counter shows when 3 800
  of the 4 000 characters are used. While the keyboard is open the tab bar is already hidden (nav-bar.md §2a); the
  composer sits on the keyboard, with the bottom safe area when it is closed.
- **Announcements-only groups:** non-admins see "Only admins can send messages" instead of the composer.
- **Requests:** a first direct message shows the sender's name and the message, then "Accept" / "Decline" and
  "Block". Nothing is marked read for the sender until accepted.
- **Loading:** the newest 50 messages, older ones as you scroll up ("Loading earlier messages"). New messages arrive
  live; if you are scrolled up, a "New messages ↓" pill instead of jumping.
- **Sending state:** the bubble shows at once, faded, then solid when saved; on failure "Not sent · Retry".
- **Seen:** in direct and school conversations, "Seen" in small muted text under my latest message the other side
  has read (for the school: any staff member with the inbox), when both of us have it on (§6a). Not in groups.

## 4. New group (staff, or alumni where allowed)

- A dialog: name (required, 60 chars), description (optional, 200), "Only admins can send" switch, then members:
  search people at the school (published profiles for alumni creators; the roster for staff), or for staff
  "Add a class year" and "Add an event's Going list". Selected people show as removable chips with the count.
- "Create" opens the new group with a system line "Dana created the group".

## 5. Group info

- Name, description, members (admins first, "Admin" tag), "Add people" and per-member "Remove" / "Make admin" for
  group admins. "Leave group" for everyone; the last admin leaving makes the longest-standing member admin.
- System lines in the conversation for joins, leaves, removals and renames.

## 6. Settings

### 6a. The alumnus: can I be contacted?

- In `/me` (privacy section), **"Who can message me"**, three radio cards:
  - **Nobody** (default): "No one can start a conversation with you or add you to a group. You can still message
    the school."
  - **Only the school**: "The school can message you and add you to its groups."
  - **The school and alumni**: "Alumni can send you a message request, and the school can message you."
- **"Show when I've seen messages"** switch (on by default): in direct and school conversations, the other side sees
  "Seen" under the last message you read. Off: you don't send it and don't see others'. Never in groups.
- Below: **Blocked people** with "Unblock".
- **First visit to Messages:** a card above the inbox, "Can people message you?", with the same three choices and
  "Save". It shows until the person saves a choice (even keeping Nobody), then never again.
- Others never see the choice: no "Message" button on the profile, not listed in "Add people".

### 6b. The school: on or off

- **School settings** (`/admin/settings`, school admins), a "Messages" card with two switches (the native switch,
  notifications.md §3):
  - **Messages**: "Alumni can message the school, and staff can run group chats."
  - **Messages between alumni**: "Alumni who allow it can message each other and start groups." Disabled, with
    "Turn on Messages first", while Messages is off.
- **Platform console** (school page, beside Features): the same two switches for platform admins, with the same
  confirmation. A change there shows in the school's audit log.
- Turning a switch off asks first: "Alumni will no longer see Messages. Conversations are kept and come back if you
  turn it on again." [Cancel] [Turn off].
- While Messages is off: no Messages button in the nav, no "Message" or "Message the school" buttons, and
  `/messages` shows "Messages are turned off at {school}." to anyone who follows an old link.
- In `/notifications/settings`: the new types (ADR 0026 §Notifications) in the existing matrix.

## 7. Staff: reports queue, `/admin/messages/reports`

- Listed under the Admin sub-navigation with a count, for `messages.moderate`.
- Each report: when, reason, the reported message and the 10 before it, the conversation's kind. Actions: "Remove
  message", "Remove from group", "Suspend member" (the existing flow), "Dismiss". Every action is audited.
- Staff never browse conversations they are not in: the queue is the only window into them.

## 8. Accessibility

- The message list is a `log` region (`aria-live="polite"`) announcing new messages from others, not your own.
- Each bubble is a list item with the sender and time in its accessible name. Menus are reachable by keyboard
  (the `…` button on each bubble appears on focus).
- Unread badges are in the buttons' names, not only colour.
