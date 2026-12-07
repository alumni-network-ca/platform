# Decision register

This is the PDF §12 decision register. Each row is a decision with its owner, status and affected requirements. The discussion happens on the linked `DEC-*` GitHub issue. Once a decision is made, update the row, the ADR status and the issue.

Decisions marked **Accepted** were settled by the partners on 2026-10-26. Noah can reopen any of them on its issue.

| ID | Decision | Outcome | Status | Requirements | ADR |
|---|---|---|---|---|---|
| DEC-01 | Alumni eligibility and claim policy | The school emails alumni the sign-up link. A school admin or reviewer approves **every** sign-up (name, maiden name, graduation year). No CSV import and no per-person invitations at launch; access requests carry a `source` so a CSV import can feed the same queue later. | Accepted | F3, F4, HL1 | [0004](adr/0004-eligibility-and-claim-policy.md) |
| DEC-02 | Profile field list, required fields, visibility | Proposal approved, except contact channels are **optional**. A published profile with no channel shows "No contact details shared". Amended 2026-11-04 (ONB-09): the school student ID is visible to staff **and the owner**, not admin-only. | Accepted | F1, F2, F7, S5 | [0006](adr/0006-contact-channels.md) |
| DEC-03 | Contact methods and email exposure | Alumni choose their channels. Email and phone are revealed one profile per click and logged. **No daily limit.** | Accepted | F10, F11 | [0006](adr/0006-contact-channels.md) |
| DEC-04 | Admin role and permission matrix | System admin (Gab, Noah), school admin, reviewer, alumni. No owner role. System admins invite staff of either role and read each school's staff list (amended 2026-11-04). School admins, not reviewers, can approve many sign-ups at once (`requests.bulkapprove`, ONB-08, amended 2026-11-12). | Accepted | F13, MT5 | [0005](adr/0005-authorization-model.md) |
| DEC-05 | CSV matching and duplicate policy | Moot at launch. Admins link people by hand during approval; a name alone never merges two people. | Accepted | F15 | [0004](adr/0004-eligibility-and-claim-policy.md) |
| DEC-06 | Annual confirmation schedule and wording | Due 12 months after the last profile update or "still accurate" click; reminders at +14 and +30 days. Email templates live in the database per school, EN/FR, and school admins edit and approve them. | Accepted | E5–E7 | [0008](adr/0008-annual-confirmation.md) |
| DEC-07 | Language fallback and bilingual wording | EN \| FR toggle on every page. User's choice → browser → school default (Herzliah: EN). | Accepted | F9, HL1 | [0009](adr/0009-frontend-stack.md) |
| DEC-08 | Retention and deletion rules | Self-deleted accounts purged within 30 days, rejected sign-ups deleted after 90 days, logs kept 2 years. Counsel confirms (LEGAL-01). | Accepted, pending counsel | S5, S7 | — |
| DEC-09 | RPO/RTO, support hours, severity levels | Daily backups (RPO 24 h), RTO 8 h, business-hours support, critical issues answered the same day. | Accepted | §9 | — |
| DEC-10 | Release-blocking criteria | A cross-school leak, a high or critical security finding, a broken sign-up/approval/login flow, or missing FR text. | Accepted | §6, HL9 | — |
| DEC-11 | Pilot cohort and success measures | Open: Noah picks the graduating years and the success measures with Herzliah. | Proposed | HL8 | — |
| DEC-12 | Email sender identity | `"Herzliah Alumni Network" <noreply@alumninetwork.ca>`, Reply-To the school's alumni office. | Accepted | E1 | [0007](adr/0007-transactional-email.md) |
| DEC-13 | Multi-school membership model | Every school is independent: separate sign-up, approval, profile and session per school. | Accepted | MT5 | [0002](adr/0002-accounts-and-memberships.md) |
| DEC-14 | Tenancy by subdomain | `herzliah.alumninetwork.ca`; the bare `alumninetwork.ca` hosts the landing page; `admin.alumninetwork.ca` hosts the system-admin console (amended 2026-11-09). | Accepted | MT1, MT3 | [0001](adr/0001-tenancy-by-subdomain.md) |
| DEC-15 | Sign-in method | A one-time code sent by email; no passwords. After sign-in, each person lands on their home page for their role and state (2026-10-27). Amended by DEC-16; since 2026-11-01 an onboarded alumnus's home is `/home` (DIR-06). | Accepted | S1, S4, F9 | [0014](adr/0014-passwordless-sign-in.md) |
| DEC-16 | Password option | People can also sign in with a password, set after a code sign-in; no reset link: a forgotten password is replaced after signing in with a code (2026-10-27). | Accepted | S1, S4, F9 | [0015](adr/0015-optional-password.md) |
| DEC-17 | Review of events created by alumni | An alumnus's event stays pending until a school admin approves it or rejects it with a reason; events created by school admins publish at once. Provisional (2026-11-24), owner Noah: Herzliah to confirm whether alumni events need review, whether it should be a school setting, and who reviews. | Proposed | EVT-04 | [0023](adr/0023-events-and-reunions.md) |
| DEC-18 | In-app messages | Chats between an alumnus and the school (staff answer as the school), between alumni (a request first) and in groups, all in one version. Each alumnus chooses who can message them (Nobody by default); school admins and platform admins switch messages, and messages between alumni, on or off. Reviewers answer the school inbox; school admins moderate. "Seen" in direct and school chats (can be turned off). Idle conversations deleted after 2 years; a deleted profile's text erased. Approved by Noah 2026-12-07; supersedes FUT-11 and amends ADR 0006 (message content is now stored). | Accepted | — | [0026](adr/0026-messages.md) |

## Technical decisions (accepted by the technical lead)

| Decision | ADR |
|---|---|
| Clean v2 schema baseline | [0003](adr/0003-schema-v2-clean-baseline.md) |
| Frontend stack | [0009](adr/0009-frontend-stack.md) |
| Testing strategy | [0010](adr/0010-testing-strategy.md) |
| Observability | [0012](adr/0012-observability.md) |
| Git workflow | [0013](adr/0013-git-workflow.md) |
| Configuration: env vars and shared settings in `src/config/` | [0017](adr/0017-configuration.md) |
| School config (branding, options, permissions) cached across requests | [0018](adr/0018-school-config-cache.md) |
| School colours as CSS variables, adjusted for contrast | [0019](adr/0019-school-colours.md) |
| School features (e.g. Yeshiva / Seminary) switched on per school by platform admins | [0021](adr/0021-school-features.md) |
| Events and reunions: own tables shown inside News & events, audience and review in SQL | [0023](adr/0023-events-and-reunions.md) |
| Service worker: offline page and build files only, pages and API never stored | [0024](adr/0024-service-worker.md) |
