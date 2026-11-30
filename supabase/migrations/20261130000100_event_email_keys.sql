-- EVT-06: the template keys for event emails. A new enum value can't be used in the transaction that adds it, so the
-- templates and the functions that queue them are in the next migration (as 20261124000200 did for posts).
alter type public.email_template_key add value if not exists 'event_published';
alter type public.email_template_key add value if not exists 'event_approved';
alter type public.email_template_key add value if not exists 'event_rejected';
alter type public.email_template_key add value if not exists 'event_rsvp';
alter type public.email_template_key add value if not exists 'event_reminder';
alter type public.email_template_key add value if not exists 'event_changed';
alter type public.email_template_key add value if not exists 'event_cancelled';
