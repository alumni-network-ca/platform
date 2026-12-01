# Reunions and events — design spec

Backlog: EPIC-EVT (EVT-01 … EVT-09), milestone M2, in `.github/project/backlog/42-m2-school-requests.yml`. Screens:
3.8–3.10 on the **Alumni** page and A7.5–A7.6 on the **School admin** page of
[`alumni-full-flow/`](alumni-full-flow/README.md), plus changes to 3.5 `Posts` and A7.1 `AdmPosts`. Drawn in this
repository's copy on 2026-11-30; the cloud canvas does not have them yet. Built on 2026-11-30 (ADR 0023; see §9 for
where the build differs from the drawings).

Copy below is English; every string needs an FR entry. Names, dates and counts on the canvas are sample data.

## 1. Where reunions live

Decided by Gab, 2026-11-27: **reunions live inside Posts**, not on a separate Events page.

- On `/posts` an event is a third kind next to News and Fundraising, on the same month timeline.
- The alumni nav link is renamed **Posts → News & events**. The shared `NavBar` is edited once, on the Layout page.
- In the admin, events are a tab of A7.1 School posts. The admin sidebar does not change.
- Storage stays separate. Events get their own `events` and `event_rsvps` tables (EVT-01), because organizers,
  RSVPs, audience and approval do not fit `school_posts`. `/posts` reads both and merges them by date.

This changes EVT-05 ("an Events page") and EVT-08 ("add Events to the nav bar"). The backlog items are reworded to
match.

## 2. What an event is

There is one form with two kinds:

| | Class reunion | Other event |
|---|---|---|
| Purpose | A graduating class meets again | Anything else: gala, networking night, sports game, Zoom talk |
| Audience preset | The organizer's graduation year (more years can be added) | Whole school |
| Tag | **Reunion · Class of {year}** | **Event** |

Fields:
- Required: title, start and end (date and time, school time zone).
- Place: either a place (name and address) or an online link (**https only**).
- Description: plain text, 2,000 characters.
- Optional: cover image, ticket or registration link (**https only**, the POST-01 rule), capacity.
- Audience, and co-organizers.

**No money passes through the platform.** A ticket link is a signpost, with the same leave-site note as
fundraising.

### Audience (EVT-03)

- **Everyone at {School}**: every active alumnus.
- **Graduation years**: one or more years, for example a class reunion of 2015–2017.
- **Invite only**: people the organizers pick from the directory (same school only). The list is never shown to
  invitees.

People outside the audience get no row and a 404 by direct link. This is enforced in SQL from the viewer's own
record.

## 3. Who can do what (database rules win)

`events.*` permissions do not exist yet. EVT-01 adds them to ADR 0005's matrix, and this table is the design's
request:

| Role | Events |
|---|---|
| School admin | Create (publishes at once), edit, cancel any event of the school; approve or reject alumni events |
| Reviewer | Reads events like an alumnus; **cannot** create, edit or review |
| Alumnus (active) | Create (goes to review); edit, cancel and add co-organizers on events they organize; RSVP to events in their audience |
| Co-organizer | Same as the creator, except they can't remove the creator |
| Platform admin | Only with a support grant, like every other school page |

What an organizer sees about RSVPs (EVT-05):
- They see totals.
- They see names only for people whose profile visibility allows it ("+ N others" for the rest).
- They never see an email, phone or other contact detail.
- Messages to attendees go only through the event's emails (EVT-06).

## 4. Status

`Draft` → `Pending review` (alumni only) → `Published` → `Past`; or `Rejected` (back to the organizer with a reason);
or `Cancelled` (stays visible, struck through).

- An admin's event skips review.
- Editing a published alumni event does not send it back to review, but the admin sees "Edited after approval" in
  the list.
- Re-submitting a rejected event puts it back in the queue.
- A pending, rejected or draft event is visible only to its organizers and the school's admins, even by direct
  link.

