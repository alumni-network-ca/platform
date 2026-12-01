# 0023: Events and reunions

- **Status:** Accepted · **Date:** 2026-11-30 · **Related:** EPIC-EVT (EVT-01 … EVT-09), [0005](0005-authorization-model.md), [0007](0007-transactional-email.md), [design spec](../design/reunions.md)

## Context

Herzliah asked that alumni and school staff can plan reunions and other events, choose who sees them, collect answers
and send reminders. Alumni-created events are reviewed first (EVT-04, provisional rule of 2026-11-24). Events must
never leak beyond their audience, and organizers must never get another alumnus's contact details. The platform
never handles payments, so a ticket link only points elsewhere, as fundraising posts do.

## Decision

- **Their own tables, shown inside Posts.** The `/posts` page becomes "News & events" (decided by Gab 2026-11-27).
  Events don't fit `school_posts`, because they have organizers, an audience, answers and a review. So they get their
  own tables, all scoped to the school:
  - `events` (kind `reunion | other`, status, audience, dates, place, links, capacity);
  - `event_organizers`;
  - `event_invites`;
  - `event_rsvps`.
- **Status:** `draft → pending → published`, with `rejected` (back to the organizers with a reason) and `cancelled`
  (kept, visible, struck through).
  - School admins skip review: their `submit_event` publishes at once.
  - Drafts, pending and rejected events can be deleted. A published event is cancelled instead, so its history stays.
  - A published event an alumnus edits stays published, and the admin list shows "edited after approval".
- **Audience**, evaluated in SQL from the viewer's own records (`visible_event_ids()` behind the read policy):
  - `school`: every active alumnus of the school.
  - `years`: alumni whose active profile has one of the chosen graduation years.
  - `invite`: the people the organizers invited, all from the same school.
  - Whatever the audience, organizers and holders of `events.manage` see the event in every status. A platform admin
    with a support grant reads published events (the `*.read` rule of ADR 0005).
  - Changing the audience takes effect on the next request.
- **Permissions:**

  | Permission | Held by | Allows |
  |---|---|---|
  | `events.read` | alumni, reviewers, school admins | Read published or cancelled events in your audience |
  | `events.create` | alumni | Start an event; it goes to review |
  | `events.manage` | school admins | Every event of the school: edit, cancel, approve, reject, appoint organizers |

  - Organizer rights come from the `event_organizers` row, not from a role.
  - Reviewers can't create, edit or review.
  - Only an active alumnus of the event's school can be an organizer or an invitee.
  - An alumnus may start a class reunion only for their own graduation year. Admins may start one for any year, and
    appoint organizers.
- **Writes only through `security definer` functions**, which check permission or organizer rights and write the
  audit log. Every status change and every RSVP is audited.
  - `save_event`, `submit_event`, `review_event`, `cancel_event`, `delete_event`;
  - `rsvp_event`, `withdraw_rsvp`.
- **Answers:**
  - Going, maybe or can't go. Up to 5 guests, and a note of up to 280 characters.
  - Capacity counts each "going" answer plus its guests. `rsvp_event` locks the event row, so two people can't take
    the last place.
  - **When an event is full, there is no waitlist: Maybe stays open.**
  - Answers close when the event starts.
- **What organizers see** (`event_attendees`):
  - Answers, guests and notes.
  - A name and class only where the person's profile is visible to members (`visibility = 'members'`). Everyone else
    shows as "private profile".
  - Never an email, phone or other contact detail.
  - Other attendees see only the "going" people whose profiles are visible, and only while those people are still in
    the audience. For invite-only events, they see nobody.
  - Totals for the page come from `event_counts`.
- **Emails go through the existing outbox (ADR 0007)**, rendered by the worker in each person's language. There are
  seven templates:
  - `event_published`: the audience, once per event, when "notify" is ticked.
  - `event_approved` and `event_rejected`: to the organizers.
  - `event_rsvp`: confirms a new answer.
  - `event_reminder`: one per person per event, two days before. It is queued with that send time when the person
    answers, and dropped if they change to "can't go" or withdraw.
  - `event_changed`: when the date, time or place of a published event changes. Reminders move with it.
  - `event_cancelled`: to everyone who answered going or maybe.
  - None of them lists other attendees.
  - Suppressions apply as for every email.
  - Existing schools get the texts as drafts to approve (DEC-06).

## Consequences

- No cover images for events yet. The page shows a band in the school's colours. Covers can reuse the post-covers
  bucket later.
- The approval rule is provisional (Herzliah to confirm, EVT-04). Making it a school setting would be a column on
  `institutions` and one branch in `submit_event`.
- Reminders need no new job: the outbox already holds rows until `next_attempt_at`, and the cron sweep sends them.
