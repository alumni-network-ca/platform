# Architecture Decision Records

Each ADR records one decision: its context, the decision itself and its consequences. Statuses:

- **Accepted**: technical decision within the technical lead's authority.
- **Proposed**: affects product, privacy or cost. Needs Noah's approval through the linked `DEC-*` issue, then becomes Accepted.
- **Superseded**: replaced by a later ADR.

| # | Title | Status | Decision issue |
|---|---|---|---|
| [0001](0001-tenancy-by-subdomain.md) | Tenancy resolved by subdomain | Accepted | DEC-14 |
| [0002](0002-accounts-and-memberships.md) | Every school is independent: per-school memberships, profiles and sessions | Accepted | DEC-13 |
| [0003](0003-schema-v2-clean-baseline.md) | Clean v2 schema baseline and migration conventions | Accepted | — |
| [0004](0004-eligibility-and-claim-policy.md) | Eligibility: sign-up link, admin approves every sign-up | Accepted | DEC-01 |
| [0005](0005-authorization-model.md) | Authorization model, roles and system-admin access | Accepted | DEC-04 |
| [0006](0006-contact-channels.md) | Contact channels and "Contacts Initiated" | Accepted | DEC-03 |
| [0007](0007-transactional-email.md) | Transactional email: Resend, outbox, auth email hook, sender identity | Accepted | DEC-12 |
| [0008](0008-annual-confirmation.md) | Rolling annual profile confirmation | Accepted | DEC-06 |
| [0009](0009-frontend-stack.md) | Frontend stack: Tailwind + shadcn/ui, next-intl, Zod | Accepted | — |
| [0010](0010-testing-strategy.md) | Testing strategy | Accepted | — |
| [0011](0011-environments-and-hosting.md) | Environments, hosting and cost | Proposed | BIZ-05 |
| [0012](0012-observability.md) | Observability and alerting | Accepted | — |
| [0013](0013-git-workflow.md) | Git workflow and releases | Accepted | — |
| [0014](0014-passwordless-sign-in.md) | Passwordless sign-in with an emailed code, and landing routing | Accepted, amended by 0015 | DEC-15 |
| [0015](0015-optional-password.md) | Optional password alongside the emailed code | Accepted | DEC-16 |
| [0016](0016-account-signup-and-school-admission.md) | Separate account creation from school admission; password sign-in | Accepted, November 1 product review | — |
| [0017](0017-configuration.md) | Configuration: env vars and shared settings in src/config/ | Accepted | — |
| [0018](0018-school-config-cache.md) | School config read once, cached across requests | Accepted | — |
| [0019](0019-school-colours.md) | School colours applied as CSS variables | Accepted | — |
| [0020](0020-tailwind-migration.md) | Moving to Tailwind and shadcn/ui one screen at a time | Accepted | — |
| [0021](0021-school-features.md) | School features switched on per school by platform admins | Accepted | — |
| [0022](0022-school-page.md) | School page for links and contacts | Accepted | SCH-01 |
| [0023](0023-events-and-reunions.md) | Events and reunions: audience, review and answers in the database | Accepted | DEC-17 |
| [0024](0024-service-worker.md) | Service worker: an offline page, never stored pages (Law 25) | Accepted | |
| [0025](0025-notifications.md) | Notifications: in-app feed and Web Push with Web Crypto | Accepted | EPIC-NOTIF |
| [0026](0026-messages.md) | Messages: chats and group chats between alumni and the school | Accepted | DEC-18 |
| [0027](0027-pages-on-device.md) | Last-seen pages kept on the phone, so the app reopens at once | Proposed | DEC-19 |
