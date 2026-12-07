-- Message notifications read better on a lock screen (ADR 0025, ADR 0026).
-- 1. Wording. iOS already adds "from <app name>" under a web push title, so the title no longer names the school:
--    it is "New message", and the text says who it is from or where it was posted. No count: a push goes out on
--    every message and replaces the one on screen, and a number going up on each one read as noise. The unread
--    count lives on the app icon instead (2). Still no person's name and never the message itself. Rows already
--    sent keep their text.
-- 2. Badge. Each push carries the recipient's unread count at that school (unread notifications, one per unread
--    conversation for messages), which the service worker puts on the app icon.

create or replace function public.message_notification_text(
  p_type public.notification_type, p_locale public.locale, p_where text, p_name text, p_count int
) returns table (title text, body text)
language sql immutable security definer set search_path = '' as $$
  select
    left(case
      when p_type = 'message_report' then
        case p_locale when 'fr' then 'Message signalé' else 'Message reported' end
      when p_type = 'message_request' then
        case p_locale when 'fr' then 'Nouvelle demande de message' else 'New message request' end
      when p_where = 'to_school' then
        case p_locale when 'fr' then 'Nouveau message à l’école' else 'New message to the school' end
      else case p_locale when 'fr' then 'Nouveau message' else 'New message' end
    end, 200),
    left(case
      when p_type = 'message_report' then
        case p_locale when 'fr' then 'Ouvrez la liste des signalements.' else 'Open the reports list.' end
      when p_where = 'from_school' then
        case p_locale when 'fr' then 'Du bureau des anciens' else 'From the alumni office' end
      when p_where = 'staff_group' then
        (case p_locale when 'fr' then 'Dans ' else 'In ' end) || p_name
      when p_where = 'group' then
        case p_locale when 'fr' then 'Dans un groupe' else 'In a group' end
      else case p_locale when 'fr' then 'D’un ancien' else 'From an alumnus' end
    end, 200);
$$;

drop function public.claim_push_outbox(uuid, int);

create function public.claim_push_outbox(p_subject uuid default null, p_limit int default 20)
returns table (
  id uuid, attempts int, notification_id uuid, subscription_id uuid, endpoint text, p256dh text, auth text,
  type public.notification_type, title text, body text, link text, institution_id uuid, badge int
)
language plpgsql security definer set search_path = '' as $$
#variable_conflict use_column
begin
  update public.push_outbox
  set status = 'failed', last_error = coalesce(last_error, 'worker stopped while sending')
  where status = 'sending' and updated_at < now() - interval '10 minutes' and attempts >= 5;

  return query
  with claimed as (
    update public.push_outbox o
    set status = 'sending', attempts = o.attempts + 1
    where o.id in (
      select q.id from public.push_outbox q
      join public.notifications n on n.id = q.notification_id
      where ((q.status = 'queued' and q.next_attempt_at <= now())
             or (q.status = 'sending' and q.updated_at < now() - interval '10 minutes'))
        and (p_subject is null or n.subject_id = p_subject)
      order by q.next_attempt_at
      limit least(greatest(coalesce(p_limit, 20), 1), 100)
      for update of q skip locked
    )
    returning o.*
  )
  select c.id, c.attempts, c.notification_id, c.subscription_id, s.endpoint, s.p256dh, s.auth,
         n.type, n.title, n.body, n.link, n.institution_id,
         (select count(*)::int from public.notifications u
          where u.user_id = n.user_id and u.institution_id = n.institution_id
            and u.read_at is null and u.visible_at <= now())
  from claimed c
  join public.push_subscriptions s on s.id = c.subscription_id
  join public.notifications n on n.id = c.notification_id;
end $$;

revoke execute on function public.claim_push_outbox(uuid, int) from public, anon, authenticated;
grant execute on function public.claim_push_outbox(uuid, int) to service_role;
