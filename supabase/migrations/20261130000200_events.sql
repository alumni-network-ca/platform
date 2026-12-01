-- Events and reunions (EPIC-EVT, EVT-01..EVT-07; ADR 0023, design docs/design/reunions.md).
-- 1. events, event_organizers, event_invites, event_rsvps: scoped to the school like every other table.
-- 2. Read: visible_event_ids() decides who sees an event (school admins: all; organizers: theirs; everyone else with
--    events.read: published or cancelled events whose audience includes them). Organizers, invites and answers are
--    read through their event, or through the security definer functions below (names only where visible).
-- 3. Write: only through the RPCs below, which check permission or organizer rights and write the audit log.
-- 4. Email (EVT-06): seven templates through the outbox. Reminders are queued with their send time when someone
--    answers, so no job is needed.

create type public.event_kind as enum ('reunion', 'other');
create type public.event_status as enum ('draft', 'pending', 'published', 'rejected', 'cancelled');
create type public.event_audience as enum ('school', 'years', 'invite');
create type public.rsvp_answer as enum ('going', 'maybe', 'declined');

-- The same https rule as school_posts.external_url, as a function so three columns share it.
create function public.is_event_url(p text) returns boolean
language sql immutable security definer set search_path = '' as $$
  select p is null or (
    length(p) <= 2000
    and p ~ '^https://[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?(\.[A-Za-z0-9]([A-Za-z0-9-]*[A-Za-z0-9])?)+(:[0-9]{1,5})?([/?#][^[:space:]<>"]*)?$'
  );
$$;

create table public.events (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions (id) on delete cascade,
  kind public.event_kind not null,
  title text not null check (length(trim(title)) between 1 and 160),
  description text not null default '' check (length(description) <= 2000),
  starts_at timestamptz not null,
  ends_at timestamptz not null,
  place_name text check (place_name is null or length(place_name) <= 120),
  place_address text check (place_address is null or length(place_address) <= 240),
  online_url text check (public.is_event_url(online_url)),
  ticket_url text check (public.is_event_url(ticket_url)),
  capacity int check (capacity is null or capacity between 1 and 10000),
  audience public.event_audience not null default 'school',
  audience_years int[] not null default '{}',
  status public.event_status not null default 'draft',
  review_reason text check (review_reason is null or length(review_reason) <= 1000),
  reviewed_by uuid references auth.users (id) on delete set null,
  reviewed_at timestamptz,
  submitted_at timestamptz,
  published_at timestamptz,
  -- An alumnus edited the event after it was approved: the admin list says so.
  edited_after_review boolean not null default false,
  cancelled_at timestamptz,
  cancel_message text check (cancel_message is null or length(cancel_message) <= 1000),
  -- Set once the audience emails are queued: an event announces itself at most once.
  notified_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  updated_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (ends_at > starts_at and ends_at <= starts_at + interval '14 days'),
  check (audience <> 'years' or cardinality(audience_years) between 1 and 20),
  check (audience = 'years' or cardinality(audience_years) = 0),
  check (1900 <= all (audience_years) and 2100 >= all (audience_years)),
  check (status <> 'published' or published_at is not null),
  check (status <> 'cancelled' or cancelled_at is not null),
  check (status <> 'rejected' or review_reason is not null)
);
create index events_school_idx on public.events (institution_id, status, starts_at);
create trigger touch_events before update on public.events
  for each row execute function public.touch_updated_at();

