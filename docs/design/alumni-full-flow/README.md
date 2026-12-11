# Design: Alumni Full Flow

Source: the "Alumni Full Flow" design canvas (claude.ai artifact `K7UANkXdF1Te9sEtciKNKf`), copied here on 2026-10-29 so the implementation can cite it. Each `*.dc.html` file is one screen, as drawn: static mock data, fixed names such as "Ruth Klein", and `/_blob/…` image links that only resolve inside the canvas. `canvas.json` is the canvas index: pages, screen titles and the notes below.

The canvas is the reference for layout, wording and flow. The database rules (ADR 0005, RLS, the RPCs) stay the authority on who may do what.

## Account and admission proposal · November 1, 2026

This revision was approved on November 1, 2026 and implemented on `codex/alumni-signup-design`, based on `origin/dev`. It edits this repository's exported Claude design files and their existing **Alumni** canvas page. It does not update the original cloud artifact automatically. The static preview remains design only; the running application uses real accounts and school review.

Run `node docs/design/alumni-full-flow/serve-preview.mjs` from the repository root, then open [the clickable preview](http://127.0.0.1:4177/#Join). It uses these same `.dc.html` files. The local adapter supplies the shared navigation because the original canvas runtime and `support.js` are not included in the export. The preview creates no accounts, sends no emails and makes no admission decisions. The desktop/mobile controls change the design viewport.

Implemented flow: **Join now → Create account → Confirm email by link → Request alumni access → School review → Approved → Profile setup**. Email confirmation confirms ownership only; school approval admits the alumnus. The email shared by the school contains the same public `/join` link as the navigation. See [ADR 0016](../../adr/0016-account-signup-and-school-admission.md) for authentication and hosted template setup.

| Design | Purpose |
|---|---|
| `Welcome`, `NavBar` | Separate **Sign in** and **Join now**, with Join now at the top right for guests. |
| `Join` | Explicit new-account creation with email, password and password confirmation; no membership granted. |
| `VerifyEmail`, `ConfirmEmailMessage` | Confirmation link for the new account; no code entry or code sign-in. |
| `Request`, `Pending`, `RequestEdit` | Submit school details, wait for a school reviewer, and correct a pending request. Directory access stays locked. |
| `SignupReview` | Staff-only reviewer handoff shown on the Alumni page to explain this end-to-end flow. Approval grants membership; asking for information or declining requires a message. The detailed existing staff design remains `AdmReview`. |
| `NeedsInfo`, `RequestDeclined` | Clear applicant outcomes without suggesting that an account grants access. |
| `Approved`, `AccessApproved` | School approval notification and the transition to the existing onboarding designs. |
| `SignIn` | Existing-account email/password sign-in only. In the prototype, ordinary sign-in previews a pending applicant; the approval email previews an approved applicant. The app must route from the authenticated account state. |

## Student ID · November 4, 2026

The cloud canvas and these copies were changed together (ONB-09). The ID is optional, self-reported and a matching hint only; a reviewer still approves every request.

| Design | Change |
|---|---|
| `Request`, `RequestEdit` | Optional **Student ID** field after the graduation year, with the hint "If you remember it. It only helps the school find you faster." |
| `Pending` | "Your request" lists the student ID. |
| `AdmReview` | "What they told us" lists the student ID; the suggested record shows its own ID with a **Same student ID** chip. Tweak `idState`: `match`, `different` (amber "Different student ID: check before linking" chip) or `none` ("Not given"). |
| `SignupReview` | Applicant's student ID in the request table; "Same student ID" chip on the school record. |
| `AdmQueue` | An ID match reads "Dana Benhamou, 2014 · same student ID" in the possible-match column. |
| `AdmRoster` | Search placeholder: "Name, name at school, email or student ID". |

## Bulk approval · November 12, 2026

Only these copies were changed (ONB-08); the cloud canvas still shows the queue without checkboxes.

| Design | Change |
|---|---|
| `AdmQueue` | On the Pending tab, school admins get a checkbox per row and "Select all on this page". A bar shows "N selected · Clear selection · Approve N"; with nothing ticked it explains what gets skipped. "Approve N requests?" confirms, then a summary lists who was approved and who was skipped and why, each skip with a Review link. Rows with a possible match or an existing profile can be ticked but are always skipped. Reviewers see the queue without checkboxes. |

## Staff invitation flow · November 2, 2026

Drawn on the cloud canvas and copied here. The cloud canvas now also holds the November 1 revision above, so the two copies match again. Spec: [`../staff-invite.md`](../staff-invite.md).

Two new rows on the **School admin** page take a staff member from the invitation to their first admin page. A4.1 Staff now invites through a single button that opens A5.1, instead of an inline form.

| Design | Purpose |
|---|---|
| `AdmStaff` (A4.1, revised) | Team and Invitations tables; **Invite a staff member** opens A5.1. Invitations show sent, expired and revoked states. Each row's actions sit in a "⋯" menu (November 4, repo copy and `StaffInviteSent`). |
| `StaffInviteNew` (A5.1) | Invited email plus a choice between Reviewer and School admin, each listing what it can and can't do. |
| `StaffInviteSent` (A5.2) | The Staff page after sending: "Invitation emailed" banner, or the copy-link fallback while email delivery is missing (tweak `delivery`). |
| `StaffInviteEmail` (A5.3) | The invitation email: inviter, role, one-time link, expiry date. |
| `StaffLanding` (A6.1) | Where the link lands when signed out: who invited you, role, address, expiry; create an account or sign in. |
| `StaffSignup`, `StaffVerify` (A6.2, A6.3) | Staff account creation with the email fixed to the invited address, then email confirmation that returns to the invitation. |
| `StaffAccept` (A6.4) | Signed in: the account matches the invitation; role, inviter, what the role allows; accept. |
| `StaffMfa` (A6.5) | Two-factor setup (tweak `step`). Design only until FND-11. |
| `StaffWelcome` (A6.6) | First admin page with a one-time welcome and three places to start. |
| `StaffInviteProblem` (A6.7) | Wrong account, expired, cancelled, already accepted, unrecognised link (tweak `reason`). |
| `NavBar` (`invitee` role) | Signed in with an open staff invitation and no membership yet: no pill, menu "Finish staff setup". |

`Code.dc.html` is preserved on a separate **Archive · hidden code sign-in** canvas page. Code sign-in is hidden in the application. Existing accounts without passwords can use the email recovery link to set one.

The preview's Next screen control switches between applicant, email and staff contexts for review. These controls are outside the product screen and never grant applicant access to staff functionality. Sample people and email addresses are mock data. The application includes French signup and request copy. Terms/Privacy destinations remain with PUB-02; the application does not present placeholder consent links. The prototype retains its draft wording. School decision notifications keep their existing outbox dependency (EML-01); the implemented waiting page directs applicants to sign in to check status.

## School posts · November 24, 2026

Only these copies were changed (EPIC-POSTS, milestone M2); the cloud canvas doesn't have these screens yet. Spec: [`../school-posts.md`](../school-posts.md).

| Design | Change |
|---|---|
| `AdmPosts`, `AdmPostNews`, `AdmPostFundraising`, `AdmPostPreview` | New **A7** row on the School admin page: list with a News / Fundraising chooser, rich-text news editor, fundraising form (https link error state), preview. |
| `Posts`, `PostDetail` | New alumni screens 3.5–3.6: filtered list with the fundraising leave-site note and outbound button, and a news article. |
| Admin sidebar in every `Adm*` and `StaffInvite*` screen, `NavBar` | "Posts" added to the admin sidebar and the school admin menu; alumni get a **Posts** link, drawn as if the school has published posts. |

Outbound fundraising clicks are recorded but not shown to schools (decided 2026-11-24; POST-07 waits for Noah).

## Reunions and events · November 30, 2026

Only these copies were changed (EPIC-EVT, milestone M2); the cloud canvas doesn't have these screens. Built the same day; differences from the drawings are listed in `reunions.md` §9. Spec: [`../reunions.md`](../reunions.md). Gab decided on 2026-11-27 that events live inside Posts, not on a separate Events page.

| Design | Change |
|---|---|
| `Posts` | Redrawn as the built month timeline, now titled **News & events**. Adds an Events chip, teal event rows, a **Coming up** strip, the class-reunion helper card and a **Plan a reunion** button. The `helper` tweak hides the card. |
| `EventNew`, `EventDetail`, `EventManage` | New alumni row **3R**, screens 3.8–3.10. 3.8 is the plan form. 3.9 is the event page with RSVP; its tweaks are `state` (published, pending, rejected, cancelled, full) and `viewer` (attendee, organizer). 3.10 is the organizer's attendee list with the cancel confirmation. |
| `AdmPosts` | Adds Events and **Waiting for review** tabs, event rows, and a third chooser card, *Event or reunion*. |
| `AdmPostEvent`, `AdmEventReview` | New A7.5 admin event form, which publishes at once. New A7.6 review page, where a reject needs a reason; its `viewer` tweak shows the reviewer's read-only view. |
| `NavBar` | The alumni link **Posts** becomes **News & events**, as does the staff-alumnus menu item. |

## Dashboard redesign · December 10, 2026

Drawn on a separate cloud canvas, "Admin dashboard redesign" (claude.ai artifact `TxCLUG7GUCpYq4TJhaBwR6`), and copied here as `AdmDashboard`. The repository copy imports the shared `NavBar`; the canvas draws the bar. Its tweaks are `role` (school_admin, reviewer), `state` (busy, caught_up, welcome) and `messages`.

| Part | What it shows |
|---|---|
| Title | Greeting, school and today's date; the period as three linked buttons (`?period=`) instead of a select and Apply. |
| Needs you | The pending count and the oldest wait on the brand colour, with the three requests that have waited longest and their match chip. With nothing pending: "You're all caught up". |
| Also waiting | Needs info, reported messages (school admins and moderators, messages on) and events waiting for review (`posts.manage`). |
| From sign-up to the directory | Pending and needs info are counted now; approved-not-published and published follow the period, as `admin_dashboard` computes them. |
| Recent activity, Shortcuts | The last five audit rows, platform support highlighted; the school's `/join` link with Copy, and shortcuts filtered by permission. |
| Record health | Overdue confirmations and bounced email, drawn as not tracked until FRS-04 and EML-05. |

The A6.6 welcome is now a white card above the queue, so two brand-coloured blocks don't stack.

## Rules drawn on the canvas

- **School admin** sees every school admin page. **Reviewer** sees the dashboard, decides sign-ups, reads the roster, records and audit log; no record actions, exports, templates, staff or settings (ADR 0005).
- **Platform admins** (Gab, Noah) work at `admin.alumninetwork.ca`. The console shows counts per school, never alumni personal data. To see a school's data they open a support grant: a reason and at most 8 hours. The school's admins see it in their audit log, highlighted.
- All admin and console pages require two-factor sign-in (FND-11).
- CSV import is not drawn; sign-up through `/join` is the only way in at launch (DEC-01).

## Layout (shared components)

The **Layout** page of the canvas holds components every screen reuses. Screens include them with `<dc-import name="NavBar" role="…">` instead of drawing their own bar.

| Component | Frames | Spec |
|---|---|---|
| **Built** · Nav bar with role pill and account menu (`NavBar`) | L0 component; L1–L6 one per role: alumnus, applicant, reviewer, school admin, school admin who is also an alumnus, platform admin. The `invitee` role (staff invitation flow) is drawn in L0 only and not built yet | [`../nav-bar.md`](../nav-bar.md) |
| **Built** · Favicon per school (`Favicons`, added 2026-11-04) | L7: the school's mark on a white rounded tile, in light and dark tab bars, 16–128 px | One 256 px PNG per school at `public/institutes/favicons/<slug>.png`, named by `branding.favicon` |

Signed-out pages use the `guest` role: FR, Sign in and the proposed Join now action, no avatar. The legacy Code frame is archived.

## Screens → routes → backlog

"Ready" means the database functions exist and are tested; "new" names what the database still needs. **Built** marks screens that are implemented.

### Super admin (`admin.alumninetwork.ca`)

| Screen | Route | Backlog | Database |
|---|---|---|---|
| **Built** · S1.1 Console: all schools (`SaSchools`) | `/` | SA-01 | `platform_school_summaries()`, counts only |
| **Built** · S1.2 Create a school (`SaCreate`) | `/schools/new` | SA-01 | `platform_create_school` with branding (`clean_branding`) |
| **Built** except the checklist · S1.3 School setup: staff invitations (school admin or reviewer), read-only staff list, launch checklist (`SaSetup`) | `/schools/[slug]` | SA-01, SA-02, SA-05 | `platform_invite_staff`, `platform_school_staff`, `issue_staff_invitation_link`, `revoke_staff_invitation`. "Open sign-ups" needs the "in setup" status (SA-05) |
| **Built** · S2.1 Support access (`SaSupport`) | `/support` | FND-13 (done), SA-01 | `platform_open_grant`, `platform_revoke_grant` |
| **Built** · S2.2 Suspend or offboard (`SaSuspend`) | `/schools/[slug]/status` | SA-01, SA-03 | `platform_set_school_status`. Offboarding waits for the retention job (DEC-08, SA-05) |
| S2.3 Platform health (`SaHealth`) | `/health` | SA-04 | needs job heartbeats (FND-17) and the email outbox worker (EML-01) |

### School admin (school address)

| Screen | Route | Backlog | Database |
|---|---|---|---|
| **Built** · A1.1 Dashboard (`AdmDashboard`, redesigned 2026-12-10) | `/admin` | ADM-01, ADM-02 | `admin_dashboard`, the three oldest pending `access_requests` with `access_request_matches`, `message_reports_queue`, pending `events`, `audit_log`. Overdue confirmations need FRS-04, bounces EML-05 |
| **Built** · A1.2 Approval queue (`AdmQueue`) | `/admin/approvals` | ADM-05, ONB-08 | `access_requests`, `access_request_matches`; matches distinguish claimed and unclaimed records. School admins approve several at once with `approve_access_requests` |
| **Built** · A1.3 Review a request (`AdmReview`) | `/admin/approvals/[id]` | ADM-05 | `decide_access_request` (approve and link or create, needs info, reject) |
| **Built** · A2.1 Alumni roster (`AdmRoster`) | `/admin/alumni` | ADM-03 | `admin_roster`; the freshness filter needs FRS-04, the email column EML-05 |
| **Built** · A2.2 Record and history (`AdmRecord`) | `/admin/alumni/[id]` | ADM-03 | `alumni_private`, `admin_profile_email`, `audit_people`, `audit_log`, `access_requests` |
| **Built** · A2.3 Suspend, archive, deceased (`AdmSuspend`) | `/admin/alumni/[id]/status` | ADM-04 | `set_profile_status` |
| A2.4 Resolve a duplicate (`AdmDuplicate`) | `/admin/approvals/[id]/duplicate` | ONB-04 | new |
| **Built** · A3.1 Email templates (`AdmTemplates`) | `/admin/templates` | EML-03 | `save_email_template`, `approve_email_template` |
| A3.2 Freshness (`AdmFreshness`) | `/admin/freshness` | FRS-04 | needs FRS-02 |
| A3.3 Export (`AdmExport`) | `/admin/export` | EXP-01, EXP-02 | new |
| **Built** · A4.1 Staff and roles (`AdmStaff`) | `/admin/staff` | ADM-06 | `invite_staff`, `change_staff_role`, `remove_staff`; `school_staff`, `issue_staff_invitation_link`, `revoke_staff_invitation` |
| **Built** · A5.1 Invite a staff member (`StaffInviteNew`) | `/admin/staff/invite` | ADM-06 | `invite_staff`, `issue_staff_invitation_link` |
| **Built** (copy-link only) · A5.2 Invitations after sending (`StaffInviteSent`) | `/admin/staff/invite` result | ADM-06, EML-01 | `issue_staff_invitation_link` restarts the 7 days |
| A5.3 Staff invitation email (`StaffInviteEmail`) | email | EML-01, EML-03 | `staff_invitation` template; placeholders `inviter_name`, `role`, `expires_on` are new |
| **Built** · A6.1 Invitation link, signed out (`StaffLanding`) | `/staff/accept?token=` | SA-02, ADM-06 | `staff_invitation_preview(token)` |
| **Built** · A6.2–A6.3 Staff account and email confirmation (`StaffSignup`, `StaffVerify`) | `/join?next=/staff/accept…`, `/join/verify` | FND-09, SA-02 | Supabase signup; the name is kept in auth metadata (`person_name`) |
| **Built** · A6.4 Accept (`StaffAccept`) | `/staff/accept?token=` | SA-02 | `accept_staff_invitation`, `staff_invitation_preview` |
| A6.5 Two-factor setup (`StaffMfa`) | `/account/two-factor` | FND-11 | Supabase MFA (TOTP), `aal2` checks |
| **Built** · A6.6 First admin page (`StaffWelcome`) | `/admin?welcome=1` | ADM-01 | `admin_dashboard` |
| **Built** · A6.7 Link problems (`StaffInviteProblem`) | `/staff/accept?token=` | SA-02 | `staff_invitation_preview` |
| **Built** · A4.2 School settings (`AdmSettings`) | `/admin/settings` | ADM-08 | `update_school_settings`; logo upload needs storage |
| **Built** · A4.3 Audit log (`AdmAudit`) | `/admin/audit` | ADM-07 | `audit_people`; RLS audit reads |
| **Built** · A7.1 School posts (`AdmPosts`) | `/admin/posts` | POST-02 | `school_posts` (RLS), `posts.manage`. The kind chooser is a side panel, always shown, instead of a pop-up |
| **Built** · A7.2 News post (`AdmPostNews`) | `/admin/posts/new?kind=news`, `/admin/posts/[id]` | POST-02, POST-04 | `save_post`, `publish_post`, `unpublish_post`, `archive_post`, `delete_post`; covers in the private `post-covers` bucket |
| **Built** · A7.3 Fundraising post (`AdmPostFundraising`) | `/admin/posts/new?kind=fundraising`, `/admin/posts/[id]` | POST-02, POST-06 | https check constraint on `school_posts` |
| **Built** · A7.4 Preview (`AdmPostPreview`) | `/admin/posts/[id]/preview` | POST-02 | `school_posts` |
| **Built** · A7.5 New event (`AdmPostEvent`) | `/admin/posts/events/new`, `/admin/posts/events/[id]` | EVT-02, EVT-03, EVT-07 | `events` (EVT-01, not built); publishes at once for admins |
| **Built** · A7.6 Review an event (`AdmEventReview`) | `/admin/posts/events/[id]/review`; listed under the **Waiting for review** tab of A7.1 | EVT-04 | Approve or reject with a reason; school admins only, reviewers read |

### Alumni

| Screen | Route | Backlog |
|---|---|---|
| 1.1 School's invitation email (`Main`) | email | EML-02 |
| **Built** · 1.2 Create account, 1.3 Confirm email, 1.4 Request (`Join`, `VerifyEmail`, `ConfirmEmailMessage`, `Request`) | Public `/join` account entry and signed-in request; `/join/verify` confirmation instructions; `/login` separate. | FND-09, FND-18, ONB-03 |
| 1.5 Pending, 1.6 Needs info (`Pending`, `NeedsInfo`) | `/account/pending`, `/account/needs-info` | ONB-06 |
| 1.7 Approval email (`Approved`) | email | EML-02 |
| **Built** · 2.1–2.4 Onboarding (`OnbAbout`, `OnbCareer`, `OnbNetwork`, `OnbPublish`) | `/onboarding` | ONB-05, PRF-05 |
| **Built** · 3.0 Home (`Home`) | `/home` | DIR-06 |
| **Built** · 3.1 My profile (`Me`) | `/me` | PRF-02 |
| **Built** · 3.2 Directory (`Directory`) | `/directory` | DIR-02 |
| **Built** · 3.3 Profile and message (`Profile`) | `/profile/[id]` | DIR-03, CON-02 |
| 3.4 Relay email (`RecipientEmail`) | email | CON-02 |
| **Built** · 3.5 School posts (`Posts`) | `/posts`; a 404 and no nav entry when the school has no live post. The outbound button goes through `/posts/[id]/go`, which records the click. Built as a timeline grouped by month (`school-posts.md` §5); the canvas was redrawn as the timeline on 2026-11-30 | POST-03 |
| **Built** · 3.6 News post (`PostDetail`) | `/posts/[id]`. Built as the timeline continued (day column, "Also in {month}"), not the canvas's card (`school-posts.md` §5) | POST-03 |
| 3.7 School page (`SchoolPage`) | `/school`; hidden when the school filled in nothing | SCH-03 |
| **Built** · 3.5 with events (`Posts`, redrawn 2026-11-30) | `/posts` as **News & events**: event rows, Coming up and the class helper. With events, it always exists for active alumni | EVT-05, EVT-07, EVT-08 |
| **Built** · 3.8 Plan a reunion (`EventNew`) | `/posts/events/new?kind=reunion\|event` | EVT-02, EVT-03, EVT-07 |
| **Built** · 3.9 Event (`EventDetail`) | `/posts/events/[id]`; a 404 outside the audience | EVT-04, EVT-05 |
| **Built** · 3.10 Manage event (`EventManage`) | `/posts/events/[id]/manage`; organizers and school admins | EVT-02, EVT-05 |

Implementation notes: A2.3 uses a dedicated route with dialog styling. The record edit route was added to cover the fields accepted by `admin_update_profile`; it is not drawn on the canvas. French admin copy and empty states need Noah’s language review.

Home (DIR-06) differs from the canvas in two places: the search hint says "Name, job title or employer", because `search_directory` does not search universities; and its search box and "open to" chips link to `/directory?q=…` / `?offer=…`, which the directory reads once DIR-02 rebuilds it.

Template approvals save and approve the submitted version in one database transaction. Preview stays hidden until EML-01 supplies the renderer, including `graduation_year` and `onboarding_link`.

Access follows ADR 0005 and the database policies: reviewers can read maiden names and admin notes through `records.read`. The older DEC-02/data-model wording needs a product decision. Staff MFA remains the single `TODO(FND-11)` hook in `requireStaff`; enrolment is outside this work. Freshness, exports, duplicate resolution, email delivery/preview and logo replacement stay with the backlog items named in the implementation.
