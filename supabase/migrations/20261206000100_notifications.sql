-- Notifications (EPIC-NOTIF, ADR 0025): an in-app list per person and school, and Web Push to their devices.
-- Notifications are written in the same transaction as the business event:
--   * the event and post emails already queued in email_outbox are mirrored by a trigger (same recipients, same
--     timing, a queued reminder that is withdrawn takes its notification with it);
--   * the three without an email (an event to review, sign-ups to review, answers to an organizer's event) come
--     from triggers on their own tables.
-- Titles name the thing, never another person (Law 25: lock screens are public, text crosses a push service).

create type public.notification_type as enum (
  'event_published', 'event_changed', 'event_cancelled', 'event_reminder', 'event_reviewed', 'event_rsvp',
  'post_published', 'event_pending', 'access_received'
);
create type public.push_status as enum ('queued', 'sending', 'sent', 'failed');

create table public.notifications (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  type public.notification_type not null,
  subject_id uuid,
  title text not null check (length(title) between 1 and 200),
  body text not null default '' check (length(body) <= 300),
  -- A path on the school's own address, never another site.
  link text not null check (link ~ '^/[A-Za-z0-9]' and length(link) <= 300),
  -- Grouped notifications (answers to an event, sign-ups to review) count instead of repeating.
  count int not null default 1 check (count >= 1),
  -- A reminder is written when it is queued and shows from its due time.
  visible_at timestamptz not null default now(),
  read_at timestamptz,
  -- The email this notification mirrors, if any: a queued email that is withdrawn takes it along.
  email_outbox_id uuid unique,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index notifications_inbox_idx on public.notifications (user_id, institution_id, visible_at desc);
create index notifications_subject_idx on public.notifications (subject_id);
create trigger touch_notifications before update on public.notifications
  for each row execute function public.touch_updated_at();

create table public.notification_preferences (
  user_id uuid not null references auth.users (id) on delete cascade,
  institution_id uuid not null references public.institutions (id) on delete cascade,
  type public.notification_type not null,
  push boolean not null,
  updated_at timestamptz not null default now(),
  primary key (user_id, institution_id, type)
);

create table public.push_subscriptions (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  endpoint text not null unique check (endpoint ~ '^https://' and length(endpoint) <= 1000),
  p256dh text not null check (length(p256dh) between 80 and 100),
  auth text not null check (length(auth) between 16 and 30),
  label text not null default '' check (length(label) <= 80),
  failures int not null default 0,
  last_success_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index push_subscriptions_user_idx on public.push_subscriptions (user_id, institution_id);
create trigger touch_push_subscriptions before update on public.push_subscriptions
  for each row execute function public.touch_updated_at();

create table public.push_outbox (
  id uuid primary key default gen_random_uuid(),
  notification_id uuid not null references public.notifications (id) on delete cascade,
  subscription_id uuid not null references public.push_subscriptions (id) on delete cascade,
  status public.push_status not null default 'queued',
  attempts int not null default 0,
  next_attempt_at timestamptz not null default now(),
  last_status int,
  last_error text,
  sent_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index push_outbox_queue_idx on public.push_outbox (status, next_attempt_at);
create index push_outbox_notification_idx on public.push_outbox (notification_id);
create trigger touch_push_outbox before update on public.push_outbox
  for each row execute function public.touch_updated_at();

-- Who reads what: a person reads their own visible notifications and the labels of their own devices. Every write
-- goes through the functions below; the push outbox and the subscription keys are for the server only.
alter table public.notifications enable row level security;
alter table public.notification_preferences enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.push_outbox enable row level security;

create policy notifications_own on public.notifications for select to authenticated
  using (user_id = auth.uid() and visible_at <= now());
create policy notification_preferences_own on public.notification_preferences for select to authenticated
  using (user_id = auth.uid());
create policy push_subscriptions_own on public.push_subscriptions for select to authenticated
  using (user_id = auth.uid());

revoke all on public.notifications, public.notification_preferences, public.push_subscriptions, public.push_outbox
  from anon, authenticated;
grant select on public.notifications, public.notification_preferences to authenticated;
-- Never the endpoint or the keys: once saved, they only leave the database towards the push service.
grant select (id, institution_id, user_id, label, last_success_at, created_at) on public.push_subscriptions
  to authenticated;

-- Defaults and wording -------------------------------------------------------------------------------------------

-- Push defaults confirmed with ADR 0025 (2026-12-06). In-app notifications are always on.
create function public.notification_push_default(p_type public.notification_type) returns boolean
language sql immutable security definer set search_path = '' as $$
  select p_type not in ('event_rsvp', 'post_published');
$$;

create function public.notification_locale(p_inst uuid, p_user uuid) returns public.locale
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select locale from public.user_preferences where user_id = p_user),
    (select default_locale from public.institutions where id = p_inst),
    'en'
  );
$$;

-- Title and text of a notification in the reader's language. p_name is the event or post title; p_extra tells an
-- approved event from one sent back ('approved' / 'rejected').
create function public.notification_text(
  p_type public.notification_type, p_locale public.locale, p_name text, p_count int default 1, p_extra text default null
) returns table (title text, body text)
language sql immutable security definer set search_path = '' as $$
  select left(t.title, 200), t.body from (
    select
      case p_type
        when 'event_published' then (case p_locale when 'fr' then 'Nouvel événement : ' else 'New event: ' end) || p_name
        when 'event_changed' then (case p_locale when 'fr' then 'Événement modifié : ' else 'Event updated: ' end) || p_name
        when 'event_cancelled' then (case p_locale when 'fr' then 'Événement annulé : ' else 'Event cancelled: ' end) || p_name
        when 'event_reminder' then (case p_locale when 'fr' then 'Bientôt : ' else 'Coming up: ' end) || p_name
        when 'event_reviewed' then case
          when p_extra = 'rejected' then (case p_locale when 'fr' then 'Votre événement doit être modifié : ' else 'Your event needs changes: ' end) || p_name
          else (case p_locale when 'fr' then 'Votre événement est publié : ' else 'Your event is published: ' end) || p_name
        end
        when 'event_rsvp' then (case p_locale when 'fr' then 'Nouvelles réponses : ' else 'New answers: ' end) || p_name
        when 'post_published' then p_name
        when 'event_pending' then (case p_locale when 'fr' then 'Événement à approuver : ' else 'Event to review: ' end) || p_name
        when 'access_received' then case
          when p_count > 1 then p_count || (case p_locale when 'fr' then ' inscriptions à examiner' else ' sign-ups to review' end)
          else case p_locale when 'fr' then 'Nouvelle inscription à examiner' else 'New sign-up to review' end
        end
      end as title,
      case p_type
        when 'event_published' then case p_locale when 'fr' then 'Ouvrez-le pour voir les détails et répondre.' else 'Open it to see the details and answer.' end
        when 'event_changed' then case p_locale when 'fr' then 'La date, l’heure ou le lieu a changé.' else 'The date, time or place changed.' end
        when 'event_cancelled' then case p_locale when 'fr' then 'Les organisateurs l’ont annulé.' else 'The organizers cancelled it.' end
        when 'event_reminder' then case p_locale when 'fr' then 'Votre événement a lieu dans deux jours.' else 'Your event is in two days.' end
        when 'event_reviewed' then case
          when p_extra = 'rejected' then case p_locale when 'fr' then 'Ouvrez-le pour lire la note de l’école.' else 'Open it to read the school’s note.' end
          else case p_locale when 'fr' then 'Les anciens de son public peuvent maintenant le voir.' else 'Alumni in its audience can see it now.' end
        end
        when 'event_rsvp' then case
          when p_count > 1 then p_count || (case p_locale when 'fr' then ' nouvelles réponses' else ' new answers' end)
          else case p_locale when 'fr' then '1 nouvelle réponse' else '1 new answer' end
        end
        when 'post_published' then case p_locale when 'fr' then 'Nouvelle publication de l’école.' else 'New post from the school.' end
        when 'event_pending' then case p_locale when 'fr' then 'Un ancien l’a soumis pour approbation.' else 'An alumnus submitted it for approval.' end
        when 'access_received' then case p_locale when 'fr' then 'Ouvrez la liste des approbations.' else 'Open the approvals list.' end
      end as body
  ) t;
$$;

-- Queuing push ---------------------------------------------------------------------------------------------------

-- One push per device of the recipient at this school, if they want this type pushed. Replaces any push of this
-- notification not sent yet (a grouped notification that grew).
create function public.queue_push(p_notification uuid) returns int
language plpgsql security definer set search_path = '' as $$
declare
  n public.notifications;
  v_n int;
begin
  select * into n from public.notifications where id = p_notification;
  if not found then
    return 0;
  end if;
  delete from public.push_outbox where notification_id = n.id and status = 'queued';
  if not coalesce(
    (select push from public.notification_preferences
     where user_id = n.user_id and institution_id = n.institution_id and type = n.type),
    public.notification_push_default(n.type)
  ) then
    return 0;
  end if;
  insert into public.push_outbox (notification_id, subscription_id, next_attempt_at)
  select n.id, s.id, n.visible_at from public.push_subscriptions s
  where s.user_id = n.user_id and s.institution_id = n.institution_id;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Writes one notification and queues its push. The single entry point of every notification.
create function public.notify(
  p_inst uuid, p_user uuid, p_type public.notification_type, p_subject uuid, p_link text,
  p_name text, p_extra text default null, p_visible_at timestamptz default null, p_email uuid default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_text record;
  v_id uuid;
begin
  if p_user is null then
    return null;
  end if;
  select * into v_text
  from public.notification_text(p_type, public.notification_locale(p_inst, p_user), p_name, 1, p_extra);
  insert into public.notifications
    (institution_id, user_id, type, subject_id, title, body, link, visible_at, email_outbox_id)
  values (p_inst, p_user, p_type, p_subject, v_text.title, v_text.body, p_link,
          coalesce(p_visible_at, now()), p_email)
  on conflict (email_outbox_id) do nothing
  returning id into v_id;
  if v_id is not null then
    perform public.queue_push(v_id);
  end if;
  return v_id;
end $$;

-- Grouped: adds one to the person's unread notification of this type and subject, or starts one.
-- p_count, when given, is the count to show (sign-ups: how many are waiting right now).
create function public.notify_grouped(
  p_inst uuid, p_user uuid, p_type public.notification_type, p_subject uuid, p_link text, p_name text,
  p_count int default null
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  n public.notifications;
  v_count int;
  v_text record;
begin
  select * into n from public.notifications
  where user_id = p_user and institution_id = p_inst and type = p_type
    and subject_id is not distinct from p_subject and read_at is null
  order by created_at desc limit 1
  for update;
  v_count := coalesce(p_count, coalesce(n.count, 0) + 1);
  select * into v_text
  from public.notification_text(p_type, public.notification_locale(p_inst, p_user), p_name, v_count);
  if n.id is null then
    insert into public.notifications (institution_id, user_id, type, subject_id, title, body, link, count)
    values (p_inst, p_user, p_type, p_subject, v_text.title, v_text.body, p_link, v_count)
    returning * into n;
  else
    update public.notifications
    set title = v_text.title, body = v_text.body, count = v_count, visible_at = now()
    where id = n.id
    returning * into n;
  end if;
  perform public.queue_push(n.id);
  return n.id;
end $$;

-- Mirroring the emails -------------------------------------------------------------------------------------------

create function public.notification_from_email() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_type public.notification_type;
  v_name text;
  v_link text;
  v_extra text;
begin
  if new.to_user_id is null or new.institution_id is null or new.subject_id is null then
    return null;
  end if;
  case new.template_key
    when 'event_published', 'event_changed', 'event_cancelled', 'event_reminder' then
      v_type := new.template_key::public.notification_type;
    when 'event_approved' then v_type := 'event_reviewed'; v_extra := 'approved';
    when 'event_rejected' then v_type := 'event_reviewed'; v_extra := 'rejected';
    when 'post_published' then v_type := 'post_published';
    else return null;
  end case;
  if v_type = 'post_published' then
    select title into v_name from public.school_posts where id = new.subject_id;
    v_link := '/posts/' || new.subject_id;
  else
    select title into v_name from public.events where id = new.subject_id;
    v_link := '/posts/events/' || new.subject_id;
  end if;
  if v_name is null then
    return null;
  end if;
  perform public.notify(new.institution_id, new.to_user_id, v_type, new.subject_id, v_link, v_name, v_extra,
    greatest(new.next_attempt_at, now()), new.id);
  return null;
end $$;

create trigger email_outbox_notify after insert on public.email_outbox
  for each row execute function public.notification_from_email();

-- A reminder's due time is set right after its email is queued, and moves when the event moves: follow it while
-- the notification is not showing yet.
create function public.notification_follow_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  update public.notifications set visible_at = greatest(new.next_attempt_at, now())
  -- >= : the reminder's email is queued and then dated in the same transaction, where now() does not move.
  where email_outbox_id = new.id and visible_at >= now();
  update public.push_outbox o set next_attempt_at = greatest(new.next_attempt_at, now())
  from public.notifications n
  where n.email_outbox_id = new.id and o.notification_id = n.id and o.status = 'queued' and o.attempts = 0;
  return null;
end $$;

create trigger email_outbox_notify_due after update of next_attempt_at on public.email_outbox
  for each row when (new.template_key = 'event_reminder' and new.status = 'queued')
  execute function public.notification_follow_email();

-- A queued email that is withdrawn (an answer withdrawn, an event cancelled or deleted) takes its notification
-- along if it is not showing yet.
create function public.notification_drop_email() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.notifications where email_outbox_id = old.id and visible_at > now();
  return null;
end $$;

create trigger email_outbox_notify_drop after delete on public.email_outbox
  for each row when (old.status = 'queued')
  execute function public.notification_drop_email();

-- Notifications without an email ---------------------------------------------------------------------------------

-- Active members of the school who hold a permission.
create function public.holders_of(p_inst uuid, p_perm text) returns setof uuid
language sql stable security definer set search_path = '' as $$
  select distinct m.user_id from public.institution_memberships m
  join public.role_permissions rp on rp.role = m.role and rp.permission = p_perm
  where m.institution_id = p_inst and m.status = 'active';
$$;

-- An alumnus submitted an event for review: tell the school admins.
create function public.notify_event_pending() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  r record;
begin
  for r in select user_id from public.holders_of(new.institution_id, 'events.manage') as h (user_id)
           where user_id is distinct from new.updated_by loop
    perform public.notify(new.institution_id, r.user_id, 'event_pending', new.id,
      '/admin/posts/events/' || new.id || '/review', new.title);
  end loop;
  return null;
end $$;

create trigger events_notify_pending after update of status on public.events
  for each row when (new.status = 'pending' and old.status is distinct from 'pending')
  execute function public.notify_event_pending();

-- Someone asked to join, or answered a request for more information: tell the people who decide, with the number
-- waiting right now. Never who asked.
create function public.notify_access_received() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_waiting int;
  r record;
begin
  select count(*) into v_waiting from public.access_requests
  where institution_id = new.institution_id and status = 'pending';
  for r in select user_id from public.holders_of(new.institution_id, 'requests.decide') as h (user_id) loop
    perform public.notify_grouped(new.institution_id, r.user_id, 'access_received', null, '/admin/approvals', '',
      greatest(v_waiting, 1));
  end loop;
  return null;
end $$;

create trigger access_requests_notify after insert on public.access_requests
  for each row when (new.status = 'pending')
  execute function public.notify_access_received();
create trigger access_requests_notify_again after update of status on public.access_requests
  for each row when (new.status = 'pending' and old.status is distinct from 'pending')
  execute function public.notify_access_received();

-- Someone answered an event: tell its other organizers, grouped per event.
create function public.notify_event_rsvp() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_title text;
  r record;
begin
  select title into v_title from public.events where id = new.event_id;
  for r in select user_id from public.event_organizers where event_id = new.event_id and user_id <> new.user_id loop
    perform public.notify_grouped(new.institution_id, r.user_id, 'event_rsvp', new.event_id,
      '/posts/events/' || new.event_id, v_title);
  end loop;
  return null;
end $$;

create trigger event_rsvps_notify after insert on public.event_rsvps
  for each row execute function public.notify_event_rsvp();
create trigger event_rsvps_notify_change after update of answer on public.event_rsvps
  for each row when (new.answer is distinct from old.answer)
  execute function public.notify_event_rsvp();

-- Leaving the school: no more notifications or pushes there.
create function public.drop_notifications_on_leave() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.notifications where institution_id = old.institution_id and user_id = old.user_id;
  delete from public.push_subscriptions where institution_id = old.institution_id and user_id = old.user_id;
  delete from public.notification_preferences where institution_id = old.institution_id and user_id = old.user_id;
  return null;
end $$;

create trigger memberships_drop_notifications after update of status on public.institution_memberships
  for each row when (old.status = 'active' and new.status <> 'active')
  execute function public.drop_notifications_on_leave();
create trigger memberships_drop_notifications_delete after delete on public.institution_memberships
  for each row execute function public.drop_notifications_on_leave();

-- What a person calls ---------------------------------------------------------------------------------------------

create function public.unread_notification_count(p_inst uuid) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.notifications
  where institution_id = p_inst and user_id = auth.uid() and read_at is null and visible_at <= now();
$$;

-- Marks the given notifications read, or all of them.
create function public.mark_notifications_read(p_inst uuid, p_ids uuid[] default null) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_n int;
begin
  update public.notifications set read_at = now()
  where institution_id = p_inst and user_id = auth.uid() and read_at is null and visible_at <= now()
    and (p_ids is null or id = any (p_ids));
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- A type's push switch for the caller at this school.
create function public.set_notification_push(p_inst uuid, p_type public.notification_type, p_push boolean)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member(p_inst) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.notification_preferences (user_id, institution_id, type, push)
  values (auth.uid(), p_inst, p_type, p_push)
  on conflict (user_id, institution_id, type) do update set push = excluded.push, updated_at = now();
end $$;

-- The caller's push switches, defaults filled in.
create function public.my_notification_settings(p_inst uuid)
returns table (type public.notification_type, push boolean)
language sql stable security definer set search_path = '' as $$
  select t.type, coalesce(p.push, public.notification_push_default(t.type))
  from unnest(enum_range(null::public.notification_type)) as t (type)
  left join public.notification_preferences p
    on p.user_id = auth.uid() and p.institution_id = p_inst and p.type = t.type
  where public.is_member(p_inst);
$$;

-- Saves this device for the caller. A device that belonged to someone else (a shared or handed-down phone)
-- moves to the caller: only the person signed in on it gets its notifications.
create function public.save_push_subscription(
  p_inst uuid, p_endpoint text, p_p256dh text, p_auth text, p_label text default ''
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
begin
  if not public.is_member(p_inst) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.push_subscriptions (institution_id, user_id, endpoint, p256dh, auth, label)
  values (p_inst, auth.uid(), p_endpoint, p_p256dh, p_auth, left(coalesce(p_label, ''), 80))
  on conflict (endpoint) do update
    set institution_id = excluded.institution_id, user_id = excluded.user_id, p256dh = excluded.p256dh,
        auth = excluded.auth, label = excluded.label, failures = 0
  returning id into v_id;
  return v_id;
end $$;

-- Forgets a device: at sign-out (by its endpoint) or from the settings page (by its id). Only the caller's own.
create function public.remove_push_subscription(p_endpoint text default null, p_id uuid default null)
returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_n int;
begin
  delete from public.push_subscriptions
  where user_id = auth.uid() and (endpoint = p_endpoint or id = p_id);
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- The server -----------------------------------------------------------------------------------------------------

-- Claims pushes that are due, with what the sender needs. Same rules as claim_email_outbox.
create function public.claim_push_outbox(p_subject uuid default null, p_limit int default 20)
returns table (
  id uuid, attempts int, notification_id uuid, subscription_id uuid, endpoint text, p256dh text, auth text,
  type public.notification_type, title text, body text, link text, institution_id uuid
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
         n.type, n.title, n.body, n.link, n.institution_id
  from claimed c
  join public.push_subscriptions s on s.id = c.subscription_id
  join public.notifications n on n.id = c.notification_id;
end $$;

-- Records what the push service said. 404 or 410: the browser dropped the subscription, forget it. Five failures
-- in a row: forget it too.
create function public.finish_push(
  p_id uuid, p_ok boolean, p_status int default null, p_error text default null, p_retry_at timestamptz default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_sub uuid;
begin
  select subscription_id into v_sub from public.push_outbox where id = p_id;
  if v_sub is null then
    return;
  end if;
  if p_ok then
    update public.push_outbox set status = 'sent', sent_at = now(), last_status = p_status, last_error = null
    where id = p_id;
    update public.push_subscriptions set failures = 0, last_success_at = now() where id = v_sub;
  elsif p_status in (404, 410) then
    delete from public.push_subscriptions where id = v_sub;
  else
    update public.push_outbox
    set status = case when p_retry_at is null then 'failed' else 'queued' end::public.push_status,
        next_attempt_at = coalesce(p_retry_at, next_attempt_at), last_status = p_status,
        last_error = left(p_error, 300)
    where id = p_id;
    update public.push_subscriptions set failures = failures + 1 where id = v_sub;
    delete from public.push_subscriptions where id = v_sub and failures >= 5;
  end if;
end $$;

-- Retention (ADR 0025): notifications 90 days, push rows 30 days.
create function public.purge_notifications() returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_n int;
begin
  delete from public.push_outbox where created_at < now() - interval '30 days';
  delete from public.notifications where created_at < now() - interval '90 days';
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Grants ---------------------------------------------------------------------------------------------------------

revoke execute on function
  public.notification_push_default(public.notification_type),
  public.notification_locale(uuid, uuid),
  public.notification_text(public.notification_type, public.locale, text, int, text),
  public.queue_push(uuid),
  public.notify(uuid, uuid, public.notification_type, uuid, text, text, text, timestamptz, uuid),
  public.notify_grouped(uuid, uuid, public.notification_type, uuid, text, text, int),
  public.notification_from_email(),
  public.notification_follow_email(),
  public.notification_drop_email(),
  public.holders_of(uuid, text),
  public.notify_event_pending(),
  public.notify_access_received(),
  public.notify_event_rsvp(),
  public.drop_notifications_on_leave(),
  public.claim_push_outbox(uuid, int),
  public.finish_push(uuid, boolean, int, text, timestamptz),
  public.purge_notifications()
from public, anon, authenticated;

grant execute on function
  public.claim_push_outbox(uuid, int),
  public.finish_push(uuid, boolean, int, text, timestamptz),
  public.purge_notifications()
to service_role;

revoke execute on function
  public.unread_notification_count(uuid),
  public.mark_notifications_read(uuid, uuid[]),
  public.set_notification_push(uuid, public.notification_type, boolean),
  public.my_notification_settings(uuid),
  public.save_push_subscription(uuid, text, text, text, text),
  public.remove_push_subscription(text, uuid)
from public, anon;
grant execute on function
  public.unread_notification_count(uuid),
  public.mark_notifications_read(uuid, uuid[]),
  public.set_notification_push(uuid, public.notification_type, boolean),
  public.my_notification_settings(uuid),
  public.save_push_subscription(uuid, text, text, text, text),
  public.remove_push_subscription(text, uuid)
to authenticated;
