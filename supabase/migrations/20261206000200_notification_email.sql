-- ADR 0025 amendment (2026-12-06): per type, people choose whether a notification also comes by email, next to the
-- push switch; and each such email can be stopped from the email itself (one tap, no sign-in).
--
-- Enforced when an email is due, not when it is queued: a queued reminder keeps following its event and its
-- notification, and a switch turned off after queuing still stops the email. Account and access emails are not
-- notification types and always go out. The bell records everything whatever the switches say.

alter type public.email_status add value if not exists 'opted_out';

alter table public.notification_preferences
  alter column push drop not null,
  add column email boolean;
comment on column public.notification_preferences.push is 'Null: the type''s default (notification_push_default).';
comment on column public.notification_preferences.email is 'Null: on (every type that has an email defaults to on).';

-- Types and emails -----------------------------------------------------------------------------------------------

-- The notification type an email belongs to; null for account and access emails, which always go out.
create function public.notification_type_of_email(p_template text) returns public.notification_type
language sql stable security definer set search_path = '' as $$
  select case
    when p_template in ('event_published', 'event_changed', 'event_cancelled', 'event_reminder', 'post_published')
      then p_template::public.notification_type
    when p_template in ('event_approved', 'event_rejected') then 'event_reviewed'::public.notification_type
  end;
$$;

-- Whether a type ever comes by email (the staff types don't).
create function public.notification_has_email(p_type public.notification_type) returns boolean
language sql immutable security definer set search_path = '' as $$
  select p_type in ('event_published', 'event_changed', 'event_cancelled', 'event_reminder', 'event_reviewed',
                    'post_published');
$$;

-- This person's email switch for a type at a school: theirs, or on.
create function public.wants_notification_email(p_inst uuid, p_user uuid, p_type public.notification_type)
returns boolean
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select email from public.notification_preferences
     where user_id = p_user and institution_id = p_inst and type = p_type),
    true
  );
$$;

-- The sender: an email whose person turned its type off is marked opted_out when due, never sent.
create or replace function public.claim_email_outbox(p_keys text[], p_subject uuid default null, p_limit int default 20)
returns setof public.email_outbox
language plpgsql security definer set search_path = '' as $$
begin
  update public.email_outbox
  set status = 'failed', last_error = coalesce(last_error, 'worker stopped while sending')
  where status = 'sending' and updated_at < now() - interval '10 minutes' and attempts >= 5;

  update public.email_outbox o
  set status = 'opted_out', last_error = null
  where o.status = 'queued' and o.next_attempt_at <= now()
    and o.template_key = any (p_keys)
    and (p_subject is null or o.subject_id = p_subject)
    and o.to_user_id is not null and o.institution_id is not null
    and public.notification_type_of_email(o.template_key) is not null
    and not public.wants_notification_email(o.institution_id, o.to_user_id,
                                            public.notification_type_of_email(o.template_key));

  return query
  update public.email_outbox o
  set status = 'sending', attempts = o.attempts + 1
  where o.id in (
    select q.id from public.email_outbox q
    where ((q.status = 'queued' and q.next_attempt_at <= now())
           or (q.status = 'sending' and q.updated_at < now() - interval '10 minutes'))
      and q.template_key = any (p_keys)
      and (p_subject is null or q.subject_id = p_subject)
    order by q.next_attempt_at
    limit least(greatest(coalesce(p_limit, 20), 1), 100)
    for update skip locked
  )
  returning o.*;
end $$;

-- The person's switches ----------------------------------------------------------------------------------------

-- A type's email switch for the caller at this school.
create function public.set_notification_email(p_inst uuid, p_type public.notification_type, p_email boolean)
returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_member(p_inst) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not public.notification_has_email(p_type) then
    raise exception 'this type has no email' using errcode = '22023';
  end if;
  insert into public.notification_preferences (user_id, institution_id, type, email)
  values (auth.uid(), p_inst, p_type, p_email)
  on conflict (user_id, institution_id, type) do update set email = excluded.email, updated_at = now();
end $$;