create table public.event_organizers (
  event_id uuid not null references public.events (id) on delete cascade,
  institution_id uuid not null references public.institutions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  added_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index event_organizers_user_idx on public.event_organizers (user_id);

create table public.event_invites (
  event_id uuid not null references public.events (id) on delete cascade,
  institution_id uuid not null references public.institutions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (event_id, user_id)
);
create index event_invites_user_idx on public.event_invites (user_id);

create table public.event_rsvps (
  event_id uuid not null references public.events (id) on delete cascade,
  institution_id uuid not null references public.institutions (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  answer public.rsvp_answer not null,
  guests int not null default 0 check (guests between 0 and 5),
  note text check (note is null or length(note) <= 280),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  primary key (event_id, user_id),
  check (answer <> 'declined' or guests = 0)
);
create index event_rsvps_user_idx on public.event_rsvps (user_id);
create trigger touch_event_rsvps before update on public.event_rsvps
  for each row execute function public.touch_updated_at();

insert into public.role_permissions (role, permission) values
  ('school_admin', 'events.manage'), ('school_admin', 'events.read'),
  ('reviewer', 'events.read'),
  ('alumni', 'events.read'), ('alumni', 'events.create');

-- Who sees what ------------------------------------------------------------------------------------------------

-- The caller organizes this event.
create function public.is_event_organizer(p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  -- Organizer rights last only while the person may still plan events there (an active alumnus of an active
  -- school): a suspension or revocation takes effect on the next request (ADR 0005).
  select exists (
    select 1 from public.event_organizers o
    where o.event_id = p_event and o.user_id = auth.uid()
      and public.has_permission(o.institution_id, 'events.create'));
$$;

-- The events the caller organizes, as a set for policies.
create function public.my_organized_event_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select o.event_id from public.event_organizers o
  where o.user_id = auth.uid()
    and o.institution_id in (select public.permitted_institutions('events.create'));
$$;

-- The caller is in the event's audience: an active alumnus of its school whose class or invitation matches.
create function public.in_event_audience(p_event uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.events e
    where e.id = p_event
      and case e.audience
        -- Alumni only: staff read events but are not their audience (ADR 0023).
        when 'school' then exists (
          select 1 from public.institution_memberships m
          where m.institution_id = e.institution_id and m.user_id = auth.uid()
            and m.role = 'alumni' and m.status = 'active')
        when 'years' then exists (
          select 1 from public.alumni_profiles p
          where p.institution_id = e.institution_id and p.user_id = auth.uid() and p.status = 'active'
            and p.grad_year = any (e.audience_years))
        else exists (select 1 from public.event_invites i where i.event_id = e.id and i.user_id = auth.uid())
      end
  );
$$;

-- Every event the caller may read (ADR 0023). A support grant reads published events like an audience member.
create function public.visible_event_ids() returns setof uuid
language sql stable security definer set search_path = '' as $$
  select e.id from public.events e
  where e.institution_id in (select public.permitted_institutions('events.manage'))
  union
  select public.my_organized_event_ids()
  union
  select e.id from public.events e
  where e.status in ('published', 'cancelled')
    and e.institution_id in (select public.permitted_institutions('events.read'))
    and (public.has_active_grant(e.institution_id) or public.in_event_audience(e.id)
         -- Staff read whole-school events too, without being their audience (they can't answer).
         or (e.audience = 'school' and public.is_member(e.institution_id)));
$$;

alter table public.events enable row level security;
create policy events_read on public.events for select to authenticated
  using (id in (select public.visible_event_ids()));
grant select on public.events to authenticated;

-- Organizers are public to whoever sees the event (the page names them); invites only to organizers and admins.
alter table public.event_organizers enable row level security;
create policy event_organizers_read on public.event_organizers for select to authenticated
  using (event_id in (select public.visible_event_ids()));
grant select on public.event_organizers to authenticated;

alter table public.event_invites enable row level security;
create policy event_invites_read on public.event_invites for select to authenticated
  using (
    user_id = (select auth.uid())
    or institution_id in (select public.permitted_institutions('events.manage'))
    or event_id in (select public.my_organized_event_ids())
  );
grant select on public.event_invites to authenticated;

-- Answers: your own, and every answer to events of a school you manage. Organizers read theirs through
-- event_attendees(), which leaves out the names of people whose profile is hidden.
alter table public.event_rsvps enable row level security;
create policy event_rsvps_read on public.event_rsvps for select to authenticated
  using (
    user_id = (select auth.uid())
    or institution_id in (select public.permitted_institutions('events.manage'))
  );
grant select on public.event_rsvps to authenticated;

-- An active alumnus of the school: the only people who can organize, be invited or receive event emails.
create function public.is_active_alumnus(p_inst uuid, p_user uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.institution_memberships m
    join public.alumni_profiles p on p.institution_id = m.institution_id and p.user_id = m.user_id
    where m.institution_id = p_inst and m.user_id = p_user and m.role = 'alumni' and m.status = 'active'
      and p.status = 'active'
  );
$$;

-- Email helpers -------------------------------------------------------------------------------------------------

-- Queues one event email to a person, if they are an active alumnus or staff with an address. Returns 1 or 0.
create function public.queue_event_email(
  p_event public.events, p_key public.email_template_key, p_user uuid, p_at timestamptz default null
) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_email text;
  v_id uuid;
begin
  select u.email into v_email from auth.users u
  join public.institution_memberships m on m.user_id = u.id
  where u.id = p_user and m.institution_id = p_event.institution_id and m.status = 'active' and u.email is not null;
  if v_email is null then
    return 0;
  end if;
  v_id := public.enqueue_email(p_event.institution_id, p_key, p_user, v_email, p_event.id);
  if p_at is not null then
    -- Also on a row that will not be sent (suppressed, no template), so the outbox shows when it was due.
    update public.email_outbox set next_attempt_at = p_at where id = v_id;
  end if;
  return 1;
end $$;

-- One reminder per person and event, two days before it starts; none when it starts sooner than that.
create function public.queue_event_reminder(p_event public.events, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if p_event.starts_at - interval '2 days' <= now() then
    return;
  end if;
  if exists (
    select 1 from public.email_outbox
    where subject_id = p_event.id and template_key = 'event_reminder' and to_user_id = p_user
      and status not in ('failed', 'bounced')
  ) then
    return;
  end if;
  perform public.queue_event_email(p_event, 'event_reminder', p_user, p_event.starts_at - interval '2 days');
end $$;

create function public.drop_event_reminder(p_event uuid, p_user uuid default null) returns void
language sql security definer set search_path = '' as $$
  delete from public.email_outbox
  where subject_id = p_event and template_key = 'event_reminder' and status = 'queued'
    and (p_user is null or to_user_id = p_user);
$$;

-- Emails the organizers (approved, rejected). Returns the number queued.
create function public.queue_organizer_emails(p_event public.events, p_key public.email_template_key) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_n int := 0;
  r record;
begin
  for r in select user_id from public.event_organizers where event_id = p_event.id loop
    v_n := v_n + public.queue_event_email(p_event, p_key, r.user_id);
  end loop;
  return v_n;
end $$;

-- Emails everyone who answered going or maybe (changed, cancelled). Returns the number queued.
create function public.queue_attendee_emails(p_event public.events, p_key public.email_template_key) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_n int := 0;
  r record;
begin
  for r in select user_id from public.event_rsvps where event_id = p_event.id and answer in ('going', 'maybe') loop
    v_n := v_n + public.queue_event_email(p_event, p_key, r.user_id);
  end loop;
  return v_n;
end $$;

-- Announces a published event to its audience, once: active, onboarded alumni in the audience, organizers left out.
create function public.queue_audience_emails(p_event public.events) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_n int := 0;
begin
  if p_event.notified_at is not null then
    return 0;
  end if;
  perform public.enqueue_email(p_event.institution_id, 'event_published', m.user_id, u.email, p_event.id)
  from public.institution_memberships m
  join public.alumni_profiles p
    on p.institution_id = m.institution_id and p.user_id = m.user_id
   and p.status = 'active' and p.onboarding_completed_at is not null
  join auth.users u on u.id = m.user_id
  where m.institution_id = p_event.institution_id and m.role = 'alumni' and m.status = 'active'
    and u.email is not null
    and not exists (select 1 from public.event_organizers o where o.event_id = p_event.id and o.user_id = m.user_id)
    and case p_event.audience
      when 'school' then true
      when 'years' then p.grad_year = any (p_event.audience_years)
      else exists (select 1 from public.event_invites i where i.event_id = p_event.id and i.user_id = m.user_id)
    end;
  get diagnostics v_n = row_count;
  update public.events set notified_at = now() where id = p_event.id;
  return v_n;
end $$;

-- Write paths ----------------------------------------------------------------------------------------------------

-- Loads an event the caller may change (an organizer or a school admin), locked. Raises otherwise.
create function public.event_for_change(p_event uuid) returns public.events
language plpgsql security definer set search_path = '' as $$
declare
  v public.events;
begin
  select * into v from public.events where id = p_event for update;
  if not found or auth.uid() is null
     or not (public.has_permission(v.institution_id, 'events.manage')
             or (public.is_event_organizer(p_event) and public.has_permission(v.institution_id, 'events.create'))) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return v;
end $$;

-- Creates (p_event null) or edits an event. A new event is a draft; submit_event sends it on.
-- p_organizers: the co-organizers (alumni ask for theirs; admins appoint them). The creator stays an organizer
-- when they are an alumnus; an event an admin creates with no organizer is "organized by the school".
-- p_invitees replaces the invite list (invite-only events). Returns the event id.
create function public.save_event(
  p_inst uuid, p_event uuid default null, p_kind public.event_kind default null, p_title text default null,
  p_description text default null, p_starts_at timestamptz default null, p_ends_at timestamptz default null,
  p_place_name text default null, p_place_address text default null, p_online_url text default null,
  p_ticket_url text default null, p_capacity int default null, p_audience public.event_audience default 'school',
  p_years int[] default '{}', p_organizers uuid[] default '{}', p_invitees uuid[] default '{}'
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v public.events;
  v_manager boolean;
  v_kind public.event_kind := p_kind;
  v_id uuid;
  v_my_year int;
  v_years int[] := case when p_audience = 'years' then
    (select coalesce(array_agg(distinct y order by y), '{}') from unnest(coalesce(p_years, '{}')) y) else '{}' end;
  v_user uuid;
  v_material boolean := false;
begin
  if auth.uid() is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  v_manager := public.has_permission(p_inst, 'events.manage');
  if p_event is null then
    if not (v_manager or public.has_permission(p_inst, 'events.create')) then
      raise exception 'not allowed' using errcode = '42501';
    end if;
    -- Alumni who start events must be active alumni here (events.create needs an active membership already).
    if not v_manager and not public.is_active_alumnus(p_inst, auth.uid()) then
      raise exception 'not allowed' using errcode = '42501';
    end if;
  else
    v := public.event_for_change(p_event);
    if v.institution_id <> p_inst then
      raise exception 'not allowed' using errcode = '42501';
    end if;
    if v.status = 'cancelled' then
      raise exception 'a cancelled event cannot be changed' using errcode = '22023';
    end if;
    v_kind := v.kind;
  end if;
  if v_kind is null then
    raise exception 'a kind is required' using errcode = '22023';
  end if;
  if p_starts_at is null or p_ends_at is null then
    raise exception 'a start and an end are required' using errcode = '22023';
  end if;
  if (p_event is null or p_starts_at is distinct from v.starts_at) and p_starts_at <= now() then
    raise exception 'the event must start in the future' using errcode = '22023';
  end if;
  if p_starts_at > now() + interval '3 years' then
    raise exception 'an event can be planned at most three years ahead' using errcode = '22023';
  end if;
  if nullif(trim(p_place_name), '') is null and nullif(trim(p_online_url), '') is null then
    raise exception 'a place or an online link is required' using errcode = '22023';
  end if;
  -- A class reunion started by an alumnus is for their own class (ADR 0023).
  if v_kind = 'reunion' and not v_manager then
    select grad_year into v_my_year from public.alumni_profiles
    where institution_id = p_inst and user_id = auth.uid() and status = 'active';
    if p_audience <> 'years' or v_my_year is null or not (v_my_year = any (v_years)) then
      raise exception 'a class reunion must include your own class' using errcode = '22023';
    end if;
  end if;
  foreach v_user in array coalesce(p_organizers, '{}') || coalesce(p_invitees, '{}') loop
    if not public.is_active_alumnus(p_inst, v_user) then
      raise exception 'organizers and invitees must be alumni of this school' using errcode = '22023';
    end if;
  end loop;

  if p_event is null then
    insert into public.events (institution_id, kind, title, description, starts_at, ends_at, place_name,
      place_address, online_url, ticket_url, capacity, audience, audience_years, created_by, updated_by)
    values (p_inst, v_kind, trim(p_title), coalesce(trim(p_description), ''), p_starts_at, p_ends_at,
      nullif(trim(p_place_name), ''), nullif(trim(p_place_address), ''), nullif(trim(p_online_url), ''),
      nullif(trim(p_ticket_url), ''), p_capacity, p_audience, v_years, auth.uid(), auth.uid())
    returning * into v;
    v_id := v.id;
    if not v_manager then
      insert into public.event_organizers (event_id, institution_id, user_id, added_by)
      values (v_id, p_inst, auth.uid(), auth.uid());
    end if;
    perform public.log_audit(p_inst, 'event.created', 'event', v_id::text,
      jsonb_build_object('kind', v_kind, 'audience', p_audience));
  else
    v_material := v.status = 'published' and (
      p_starts_at is distinct from v.starts_at or p_ends_at is distinct from v.ends_at
      or nullif(trim(p_place_name), '') is distinct from v.place_name
      or nullif(trim(p_place_address), '') is distinct from v.place_address
      or nullif(trim(p_online_url), '') is distinct from v.online_url);
    update public.events set
      title = trim(p_title), description = coalesce(trim(p_description), ''),
      starts_at = p_starts_at, ends_at = p_ends_at,
      place_name = nullif(trim(p_place_name), ''), place_address = nullif(trim(p_place_address), ''),
      online_url = nullif(trim(p_online_url), ''), ticket_url = nullif(trim(p_ticket_url), ''),
      capacity = p_capacity, audience = p_audience, audience_years = v_years,
      edited_after_review = edited_after_review or (status = 'published' and not v_manager),
      updated_by = auth.uid()
    where id = p_event
    returning * into v;
    v_id := v.id;
    perform public.log_audit(p_inst, 'event.updated', 'event', v_id::text,
      jsonb_build_object('audience', p_audience, 'material', v_material));
  end if;

  -- Co-organizers: alumni keep themselves and the event's creator; the list given replaces the others.
  delete from public.event_organizers
  where event_id = v_id and user_id <> all (coalesce(p_organizers, '{}'))
    and not (not v_manager and (user_id = auth.uid() or user_id = v.created_by));
  insert into public.event_organizers (event_id, institution_id, user_id, added_by)
  select v_id, p_inst, u, auth.uid() from unnest(coalesce(p_organizers, '{}')) u
  on conflict do nothing;
  if not v_manager and not exists (select 1 from public.event_organizers where event_id = v_id) then
    raise exception 'an event needs an organizer' using errcode = '22023';
  end if;

  delete from public.event_invites where event_id = v_id;
  if p_audience = 'invite' then
    insert into public.event_invites (event_id, institution_id, user_id)
    select v_id, p_inst, u from unnest(coalesce(p_invitees, '{}')) u
    on conflict do nothing;
  end if;

  if v_material then
    perform public.queue_attendee_emails(v, 'event_changed');
    update public.email_outbox set next_attempt_at = greatest(v.starts_at - interval '2 days', now())
    where subject_id = v_id and template_key = 'event_reminder' and status = 'queued';
    delete from public.email_outbox
    where subject_id = v_id and template_key = 'event_reminder' and status = 'queued'
      and v.starts_at - interval '2 days' <= now();
  end if;
  return v_id;
end $$;

-- Sends a draft or rejected event on: an alumnus's goes to review, a school admin's publishes at once (and may
-- announce itself to the audience). Returns the new status.
create function public.submit_event(p_event uuid, p_notify boolean default false) returns public.event_status
language plpgsql security definer set search_path = '' as $$
declare
  v public.events;
begin
  v := public.event_for_change(p_event);
  if v.status not in ('draft', 'rejected') then
    raise exception 'only a draft or a rejected event can be sent' using errcode = '22023';
  end if;
  if v.starts_at <= now() then
    raise exception 'the event must start in the future' using errcode = '22023';
  end if;
  if public.has_permission(v.institution_id, 'events.manage') then
    update public.events set status = 'published', published_at = now(), submitted_at = now(),
      review_reason = null, updated_by = auth.uid()
    where id = p_event returning * into v;
    perform public.log_audit(v.institution_id, 'event.published', 'event', p_event::text);
    if p_notify then
      perform public.queue_audience_emails(v);
    end if;
  else
    update public.events set status = 'pending', submitted_at = now(), updated_by = auth.uid()
    where id = p_event returning * into v;
    perform public.log_audit(v.institution_id, 'event.submitted', 'event', p_event::text);
  end if;
  return v.status;
end $$;

-- A school admin approves (publishes) or rejects a pending event; a rejection needs a reason the organizers get.
create function public.review_event(
  p_event uuid, p_approve boolean, p_reason text default null, p_notify boolean default false
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v public.events;
begin
  select * into v from public.events where id = p_event for update;
  if not found then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  perform public.assert_permission(v.institution_id, 'events.manage');
  if v.status <> 'pending' then
    raise exception 'only a pending event can be reviewed' using errcode = '22023';
  end if;
  if p_approve and v.starts_at <= now() then
    raise exception 'the event has already started' using errcode = '22023';
  end if;
  if p_approve then
    update public.events set status = 'published', published_at = now(), reviewed_by = auth.uid(),
      reviewed_at = now(), review_reason = null, edited_after_review = false, updated_by = auth.uid()
    where id = p_event returning * into v;
    perform public.log_audit(v.institution_id, 'event.approved', 'event', p_event::text);
    perform public.queue_organizer_emails(v, 'event_approved');
    if p_notify then
      perform public.queue_audience_emails(v);
    end if;
  else
    if nullif(trim(p_reason), '') is null then
      raise exception 'a reason is required' using errcode = '22023';
    end if;
    update public.events set status = 'rejected', reviewed_by = auth.uid(), reviewed_at = now(),
      review_reason = trim(p_reason), updated_by = auth.uid()
    where id = p_event returning * into v;
    perform public.log_audit(v.institution_id, 'event.rejected', 'event', p_event::text,
      jsonb_build_object('reason', v.review_reason));
    perform public.queue_organizer_emails(v, 'event_rejected');
  end if;
end $$;

-- Cancels an event: it stays visible, marked cancelled; everyone who answered going or maybe gets an email.
create function public.cancel_event(p_event uuid, p_message text default null) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v public.events;
  v_n int := 0;
begin
  v := public.event_for_change(p_event);
  if v.status <> 'published' then
    raise exception 'only a published event can be cancelled' using errcode = '22023';
  end if;
  update public.events set status = 'cancelled', cancelled_at = now(),
    cancel_message = nullif(trim(p_message), ''), updated_by = auth.uid()
  where id = p_event returning * into v;
  perform public.drop_event_reminder(p_event);
  delete from public.email_outbox
  where subject_id = p_event and template_key in ('event_published', 'event_rsvp', 'event_changed')
    and status = 'queued';
  if v.ends_at > now() then
    v_n := public.queue_attendee_emails(v, 'event_cancelled');
  end if;
  perform public.log_audit(v.institution_id, 'event.cancelled', 'event', p_event::text,
    jsonb_build_object('notified', v_n));
  return v_n;
end $$;

-- Only an event alumni never saw (draft, pending, rejected) is deleted; "withdraw" in the design is this.
create function public.delete_event(p_event uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v public.events;
begin
  v := public.event_for_change(p_event);
  if v.status not in ('draft', 'pending', 'rejected') then
    raise exception 'a published event is cancelled, not deleted' using errcode = '22023';
  end if;
  delete from public.email_outbox where subject_id = p_event and status = 'queued';
  delete from public.events where id = p_event;
  perform public.log_audit(v.institution_id, 'event.deleted', 'event', p_event::text,
    jsonb_build_object('title', v.title, 'status', v.status));
end $$;

-- Answers ---------------------------------------------------------------------------------------------------------

-- Going, maybe or can't go, for a published event the caller is in the audience of, before it starts. A "going"
-- answer must fit in the capacity (answers plus guests); the event row is locked so two people can't take the last
-- place. A new or changed going/maybe answer is confirmed by email and gets one reminder.
create function public.rsvp_event(
  p_event uuid, p_answer public.rsvp_answer, p_guests int default 0, p_note text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v public.events;
  v_old public.rsvp_answer;
  v_taken int;
  v_guests int := case when p_answer = 'declined' then 0 else coalesce(p_guests, 0) end;
begin
  select * into v from public.events where id = p_event for update;
  if not found or auth.uid() is null or v.status <> 'published'
     or not public.has_permission(v.institution_id, 'events.read')
     or not (public.in_event_audience(p_event) or public.is_event_organizer(p_event)) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if not public.is_member(v.institution_id) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if v.starts_at <= now() then
    raise exception 'answers are closed' using errcode = '22023';
  end if;
  select answer into v_old from public.event_rsvps where event_id = p_event and user_id = auth.uid();
  if p_answer = 'going' and v.capacity is not null then
    select coalesce(sum(1 + guests), 0) into v_taken from public.event_rsvps
    where event_id = p_event and answer = 'going' and user_id <> auth.uid();
    if v_taken + 1 + v_guests > v.capacity then
      raise exception 'the event is full' using errcode = '22023';
    end if;
  end if;
  insert into public.event_rsvps (event_id, institution_id, user_id, answer, guests, note)
  values (p_event, v.institution_id, auth.uid(), p_answer, v_guests, nullif(trim(p_note), ''))
  on conflict (event_id, user_id) do update
    set answer = excluded.answer, guests = excluded.guests, note = excluded.note;
  perform public.log_audit(v.institution_id, 'event.rsvp', 'event', p_event::text,
    jsonb_build_object('answer', p_answer, 'guests', v_guests));
  if p_answer = 'declined' then
    perform public.drop_event_reminder(p_event, auth.uid());
  else
    if v_old is distinct from p_answer then
      perform public.queue_event_email(v, 'event_rsvp', auth.uid());
    end if;
    perform public.queue_event_reminder(v, auth.uid());
  end if;
end $$;

create function public.withdraw_rsvp(p_event uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_inst uuid;
begin
  delete from public.event_rsvps where event_id = p_event and user_id = auth.uid()
  returning institution_id into v_inst;
  if v_inst is null then
    return;
  end if;
  perform public.drop_event_reminder(p_event, auth.uid());
  delete from public.email_outbox
  where subject_id = p_event and template_key = 'event_rsvp' and to_user_id = auth.uid() and status = 'queued';
  perform public.log_audit(v_inst, 'event.rsvp_withdrawn', 'event', p_event::text);
end $$;

-- Reads -------------------------------------------------------------------------------------------------------------

-- Totals for events the caller may read: going (people and guests), maybe, can't go.
create function public.event_counts(p_events uuid[])
returns table (event_id uuid, going int, guests int, maybe int, declined int)
language sql stable security definer set search_path = '' as $$
  select e.id,
    count(*) filter (where r.answer = 'going')::int,
    coalesce(sum(r.guests) filter (where r.answer = 'going'), 0)::int,
    count(*) filter (where r.answer = 'maybe')::int,
    count(*) filter (where r.answer = 'declined')::int
  from public.events e
  left join public.event_rsvps r on r.event_id = e.id
  where e.id = any (p_events) and e.id in (select public.visible_event_ids())
  group by e.id;
$$;

-- Who answered. Organizers and school admins get every answer, with guests and notes; a name and class only where the
-- person's profile is visible to members. Everyone else who sees the event gets the "going" people with visible
-- profiles who are still in the audience, and nobody at all for an invite-only event. Never a contact detail.
create function public.event_attendees(p_event uuid)
returns table (user_id uuid, name text, grad_year int, answer public.rsvp_answer, guests int, note text,
               answered_at timestamptz, visible boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  v public.events;
  v_full boolean;
begin
  select * into v from public.events where id = p_event and id in (select public.visible_event_ids());
  if not found then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  v_full := public.has_permission(v.institution_id, 'events.manage') or public.is_event_organizer(p_event);
  if not v_full and v.audience = 'invite' then
    return;
  end if;
  return query
    select r.user_id,
      case when p.visibility = 'members' and p.status = 'active'
        then coalesce(nullif(trim(p.preferred_name), ''), p.first_name) || ' ' || p.last_name end,
      case when p.visibility = 'members' and p.status = 'active' then p.grad_year end,
      r.answer,
      case when v_full then r.guests else 0 end,
      case when v_full then r.note end,
      r.updated_at,
      coalesce(p.visibility = 'members' and p.status = 'active', false)
    from public.event_rsvps r
    left join public.alumni_profiles p on p.institution_id = r.institution_id and p.user_id = r.user_id
    where r.event_id = p_event
      and (v_full or (
        r.answer = 'going' and p.visibility = 'members' and p.status = 'active'
        and case v.audience
          when 'school' then exists (select 1 from public.institution_memberships m
            where m.institution_id = v.institution_id and m.user_id = r.user_id and m.status = 'active')
          when 'years' then p.grad_year = any (v.audience_years)
          else false
        end))
    order by r.answer, r.updated_at;
end $$;

-- The class helper (EVT-07): the caller's class, how many classmates can be found by class year (never who), and
-- whether a visible upcoming reunion for that class exists.
create function public.my_class_summary(p_inst uuid)
returns table (grad_year int, classmates int, has_reunion boolean)
language sql stable security definer set search_path = '' as $$
  select me.grad_year,
    (select count(*)::int from public.alumni_profiles c
     where c.institution_id = p_inst and c.grad_year = me.grad_year and c.status = 'active'
       and c.visibility = 'members' and c.user_id is distinct from auth.uid()),
    exists (
      select 1 from public.events e
      where e.institution_id = p_inst and e.kind = 'reunion' and e.status in ('published', 'pending', 'draft')
        and e.starts_at > now() and me.grad_year = any (e.audience_years)
        and e.id in (select public.visible_event_ids()))
  from public.alumni_profiles me
  where me.institution_id = p_inst and me.user_id = auth.uid() and me.status = 'active'
    and public.has_permission(p_inst, 'events.create');
$$;

-- Email (EVT-06) ----------------------------------------------------------------------------------------------------

-- As 20261124000300 left it, plus the event placeholders.
create or replace function public.validate_template_text(p_subject text, p_body text) returns void
language plpgsql immutable set search_path = '' as $$
declare
  v_name text;
begin
  if position('<' in p_subject) > 0 or position('<' in p_body) > 0 then
    raise exception 'templates are plain text: HTML is not allowed' using errcode = '22023';
  end if;
  for v_name in select (regexp_matches(p_subject || ' ' || p_body, '\{([^}]*)\}', 'g'))[1] loop
    if v_name not in ('first_name', 'school_name', 'sign_in_link', 'action_link', 'confirm_link', 'reason', 'message',
                      'graduation_year', 'onboarding_link', 'post_title', 'post_excerpt', 'post_link',
                      'event_title', 'event_when', 'event_place', 'event_link') then
      raise exception 'unknown placeholder {%}', v_name using errcode = '22023';
    end if;
  end loop;
end $$;

insert into public.email_templates (institution_id, key, locale, status, subject, body) values
  (null, 'event_published', 'en', 'approved', 'You''re invited: {event_title}',
   E'Hi {first_name},\n\nA new event is coming up for {school_name} alumni:\n\n{event_title}\n{event_when}\n{event_place}\n\nSee the details and let the organizers know if you''re coming:\n{event_link}'),
  (null, 'event_published', 'fr', 'approved', 'Vous êtes invité : {event_title}',
   E'Bonjour {first_name},\n\nUn nouvel événement s''annonce pour les anciens de {school_name} :\n\n{event_title}\n{event_when}\n{event_place}\n\nPour les détails et pour répondre aux organisateurs :\n{event_link}'),
  (null, 'event_approved', 'en', 'approved', 'Your event is live: {event_title}',
   E'Hi {first_name},\n\n{school_name} approved your event. Alumni in its audience can see it and answer now.\n\n{event_title}\n{event_when}\n\n{event_link}'),
  (null, 'event_approved', 'fr', 'approved', 'Votre événement est publié : {event_title}',
   E'Bonjour {first_name},\n\n{school_name} a approuvé votre événement. Les anciens invités peuvent le voir et répondre dès maintenant.\n\n{event_title}\n{event_when}\n\n{event_link}'),
  (null, 'event_rejected', 'en', 'approved', 'Your event needs changes: {event_title}',
   E'Hi {first_name},\n\n{school_name} didn''t approve your event yet. Their reason:\n\n{reason}\n\nYou can edit it and send it again:\n{event_link}'),
  (null, 'event_rejected', 'fr', 'approved', 'Votre événement doit être modifié : {event_title}',
   E'Bonjour {first_name},\n\n{school_name} n''a pas encore approuvé votre événement. Sa raison :\n\n{reason}\n\nVous pouvez le modifier et le renvoyer :\n{event_link}'),
  (null, 'event_rsvp', 'en', 'approved', 'Your answer: {event_title}',
   E'Hi {first_name},\n\nThanks for answering. We''ll remind you two days before.\n\n{event_title}\n{event_when}\n{event_place}\n\nChange your answer or add it to your calendar:\n{event_link}'),
  (null, 'event_rsvp', 'fr', 'approved', 'Votre réponse : {event_title}',
   E'Bonjour {first_name},\n\nMerci d''avoir répondu. Nous vous le rappellerons deux jours avant.\n\n{event_title}\n{event_when}\n{event_place}\n\nPour changer votre réponse ou l''ajouter à votre calendrier :\n{event_link}'),
  (null, 'event_reminder', 'en', 'approved', 'Reminder: {event_title}',
   E'Hi {first_name},\n\nA reminder that {event_title} is coming up:\n\n{event_when}\n{event_place}\n\n{event_link}'),
  (null, 'event_reminder', 'fr', 'approved', 'Rappel : {event_title}',
   E'Bonjour {first_name},\n\nUn rappel : {event_title} approche.\n\n{event_when}\n{event_place}\n\n{event_link}'),
  (null, 'event_changed', 'en', 'approved', 'Changed: {event_title}',
   E'Hi {first_name},\n\nThe organizers changed the date, time or place of an event you answered:\n\n{event_title}\n{event_when}\n{event_place}\n\nCheck your answer still works:\n{event_link}'),
  (null, 'event_changed', 'fr', 'approved', 'Modifié : {event_title}',
   E'Bonjour {first_name},\n\nLes organisateurs ont changé la date, l''heure ou le lieu d''un événement auquel vous avez répondu :\n\n{event_title}\n{event_when}\n{event_place}\n\nVérifiez que votre réponse tient toujours :\n{event_link}'),
  (null, 'event_cancelled', 'en', 'approved', 'Cancelled: {event_title}',
   E'Hi {first_name},\n\nThe organizers cancelled {event_title} ({event_when}).\n\n{message}\n\n{event_link}'),
  (null, 'event_cancelled', 'fr', 'approved', 'Annulé : {event_title}',
   E'Bonjour {first_name},\n\nLes organisateurs ont annulé {event_title} ({event_when}).\n\n{message}\n\n{event_link}');

-- Schools that already exist get the texts as drafts to approve (DEC-06), as for post emails.
insert into public.email_templates (institution_id, key, locale, status, subject, body)
select i.id, t.key, t.locale, 'draft', t.subject, t.body
from public.institutions i
cross join public.email_templates t
where t.institution_id is null and t.key::text like 'event\_%'
on conflict do nothing;

-- Privileges --------------------------------------------------------------------------------------------------------
revoke execute on function public.is_event_url(text), public.is_event_organizer(uuid), public.my_organized_event_ids(), public.in_event_audience(uuid),
  public.visible_event_ids(), public.is_active_alumnus(uuid, uuid),
  public.queue_event_email(public.events, public.email_template_key, uuid, timestamptz),
  public.queue_event_reminder(public.events, uuid), public.drop_event_reminder(uuid, uuid),
  public.queue_organizer_emails(public.events, public.email_template_key),
  public.queue_attendee_emails(public.events, public.email_template_key),
  public.queue_audience_emails(public.events), public.event_for_change(uuid),
  public.save_event(uuid, uuid, public.event_kind, text, text, timestamptz, timestamptz, text, text, text, text, int,
    public.event_audience, int[], uuid[], uuid[]),
  public.submit_event(uuid, boolean), public.review_event(uuid, boolean, text, boolean),
  public.cancel_event(uuid, text), public.delete_event(uuid),
  public.rsvp_event(uuid, public.rsvp_answer, int, text), public.withdraw_rsvp(uuid),
  public.event_counts(uuid[]), public.event_attendees(uuid), public.my_class_summary(uuid)
  from public, anon;
revoke execute on function public.is_active_alumnus(uuid, uuid),
  public.queue_event_email(public.events, public.email_template_key, uuid, timestamptz),
  public.queue_event_reminder(public.events, uuid), public.drop_event_reminder(uuid, uuid),
  public.queue_organizer_emails(public.events, public.email_template_key),
  public.queue_attendee_emails(public.events, public.email_template_key),
  public.queue_audience_emails(public.events), public.event_for_change(uuid)
  from authenticated;
revoke execute on function public.is_event_url(text), public.is_event_organizer(uuid), public.in_event_audience(uuid)
  from authenticated;
grant execute on function public.my_organized_event_ids(), public.visible_event_ids(),
  public.save_event(uuid, uuid, public.event_kind, text, text, timestamptz, timestamptz, text, text, text, text, int,
    public.event_audience, int[], uuid[], uuid[]),
  public.submit_event(uuid, boolean), public.review_event(uuid, boolean, text, boolean),
  public.cancel_event(uuid, text), public.delete_event(uuid),
  public.rsvp_event(uuid, public.rsvp_answer, int, text), public.withdraw_rsvp(uuid),
  public.event_counts(uuid[]), public.event_attendees(uuid), public.my_class_summary(uuid)
  to authenticated;
