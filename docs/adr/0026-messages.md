# 0026: Messages — chats and group chats between alumni and the school

- **Status:** Accepted (Noah, DEC-18, 2026-12-07, with Gab's answers of 2026-12-06 in §Answers) · **Date:**
  2026-12-06 · **Related:** EPIC-MSG (MSG-01 … MSG-11), [0005](0005-authorization-model.md),
  [0006](0006-contact-channels.md), [0021](0021-school-features.md), [0024](0024-service-worker.md),
  [0025](0025-notifications.md), FUT-11

## Context

Gab asked (2026-12-06) for chats and group chats: alumni with the school, and alumni with each other. Today the
only way to reach someone is to reveal their email or phone (ADR 0006), and the school reaches alumni only by email,
news posts and events. ADR 0006 deliberately stores no message content and deferred a relay to FUT-11. This ADR
replaces that deferral with in-app messaging.

Constraints:

- **Law 25.** Message text is personal information, often sensitive, and we would now hold it. A privacy impact
  assessment (EFVP / PIA) is required before launch, since this is a new information system handling personal
  information. Phones get shared: nothing private may be cached on the device, and lock-screen notifications must
  not leak content.
- **Every school is its own world** (ADR 0002): a conversation belongs to one school; people from two schools never
  share one.
- **The database is the authority** (ADR 0005): RLS decides who reads a conversation; writes go through
  `security definer` RPCs that check permissions and write `audit_log` where staff act.
- **Server code runs on Cloudflare Workers.** No long-lived server sockets of our own.
- **Staff use TOTP** (`aal2`) for staff RPCs.

## Decision

### Kinds of conversation

| Kind | Members | Who starts it | Who can write |
|---|---|---|---|
| **School inbox** (`school`) | One alumnus + "the school" (every staff member holding `messages.school`) | The alumnus ("Message the school"), or staff from the alumnus's record | Both sides. Staff answer **as the school**: the alumnus sees the school's name and logo, with the staff member's first name under each reply |
| **Direct** (`direct`) | Two alumni of the same school | Either, from a published profile, if the other accepts messages (below) | Both |
| **Group** (`group`) | Up to 256 people at the school, alumni and staff | School admins (any audience); alumni, when the school turned on messages between alumni (§Per school) | Members; a group can be set to **announcements only** (only its admins write) |

- A group has a name, an optional description, admins (its creator first) and members. Group admins add and remove
  members, rename it and can delete any message in it. Staff-created groups can be built from a class year or an
  event's Going list, but membership is always an explicit list of people at that moment (no silent auto-join);
  "Add the new members of 1988" is a button.
- **Each alumnus chooses whether they can be contacted** (Gab, 2026-12-06), in `/me` and on a one-time card the
  first time they open Messages. "Who can message me":

  | Choice | Alumni can message them | The school can start a chat with them | They can be added to groups |
  |---|:-:|:-:|:-:|
  | **Nobody** (default) | — | — | — |
  | **Only the school** | — | ✓ | by staff |
  | **The school and alumni** | ✓ (as a request first) | ✓ | ✓ |

  - **Nobody is the default**, because Law 25 (s. 9.1) requires the most private setting by default; the card asks
    each person to choose rather than choosing for them.
  - Whatever the choice, the alumnus can always message the school themself, and the school can answer in that
    conversation. Turning contact off later stops new conversations and group adds; existing conversations stay and
    they can leave them.
  - The choice is enforced in the RPCs (`start_school_conversation`, `start_direct`, `add_members`), not only by hiding
    buttons. Others never see the choice itself: a profile simply has no "Message" button, and a group's "Add people"
    search doesn't list them.
- **Message requests:** a first direct message from an alumnus you have never talked to lands in **Requests**, not
  the inbox, without a push. Accepting moves it to the inbox; declining hides it and the sender is not told.
- **Block and report:** blocking an alumnus stops their direct messages and hides them in shared groups' member
  lists from you only. Reporting sends that message (and the 10 before it in that conversation, so it can be judged)
  to the school admins' reports queue.

### Data (one migration, scoped to the school like every other table)

| Table | Holds |
|---|---|
| `conversations` | `institution_id`, `kind`, group name/description/settings, `subject_user_id` (the alumnus, for `school`), `created_by`, `last_message_at` |
| `conversation_members` | `conversation_id`, `user_id`, `role` (`member`/`admin`), `joined_at`, `left_at`, `last_read_message_id`, `muted_until`, `request_state` (direct only) |
| `messages` | `conversation_id`, `institution_id`, `sender_id`, `sent_as_school` (bool), `body` (text, ≤ 4 000 chars), `created_at`, `edited_at`, `deleted_at` |
| `user_blocks` | `institution_id`, `blocker_id`, `blocked_id` |
| `message_reports` | `message_id`, `reporter_id`, `reason`, `status`, `decided_by`, `decided_at` |

- **Reading (RLS):** a message is readable by active members of its conversation (an active school membership, not
  left, joined before the message for groups) and, for `school` conversations, by holders of `messages.school` at
  that school. Nobody else: not other staff, not school admins for direct messages or groups they are not in, not
  system admins (a support grant, ADR 0005, does **not** open messages).
- **Writing:** only through RPCs: `start_school_conversation`, `start_direct`, `answer_request`, `create_group`,
  `update_group`, `add_members`, `remove_member`, `leave_conversation`, `send_message`, `edit_message` (15 min),
  `delete_message`, `mark_read`, `block_user`, `report_message`, `decide_report`. Each checks the school, the
  membership, blocks and the "who can message me" choice. Staff RPCs require `aal2` and write `audit_log`.
- **Permissions (ADR 0005 matrix):** new `messages.school` (answer the school inbox) and `messages.moderate`
  (reports queue, remove a message, remove someone from a group). School admin both, reviewer
  `messages.school` only.
- **Rate limits** in `send_message`: 30 messages a minute per person; at most 20 new direct conversations a day per
  alumnus (requests). Over the limit the RPC refuses with a clear error.
- **Suspension or removal** of a membership closes that person's access to every conversation at the school at the
  next request (RLS reads membership live). Their past messages stay visible to the others, under their name.
- **Retention (proposed):** a message deleted by its sender is erased at once (`body` set to null, "Message
  deleted" shown). Deleting a profile or account erases the person's message text at the school ("Former member").
  Conversations with no message for 2 years are deleted with their messages. Reports are kept 1 year after they are
  decided. The alumnus's data export includes their own messages.

### Live updates

- **Supabase Realtime, from the browser.** The page subscribes to a private channel per conversation
  (`conversation:{id}`) and one per person (`inbox:{user_id}`); the database broadcasts on insert/update with
  `realtime.broadcast_changes` from a trigger, and channel access is authorized by RLS policies on
  `realtime.messages` that call the same membership check as the tables. No server of ours holds a socket, so it
  runs the same on Vercel and Workers.
- The broadcast carries only ids and timestamps; the page fetches the message under RLS. Nothing is cached.
- Without Realtime (blocked network, `realtime` off locally) the page refetches on focus and every 15 s while open.
- `supabase/config.toml` turns `[realtime]` on.

### Notifications (ADR 0025)

- New types: `message_received` (push **on**, email **off**), `message_request` (push off, email off),
  `message_report` (staff, push on). Grouped per conversation: one unread notification per conversation, updated.
- **Lock-screen wording names no person and no content:** "New message", "New message from Herzliah"
  (the school is not a person), "New message in Class of 1988" (a group name chosen by the school). A group created
  by alumni shows "New message in a group". Never the text.
- No push while the conversation is open on that device. Muting a conversation stops its push, not its badge.
- The bell does not list each message: messages have their own unread count on the Messages entry.

### Privacy and the device (Law 25)

- `/messages` and its API responses are **network-only**, like every private page (ADR 0024): the service worker
  stores nothing, responses carry `Cache-Control: no-store`, and the router's in-memory cache does not keep them
  (`staleTimes` does not apply to these routes; they re-fetch on every visit).
- Drafts are not saved on the device.
- No attachments, images or voice in v1: text and links only (links are not previewed, so no third-party fetch).
- No end-to-end encryption: the school inbox needs several staff to read the same conversation, and reports need
  the text. Data is encrypted in transit and at rest by the hosting provider; the privacy notice says plainly that
  the platform stores messages and who can read them.
- Not readable for analytics. Admin reports count conversations and messages per month, never content.

### Per school: the school turns it on or off (Gab, 2026-12-06)

- **School admins switch messaging on and off themselves**, in School settings (`/admin/settings`, "Messages"),
  and **platform admins can too** (Gab, 2026-12-06), from the console's school page, e.g. to set a school up or turn
  it off for one. Two switches, both **off** for a new school:
  - **Messages**: the school inbox and groups run by staff.
  - **Messages between alumni**: direct messages and groups started by alumni (only available while Messages is on).
- Stored as `institutions.messages_enabled` and `institutions.alumni_messages_enabled`, changed through
  one function, `set_school_messages`, open to holders of `settings.manage` and to platform admins; it writes a
  `school.messages_updated` audit row that the school's admins see, and the switches are part of
  the cached school config (ADR 0018), so the nav and screens follow on the next request.
- **The database enforces it:** every messaging RPC refuses when its switch is off, and RLS hides conversations of
  a kind the school has turned off. The Realtime channel policy checks it too.
- **Turning it off hides, never deletes:** conversations and messages stay (and keep their retention clock), the
  Messages entry disappears, and turning it back on shows everything again. The alumnus's data export always
  includes their messages. Turning off "Messages between alumni" alone keeps the school inbox and staff groups.
- The confirmation dialog says what happens: "Alumni will no longer see Messages. Conversations are kept and come
  back if you turn it on again."

## Consequences

- We hold message content: the PIA, the privacy notice, the data export and account deletion must cover it before
  any school turns it on.
- A reports queue and moderation tools become part of the admin area; a school that turns on alumni messaging takes
  on reading reports.
- ADR 0006 stays for contact reveals; its "we do not store message content" line is amended to point here.
- FUT-11 (relay by email) is superseded by this ADR.
- Realtime becomes a dependency (included in the Supabase plan; concurrent-connection limits to watch).
- Not in scope: attachments, reactions, typing indicators, read receipts in groups, voice/video, cross-school chats, email digests of messages.

## Answers (Gab, 2026-12-06)

1. **Everything ships together:** the school inbox, staff groups, and alumni-to-alumni messages and groups in one
   version (each still behind its school switch).
2. **Reviewers** answer the school inbox (`messages.school`) but do not moderate; `messages.moderate` is school admins
   only.
3. **"Seen"** shows in direct and school conversations (the latest message the other side has read), and each person
   can turn it off in `/me` ("Show when I've seen messages"; off means they don't see others' either). No "Seen" in
   groups.
4. **Retention** as proposed: conversations idle for 2 years are deleted with their messages; deleting a profile or
   account erases that person's message text at the school; reports are kept 1 year after they are decided.
5. **Default contact choice:** Nobody, and each alumnus chooses (Law 25 s. 9.1).
6. **Platform admins can turn messaging on and off too**, alongside the school's admins (§Per school).

## As built (MSG-01, 2026-12-07)

Where the first build differs from the text above:

- **Reads go through functions, not table policies.** No messaging table is granted to clients at all; every read
  (`list_conversations`, `get_conversation`, `get_messages`, `group_members`, `message_reports_queue`) is a
  `security definer` function that runs the same membership, switch, block and contact checks as the writes. RLS is
  on with no policy, so a direct table read returns nothing. Same guarantee, one place to check.
- **One switch function** (`set_school_messages`) for school admins and platform admins, instead of extending
  `update_school_settings` plus a console-only function.
- **Staff MFA** is not enforced by these functions, like every other staff RPC today: `aal2` is not checked anywhere
  yet (FND-11, `src/lib/auth/staff.ts`). When FND-11 lands, the messages functions get the same check.
- **`message_reach(inst, profile)`** (MSG-06, migration `20261208000100`) tells a page whether to show "Message": on
  a profile when the caller could start or reopen a direct conversation, on the admin record when the school could
  open that alumnus's school conversation. The start functions still check everything again.
- **Realtime:** the channel policy and the broadcasts are installed only where Realtime's own tables exist (hosted
  projects). The local stack and CI keep Realtime off, so pages there refetch instead (on focus and every 15 s).
- **Auditing:** the school's switches, groups created by staff, staff removing a member and report decisions are
  audited. Messages themselves are not (the audit log would otherwise hold who wrote to whom, every time).

