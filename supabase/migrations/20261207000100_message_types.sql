-- Messages (EPIC-MSG, ADR 0026), part 1 of 2: the notification types, in their own migration because a new enum
-- value can't be used in the transaction that adds it.
alter type public.notification_type add value if not exists 'message_received';
alter type public.notification_type add value if not exists 'message_request';
alter type public.notification_type add value if not exists 'message_report';