Status chips reuse the post chips: Draft `#eef0f4/#3a4a70` · Published `#e3f3e8/#1b5e33` · Past `#eef0f4/#4a5575`.
New chips:
- **Pending review** `#fff4dc/#7a4b00` (the Scheduled colours).
- **Rejected** `#fbe4e8/#a1173b`.
- **Cancelled** `#eef0f4/#4a5575`, struck through.

Kind tags on the timeline:
- News `#e8edf8/#0b2159`.
- Fundraising `#f1dce3/#611630`.
- **Event or reunion** `#e0f1ef/#0f5c55` (teal), with a teal dot on the timeline line.

## 5. Alumni screens

- **3.5 News & events** (`/posts`, changed)
  - Heading "News & events from {School}", chips All · News · Fundraising · **Events** (a chip shows only when that
    kind has items), and a **Plan a reunion** button at the top right.
  - **Coming up** (new): up to three upcoming events the viewer may see, as compact cards. Each card has a date block
    (month and day), the title, time and place, the tag, "{n} going", and the viewer's own answer as a chip
    ("You're going").
  - **Class helper** (EVT-07, new): when the viewer's class has no upcoming reunion, a card reads "Class of {year}
    has no reunion planned. {n} classmates are on the network. Start one". The count includes only people who can
    be found by class year and never shows who they are. Dismissible.
  - The timeline below is unchanged for posts. An event appears once on the day it was **published**, with a teal
    dot, the event tag, "{date} · {place}" and "{n} going".
  - The page exists when the school has a live post **or** a visible event, **or** the viewer may create events.
    Active alumni always may, so for alumni `/posts` always exists. An empty page says "Nothing here yet. Plan the
    first reunion."
- **3.8 Plan a reunion** (`/posts/events/new`, also `?kind=reunion|event`)
  - Step 1, on the same page: two cards.
    - *Class reunion*: "Bring your class back together. We'll invite the Class of {year}."
    - *Other event*: "A gathering for anyone at {School}."
  - Then the form (§2), with the audience radio and the class years as removable chips. "Co-organizers" is a search
    of the school's directory, showing names and class only.
  - The right panel holds "What happens next":
    - For alumni: "{School} reviews every event before it is shown. You'll get an email when it's approved, usually
      within two school days."
    - For admins: "Publishes at once", with a *Notify the audience by email* checkbox (EVT-06).
  - Buttons: alumni get **Send for review**, Save draft; admins get **Publish**, Save draft.
- **3.9 Event** (`/posts/events/[id]`)
  - A back link "← News & events", then the 3:1 cover, tag, title, and date block "Sat, Jun 12, 2027 · 7:00–11:00 pm".
  - It shows the place (or "Online · link shown to people who are going"), "Organized by {names} · Class of {year}"
    and the description.
  - Right column, the **RSVP card**:
    - Will you come? **Going** · **Maybe** · **Can't go**, then "Bringing guests?" (0–5) and an optional note to the
      organizers.
    - After answering: "You're going · Change". Below it, **Add to calendar (.ics)**.
    - A ticket link adds the leave-site note and "Get tickets on {host} ↗".
  - "Who's going" shows avatars and names of visible profiles, then "+ {n} others". It is hidden for invite-only
    events except to organizers.
  - States, drawn as tweaks on `EventDetail`:
    - **Published.**
    - **Pending**: banner "Waiting for {School} to review: only you, your co-organizers and school staff can see this
      event". Only organizers and staff reach it, so the organizer card ("Alumni can answer once {School} approves
      it") with **Edit** and **Withdraw** replaces the RSVP card.
    - **Rejected**: banner with the reason and **Edit and resend**, plus the same organizer card.
    - **Cancelled**: banner "Cancelled on {date} by the organizers", title struck through, faded cover. RSVP and
      tickets are hidden; the page is kept.
    - **Full**: "Going" disabled with "This event is full"; Maybe stays open. Waitlist vs maybe is an open question,
      §8.
  - Organizers get an organizer card in place of the RSVP card: going / maybe / can't go totals, **Manage event** and
    **Edit** (the `viewer` tweak).