-- The caller's switches, defaults filled in; email is null for a type that has no email.
drop function public.my_notification_settings(uuid);
create function public.my_notification_settings(p_inst uuid)
returns table (type public.notification_type, push boolean, email boolean)
language sql stable security definer set search_path = '' as $$
  select t.type,
         coalesce(p.push, public.notification_push_default(t.type)),
         case when public.notification_has_email(t.type) then coalesce(p.email, true) end
  from unnest(enum_range(null::public.notification_type)) as t (type)
  left join public.notification_preferences p
    on p.user_id = auth.uid() and p.institution_id = p_inst and p.type = t.type
  where public.is_member(p_inst);
$$;

-- Stopping emails from the email itself --------------------------------------------------------------------------

-- One random token per person and school, put in the "Stop these emails" link. A token, not a signature: no new
-- secret to keep. Holding it can only turn that person's emails off, never on, and shows nothing about them.
create table public.notification_email_tokens (
  token uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users (id) on delete cascade,
  institution_id uuid not null references public.institutions (id) on delete cascade,
  created_at timestamptz not null default now(),
  unique (user_id, institution_id)
);
alter table public.notification_email_tokens enable row level security;
revoke all on public.notification_email_tokens from public, anon, authenticated;

-- The sender: this person's token at this school, made the first time.
create function public.notification_email_token(p_inst uuid, p_user uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_token uuid;
begin
  insert into public.notification_email_tokens (user_id, institution_id) values (p_user, p_inst)
  on conflict (user_id, institution_id) do nothing;
  select token into v_token from public.notification_email_tokens
  where user_id = p_user and institution_id = p_inst;
  return v_token;
end $$;

-- The unsubscribe page: the school the token belongs to, and whether that type's email is still on. No row for an
-- unknown token or a type without email.
create function public.notification_email_link(p_token uuid, p_type public.notification_type)
returns table (institution_id uuid, email boolean)
language sql stable security definer set search_path = '' as $$
  select k.institution_id, public.wants_notification_email(k.institution_id, k.user_id, p_type)
  from public.notification_email_tokens k
  where k.token = p_token and public.notification_has_email(p_type);
$$;

-- "Stop these emails": turns the type's email off for the token's person. False for an unknown token or a type
-- without email.
create function public.stop_notification_email(p_token uuid, p_type public.notification_type) returns boolean
language plpgsql security definer set search_path = '' as $$
declare
  k public.notification_email_tokens;
begin
  select * into k from public.notification_email_tokens where token = p_token;
  if not found or not public.notification_has_email(p_type) then
    return false;
  end if;
  insert into public.notification_preferences (user_id, institution_id, type, email)
  values (k.user_id, k.institution_id, p_type, false)
  on conflict (user_id, institution_id, type) do update set email = false, updated_at = now();
  return true;
end $$;

-- Grants -----------------------------------------------------------------------------------------------------------

revoke execute on function
  public.notification_type_of_email(text),
  public.notification_has_email(public.notification_type),
  public.wants_notification_email(uuid, uuid, public.notification_type),
  public.set_notification_email(uuid, public.notification_type, boolean),
  public.my_notification_settings(uuid),
  public.notification_email_token(uuid, uuid),
  public.notification_email_link(uuid, public.notification_type),
  public.stop_notification_email(uuid, public.notification_type)
from public, anon;
revoke execute on function
  public.notification_type_of_email(text),
  public.notification_has_email(public.notification_type),
  public.wants_notification_email(uuid, uuid, public.notification_type),
  public.notification_email_token(uuid, uuid),
  public.notification_email_link(uuid, public.notification_type),
  public.stop_notification_email(uuid, public.notification_type)
from authenticated;
grant execute on function
  public.set_notification_email(uuid, public.notification_type, boolean),
  public.my_notification_settings(uuid)
to authenticated;
grant execute on function
  public.notification_email_token(uuid, uuid),
  public.notification_email_link(uuid, public.notification_type),
  public.stop_notification_email(uuid, public.notification_type)
to service_role;