- **3.10 Manage event** (`/posts/events/[id]/manage`, organizers and school admins)
  - Totals: going (with guests), maybe, can't go, no answer yet when invite-only, capacity left.
  - An attendee table of name, class, answer, guests and note, with names only where visibility allows. Hidden
    profiles are grouped as "{n} people with private profiles". There is no export and no contact column.
  - Actions: Edit event · Add co-organizer · **Cancel event**. Cancelling confirms first: "Cancel {title}? Everyone
    who answered gets an email. The page stays up, marked cancelled."
  - "Message attendees" is shown disabled with "Coming with event emails" (EVT-06).

## 6. Admin screens (A7)

- **A7.1 School posts** (changed)
  - Tabs All · News · Fundraising · **Events** · **Waiting for review {n}**. Events rows show kind, status, the
    event date and the organizer.
  - The chooser gets a third card, *Event or reunion*: "A date alumni can RSVP to. Publishes at once when you create
    it."
- **A7.5 New event** (`/admin/posts/events/new`, `/admin/posts/events/[id]`)
  - The 3.8 form in the admin layout, with the post editors' right panel: status, *Publish now*, *Notify the audience
    by email*.
  - The admin can pick the organizer: "Organized by the school" (default) or appoint alumni (EVT-07).
- **A7.6 Review an event** (`/admin/posts/events/[id]/review`)
  - Follows `AdmReview`: on the left, the event as alumni will see it; on the right, the organizer (name, class,
    member since, events organized before), the audience in words ("Class of 2016 · 212 alumni") and the decision.
  - The decision is **Approve and publish**, or **Reject**, which requires a reason that the organizer receives.
  - Optional: "Notify the audience by email when published".
  - Drawn with a read-only view for reviewers; as built, reviewers have no access to `/admin/posts` (§9).

## 7. Emails (EVT-06, listed here, not drawn)

- To the organizer: submitted, approved, rejected (with reason).
- To the audience: published (if ticked).
- To attendees: RSVP confirmation, one reminder two days before, changed (date, time or place), cancelled.
- They never list other attendees.

## 8. Open questions (Noah / Herzliah)

1. Should approval of alumni events be a school setting (EVT-04)? It is drawn as always required. Who at the school
   reviews?
2. When an event is full, should we offer a waitlist or only "Maybe"? Drawn: Maybe only.
3. The nav label: "News & events" or "Posts"? Drawn: News & events.
4. Can an alumnus organize a reunion for a class other than their own? Drawn: no. Only admins can, by appointing
   organizers (EVT-07).
5. Should co-organizers get an email when they are added, and can they decline?

## 9. As built (2026-11-30)

Built with the design above. The database, its rules and the tests are in ADR 0023, `20261130000200_events.sql` and
`18_events.test.sql`. The build differs from the drawings in these places:

- **No cover images for events yet.** Every event shows a teal band (3.9, A7.6). Covers can reuse the post-covers
  bucket later.
- **Reviewers don't open A7.6.** As with posts, `/admin/posts` is for school admins only (`posts.manage`). A
  reviewer reads events like an alumnus. The database refuses `review_event` from them either way.
- **Organizers don't answer their own event.** They get the organizer card in place of the answer card (3.9).
- **No "Message attendees" button.** 3.10 explains that changes reach attendees through the event emails instead.
- **Admin editing:** a school admin edits any event at `/admin/posts/events/[id]` (A7.5) and sees answers at
  `/posts/events/[id]/manage`. An alumnus edits at `/posts/events/[id]/edit`.
- **Answers:** a full event offers Maybe only, with no waitlist (open question 2). Answers close when the event
  starts.
- **The page and its nav link:** `/posts` is linked for every active alumnus and school admin, even with no posts or
  events, because they can plan one there. A reviewer gets the link only while there are live posts.

