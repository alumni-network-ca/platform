-- Messages (EPIC-MSG, MSG-01, MSG-02, MSG-09, MSG-10, MSG-11; ADR 0026), part 2 of 2.
-- * Three kinds of conversation at one school: an alumnus with the school (staff answer as the school), two alumni
--   (direct, a request first), and groups (run by staff, or started by alumni).
-- * Clients read and write only through the functions below: no table is granted to them. Each function checks the
--   school's switches, the caller's membership, the conversation, blocks and each person's contact choice.
-- * The school's two switches (messages, messages between alumni) are changed by its admins or a platform admin.
--   Off hides and refuses; nothing is deleted.
-- * Each alumnus chooses who may start a conversation with them; Nobody until they choose (Law 25 s. 9.1).
-- * Notifications name no person and never carry the text (ADR 0025); the bell doesn't list them, Messages counts.
-- * Live updates: a broadcast of ids on private Realtime channels, authorized by the same check, where the
--   Realtime schema exists (hosted projects). Elsewhere the pages refetch.
-- * Retention: a sender's deleted message and a deleted profile's messages lose their text at once; a conversation
--   idle for 2 years is deleted; a decided report is kept 1 year.

-- The school's switches ----------------------------------------------------------------------------------------------
alter table public.institutions
  add column messages_enabled boolean not null default false,
  add column alumni_messages_enabled boolean not null default false,
  add constraint institutions_alumni_messages_need_messages check (messages_enabled or not alumni_messages_enabled);

-- Permissions (ADR 0005): answering the school inbox, and moderating (reports, removing messages and people).
insert into public.role_permissions (role, permission) values
  ('school_admin', 'messages.school'), ('school_admin', 'messages.moderate'),
  ('reviewer', 'messages.school');

-- Types and tables ---------------------------------------------------------------------------------------------------
create type public.conversation_kind as enum ('school', 'direct', 'group');
create type public.message_contact as enum ('nobody', 'school', 'alumni');
create type public.message_request_state as enum ('none', 'pending', 'accepted', 'declined');
create type public.message_report_status as enum ('open', 'removed', 'dismissed');

-- Per person and school: who may start a conversation with them, and whether "Seen" is shared.
create table public.message_settings (
  user_id uuid not null references auth.users (id) on delete cascade,
  institution_id uuid not null references public.institutions (id) on delete cascade,
  contact public.message_contact not null default 'nobody',
  show_seen boolean not null default true,
  chosen_at timestamptz,
  updated_at timestamptz not null default now(),
  primary key (user_id, institution_id)
);

create table public.conversations (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions (id) on delete cascade,
  kind public.conversation_kind not null,
  -- school: the alumnus the conversation is with.
  subject_user_id uuid references auth.users (id) on delete cascade,
  -- direct: the two people, smaller id first, so a pair has one conversation.
  direct_key text,
  name text check (name is null or length(trim(name)) between 1 and 60),
  description text check (description is null or length(description) <= 200),
  -- group: run by staff (built from the roster) or started by an alumnus.
  staff_run boolean not null default false,
  announcements_only boolean not null default false,
  -- school: when any staff member last read it (the alumnus's "Seen").
  school_last_read_at timestamptz,
  created_by uuid references auth.users (id) on delete set null,
  created_at timestamptz not null default now(),
  last_message_at timestamptz not null default now(),
  check ((kind = 'school') = (subject_user_id is not null)),
  check ((kind = 'direct') = (direct_key is not null)),
  check ((kind = 'group') = (name is not null))
);
create unique index conversations_school_idx on public.conversations (institution_id, subject_user_id)
  where kind = 'school';
create unique index conversations_direct_idx on public.conversations (institution_id, direct_key)
  where kind = 'direct';
create index conversations_inbox_idx on public.conversations (institution_id, kind, last_message_at desc);

create table public.conversation_members (
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  user_id uuid not null references auth.users (id) on delete cascade,
  institution_id uuid not null references public.institutions (id) on delete cascade,
  is_admin boolean not null default false,
  joined_at timestamptz not null default now(),
  left_at timestamptz,
  last_read_at timestamptz,
  muted_until timestamptz,
  -- direct: the person who received the first message decides.
  request_state public.message_request_state not null default 'none',
  primary key (conversation_id, user_id)
);
create index conversation_members_user_idx on public.conversation_members (user_id, institution_id);

create table public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations (id) on delete cascade,
  institution_id uuid not null references public.institutions (id) on delete cascade,
  sender_id uuid references auth.users (id) on delete set null,
  sent_as_school boolean not null default false,
  -- A text message, or a line the app writes ('created', 'joined', 'left', 'removed', 'renamed').
  system_event text check (system_event in ('created', 'joined', 'left', 'removed', 'renamed')),
  system_user_id uuid references auth.users (id) on delete set null,
  body text check (body is null or length(body) between 1 and 4000),
  created_at timestamptz not null default now(),
  edited_at timestamptz,
  deleted_at timestamptz,
  check (system_event is not null or body is not null or deleted_at is not null)
);
create index messages_conversation_idx on public.messages (conversation_id, created_at desc);
create index messages_sender_idx on public.messages (sender_id, institution_id, created_at);

-- A deleted account (sender_id set to null by the foreign key) takes its text along.
create function public.messages_erase_without_sender() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.sender_id is null and old.sender_id is not null and new.system_event is null then
    new.body := null;
    new.deleted_at := coalesce(new.deleted_at, now());
  end if;
  return new;
end $$;
create trigger messages_erase_without_sender before update of sender_id on public.messages
  for each row execute function public.messages_erase_without_sender();

create table public.user_blocks (
  institution_id uuid not null references public.institutions (id) on delete cascade,
  blocker_id uuid not null references auth.users (id) on delete cascade,
  blocked_id uuid not null references auth.users (id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (institution_id, blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

create table public.message_reports (
  id uuid primary key default gen_random_uuid(),
  institution_id uuid not null references public.institutions (id) on delete cascade,
  message_id uuid not null references public.messages (id) on delete cascade,
  reporter_id uuid references auth.users (id) on delete set null,
  reason text not null default '' check (length(reason) <= 500),
  status public.message_report_status not null default 'open',
  decided_by uuid references auth.users (id) on delete set null,
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  unique (message_id, reporter_id)
);
create index message_reports_queue_idx on public.message_reports (institution_id, status, created_at);

-- Clients never touch these tables: every read and write goes through the functions below.
alter table public.message_settings enable row level security;
alter table public.conversations enable row level security;
alter table public.conversation_members enable row level security;
alter table public.messages enable row level security;
alter table public.user_blocks enable row level security;
alter table public.message_reports enable row level security;
revoke all on public.message_settings, public.conversations, public.conversation_members, public.messages,
  public.user_blocks, public.message_reports from public, anon, authenticated;

-- Internal helpers -------------------------------------------------------------------------------------------------

-- Is this kind of conversation on at the school? Direct messages and alumni groups need the second switch.
create function public.messaging_on(p_inst uuid, p_kind public.conversation_kind, p_staff_run boolean default true)
returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from public.institutions i
    where i.id = p_inst and i.status = 'active' and i.messages_enabled
      and (p_kind = 'school' or (p_kind = 'group' and p_staff_run) or i.alumni_messages_enabled)
  );
$$;

create function public.message_contact_of(p_inst uuid, p_user uuid) returns public.message_contact
language sql stable security definer set search_path = '' as $$
  select coalesce(
    (select contact from public.message_settings where user_id = p_user and institution_id = p_inst),
    'nobody'::public.message_contact);
$$;

-- is_active_alumnus (an active alumni membership with an active profile) comes from the events migration.

create function public.blocked_between(p_inst uuid, p_a uuid, p_b uuid) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.user_blocks
                 where institution_id = p_inst
                   and ((blocker_id = p_a and blocked_id = p_b) or (blocker_id = p_b and blocked_id = p_a)));
$$;

-- How the caller may see a conversation: 'member', 'staff' (the school inbox) or null (not at all).
create function public.conversation_access(p_conv uuid) returns text
language sql stable security definer set search_path = '' as $$
  select case
    when m.user_id is not null then 'member'
    when c.kind = 'school' and public.has_permission(c.institution_id, 'messages.school') then 'staff'
  end
  from public.conversations c
  left join public.conversation_members m
    on m.conversation_id = c.id and m.user_id = auth.uid() and m.left_at is null and m.request_state <> 'declined'
  where c.id = p_conv
    and public.messaging_on(c.institution_id, c.kind, c.staff_run)
    and public.is_member(c.institution_id);
$$;

create function public.assert_conversation(p_conv uuid) returns public.conversations
language plpgsql stable security definer set search_path = '' as $$
declare
  c public.conversations;
begin
  if auth.uid() is null or public.conversation_access(p_conv) is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select * into c from public.conversations where id = p_conv;
  return c;
end $$;

create function public.assert_messaging(p_inst uuid, p_kind public.conversation_kind, p_staff_run boolean default true)
returns void
language plpgsql stable security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_member(p_inst) or not public.messaging_on(p_inst, p_kind, p_staff_run) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
end $$;

-- What a message notification says: never a person, never the text (ADR 0025, ADR 0026).
create function public.message_notification_text(
  p_type public.notification_type, p_locale public.locale, p_where text, p_name text, p_count int
) returns table (title text, body text)
language sql immutable security definer set search_path = '' as $$
  select
    left(case
      when p_type = 'message_report' then
        case p_locale when 'fr' then 'Message signalé' else 'Message reported' end
      when p_type = 'message_request' then
        case p_locale when 'fr' then 'Nouvelle demande de message' else 'New message request' end
      when p_where = 'from_school' then
        (case p_locale when 'fr' then 'Nouveau message de ' else 'New message from ' end) || p_name
      when p_where = 'to_school' then
        case p_locale when 'fr' then 'Nouveau message à l’école' else 'New message to the school' end
      when p_where = 'staff_group' then
        (case p_locale when 'fr' then 'Nouveau message dans ' else 'New message in ' end) || p_name
      when p_where = 'group' then
        case p_locale when 'fr' then 'Nouveau message dans un groupe' else 'New message in a group' end
      else case p_locale when 'fr' then 'Nouveau message' else 'New message' end
    end, 200),
    case
      when p_type = 'message_report' then
        case p_locale when 'fr' then 'Ouvrez la liste des signalements.' else 'Open the reports list.' end
      when p_count > 1 then
        p_count || (case p_locale when 'fr' then ' nouveaux messages' else ' new messages' end)
      else case p_locale when 'fr' then 'Ouvrez Messages pour le lire.' else 'Open Messages to read it.' end
    end;
$$;

-- One unread notification per person and conversation (or per school, for reports), counted and re-pushed.
create function public.notify_message(
  p_inst uuid, p_user uuid, p_type public.notification_type, p_subject uuid, p_link text, p_where text, p_name text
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
  v_count := coalesce(n.count, 0) + 1;
  select * into v_text from public.message_notification_text(
    p_type, public.notification_locale(p_inst, p_user), p_where, coalesce(p_name, ''), v_count);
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

-- Push defaults (ADR 0026): a message and a report push; a request doesn't.
create or replace function public.notification_push_default(p_type public.notification_type) returns boolean
language sql immutable security definer set search_path = '' as $$
  select p_type not in ('event_rsvp', 'post_published', 'message_request');
$$;

-- The bell lists everything but messages, which Messages counts (ADR 0026).
create or replace function public.unread_notification_count(p_inst uuid) returns int
language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.notifications
  where institution_id = p_inst and user_id = auth.uid() and read_at is null and visible_at <= now()
    and type not in ('message_received', 'message_request');
$$;

-- Live updates: ids only, on private channels (where the Realtime schema exists). ----------------------------------
create function public.broadcast_message_change(p_conv uuid, p_message uuid, p_event text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.conversations;
  r record;
  v_payload jsonb;
begin
  if to_regprocedure('realtime.send(jsonb, text, text, boolean)') is null then
    return;
  end if;
  select * into c from public.conversations where id = p_conv;
  v_payload := jsonb_build_object('conversation_id', p_conv, 'message_id', p_message);
  execute 'select realtime.send($1, $2, $3, true)' using v_payload, p_event, 'conversation:' || p_conv;
  for r in select user_id from public.conversation_members
           where conversation_id = p_conv and left_at is null loop
    execute 'select realtime.send($1, $2, $3, true)' using v_payload, p_event, 'inbox:' || r.user_id;
  end loop;
  if c.kind = 'school' then
    execute 'select realtime.send($1, $2, $3, true)' using v_payload, p_event, 'school-inbox:' || c.institution_id;
  end if;
end $$;

-- Who may listen to a channel: the same rules as reading. Created only where Realtime keeps its messages table.
create function public.can_listen(p_topic text) returns boolean
language sql stable security definer set search_path = '' as $$
  select case
    when p_topic like 'conversation:%' then
      public.conversation_access(nullif(split_part(p_topic, ':', 2), '')::uuid) is not null
    when p_topic like 'inbox:%' then split_part(p_topic, ':', 2) = auth.uid()::text
    when p_topic like 'school-inbox:%' then
      public.has_permission(nullif(split_part(p_topic, ':', 2), '')::uuid, 'messages.school')
      and public.messaging_on(nullif(split_part(p_topic, ':', 2), '')::uuid, 'school')
    else false
  end;
$$;

do $$
begin
  if to_regclass('realtime.messages') is not null then
    execute $p$create policy messages_channels_listen on realtime.messages for select to authenticated
      using (public.can_listen((select realtime.topic())))$p$;
  end if;
end $$;

-- Settings -------------------------------------------------------------------------------------------------------------

create function public.my_message_settings(p_inst uuid)
returns table (contact public.message_contact, show_seen boolean, chosen boolean)
language sql stable security definer set search_path = '' as $$
  select coalesce(s.contact, 'nobody'), coalesce(s.show_seen, true), s.chosen_at is not null
  from (select 1) one
  left join public.message_settings s on s.user_id = auth.uid() and s.institution_id = p_inst
  where public.is_member(p_inst);
$$;

create function public.set_message_settings(
  p_inst uuid, p_contact public.message_contact default null, p_show_seen boolean default null
) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_member(p_inst) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.message_settings as s (user_id, institution_id, contact, show_seen, chosen_at)
  values (auth.uid(), p_inst, coalesce(p_contact, 'nobody'), coalesce(p_show_seen, true),
          case when p_contact is not null then now() end)
  on conflict (user_id, institution_id) do update set
    contact = coalesce(p_contact, s.contact),
    show_seen = coalesce(p_show_seen, s.show_seen),
    chosen_at = case when p_contact is not null then now() else s.chosen_at end,
    updated_at = now();
end $$;

-- The school's switches: its admins (settings.manage) or a platform admin. Off hides, never deletes.
create function public.set_school_messages(p_inst uuid, p_messages boolean, p_alumni boolean) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not (public.is_system_admin() or public.has_permission(p_inst, 'settings.manage')) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.institutions
  set messages_enabled = p_messages, alumni_messages_enabled = p_messages and p_alumni
  where id = p_inst;
  if not found then
    raise exception 'unknown school' using errcode = '22023';
  end if;
  perform public.log_audit(p_inst, 'school.messages_updated', 'institution', p_inst::text,
    jsonb_build_object('messages', p_messages, 'alumni_messages', p_messages and p_alumni));
end $$;

-- The app reads the switches with the rest of the cached config (ADR 0018).
create or replace function public.school_config(p_inst uuid) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object(
    'branding', i.branding,
    'features', i.features,
    'messages', jsonb_build_object('enabled', i.messages_enabled, 'alumni', i.alumni_messages_enabled),
    'career_fields', coalesce((
      select jsonb_agg(jsonb_build_object('id', c.id, 'key', c.key, 'label_en', c.label_en, 'label_fr', c.label_fr,
               'institution_id', c.institution_id, 'is_active', c.is_active, 'sort_order', c.sort_order)
             order by c.sort_order, c.key)
      from public.career_fields c where c.institution_id is null or c.institution_id = i.id), '[]'::jsonb),
    'offer_types', coalesce((
      select jsonb_agg(jsonb_build_object('id', o.id, 'key', o.key, 'label_en', o.label_en, 'label_fr', o.label_fr,
               'institution_id', o.institution_id, 'is_active', o.is_active, 'sort_order', o.sort_order)
             order by o.sort_order, o.key)
      from public.offer_types o where o.institution_id is null or o.institution_id = i.id), '[]'::jsonb),
    'role_permissions', coalesce((
      select jsonb_object_agg(r.role, r.permissions)
      from (select role, jsonb_agg(permission order by permission) as permissions
            from public.role_permissions group by role) r), '{}'::jsonb)
  )
  from public.institutions i where i.id = p_inst and i.status = 'active';
$$;

-- Platform console: the switches of every school.
create function public.platform_school_messages(p_inst uuid)
returns table (messages_enabled boolean, alumni_messages_enabled boolean)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_system_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query select i.messages_enabled, i.alumni_messages_enabled from public.institutions i where i.id = p_inst;
end $$;

-- Starting conversations -------------------------------------------------------------------------------------------

-- An alumnus's conversation with the school: the alumnus opens their own (p_alumnus null); staff open one with an
-- alumnus who allows the school, or who already has one.
create function public.start_school_conversation(p_inst uuid, p_alumnus uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid := coalesce(p_alumnus, auth.uid());
  v_id uuid;
begin
  perform public.assert_messaging(p_inst, 'school');
  select id into v_id from public.conversations
  where institution_id = p_inst and kind = 'school' and subject_user_id = v_user;
  if p_alumnus is null or p_alumnus = auth.uid() then
    if not public.is_active_alumnus(p_inst, v_user) then
      raise exception 'not allowed' using errcode = '42501';
    end if;
  else
    if not public.has_permission(p_inst, 'messages.school') or not public.is_active_alumnus(p_inst, v_user)
       or (v_id is null and public.message_contact_of(p_inst, v_user) = 'nobody') then
      raise exception 'not allowed' using errcode = '42501';
    end if;
  end if;
  if v_id is null then
    insert into public.conversations (institution_id, kind, subject_user_id, created_by)
    values (p_inst, 'school', v_user, auth.uid())
    returning id into v_id;
    insert into public.conversation_members (conversation_id, user_id, institution_id)
    values (v_id, v_user, p_inst);
  end if;
  return v_id;
end $$;

-- A direct conversation with an alumnus from their published profile. The first message is a request.
create function public.start_direct(p_inst uuid, p_profile uuid) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_other uuid;
  v_key text;
  v_id uuid;
begin
  perform public.assert_messaging(p_inst, 'direct', false);
  if not public.has_permission(p_inst, 'directory.use') or not public.is_active_alumnus(p_inst, auth.uid()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select user_id into v_other from public.alumni_profiles
  where id = p_profile and institution_id = p_inst and status = 'active' and visibility = 'members';
  if v_other is null or v_other = auth.uid() or not public.is_active_alumnus(p_inst, v_other)
     or public.blocked_between(p_inst, auth.uid(), v_other) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  v_key := least(auth.uid()::text, v_other::text) || ':' || greatest(auth.uid()::text, v_other::text);
  select id into v_id from public.conversations where institution_id = p_inst and kind = 'direct' and direct_key = v_key;
  if v_id is not null then
    -- Either can reopen a conversation they had; a declined request stays declined for the one who declined it.
    return v_id;
  end if;
  if public.message_contact_of(p_inst, v_other) <> 'alumni' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if (select count(*) from public.conversations
      where institution_id = p_inst and kind = 'direct' and created_by = auth.uid()
        and created_at > now() - interval '1 day') >= 20 then
    raise exception 'too many new conversations today' using errcode = '54000';
  end if;
  insert into public.conversations (institution_id, kind, direct_key, created_by)
  values (p_inst, 'direct', v_key, auth.uid())
  returning id into v_id;
  insert into public.conversation_members (conversation_id, user_id, institution_id, request_state) values
    (v_id, auth.uid(), p_inst, 'accepted'),
    (v_id, v_other, p_inst, 'pending');
  return v_id;
end $$;

create function public.answer_message_request(p_conv uuid, p_accept boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.conversations := public.assert_conversation(p_conv);
begin
  update public.conversation_members
  set request_state = case when p_accept then 'accepted' else 'declined' end::public.message_request_state,
      last_read_at = now()
  where conversation_id = c.id and user_id = auth.uid() and request_state = 'pending';
  if not found then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.notifications set read_at = now()
  where user_id = auth.uid() and subject_id = c.id and type = 'message_request' and read_at is null;
end $$;

-- People the caller may add to a group or message: active alumni of the school who allow it, not blocked either way.
-- Staff (messages.moderate) see everyone who allows the school; alumni see published alumni who allow alumni.
create function public.messageable_people(p_inst uuid, p_query text default '', p_limit int default 30)
returns table (user_id uuid, profile_id uuid, name text, grad_year int)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_staff boolean := public.has_permission(p_inst, 'messages.moderate');
begin
  if v_staff then
    perform public.assert_messaging(p_inst, 'group', true);
  else
    perform public.assert_messaging(p_inst, 'group', false);
    if not public.has_permission(p_inst, 'directory.use') then
      raise exception 'not allowed' using errcode = '42501';
    end if;
  end if;
  return query
  select m.user_id, p.id, public.person_name(p_inst, m.user_id), p.grad_year
  from public.institution_memberships m
  left join public.alumni_profiles p on p.institution_id = p_inst and p.user_id = m.user_id and p.status = 'active'
  where m.institution_id = p_inst and m.role = 'alumni' and m.status = 'active' and m.user_id <> auth.uid()
    and public.message_contact_of(p_inst, m.user_id) = any (
      case when v_staff then array['school', 'alumni']::public.message_contact[]
           else array['alumni']::public.message_contact[] end)
    and (v_staff or p.visibility = 'members')
    and not public.blocked_between(p_inst, auth.uid(), m.user_id)
    and (coalesce(trim(p_query), '') = ''
         or strpos(lower(coalesce(public.person_name(p_inst, m.user_id), '')), lower(trim(p_query))) > 0
         or p.grad_year::text = trim(p_query))
  order by p.grad_year nulls last, 3
  limit least(greatest(coalesce(p_limit, 30), 1), 500);
end $$;

-- Staff: who of a class year, or of an event's Going list, can be added (and how many could not).
create function public.messageable_group_source(p_inst uuid, p_grad_year int default null, p_event uuid default null)
returns table (user_ids uuid[], total int)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_messaging(p_inst, 'group', true);
  perform public.assert_permission(p_inst, 'messages.moderate');
  return query
  with source as (
    select distinct m.user_id from public.institution_memberships m
    left join public.alumni_profiles p on p.institution_id = p_inst and p.user_id = m.user_id
    where m.institution_id = p_inst and m.role = 'alumni' and m.status = 'active'
      and ((p_grad_year is not null and p.grad_year = p_grad_year)
           or (p_event is not null and exists (
                 select 1 from public.event_rsvps r where r.event_id = p_event and r.institution_id = p_inst
                   and r.user_id = m.user_id and r.answer = 'going')))
  )
  select coalesce(array_agg(s.user_id) filter (
           where public.message_contact_of(p_inst, s.user_id) in ('school', 'alumni')), '{}'),
         count(*)::int
  from source s;
end $$;

-- Groups ----------------------------------------------------------------------------------------------------------------

-- Adds people who allow it; returns how many were added. Internal: callers check who may add.
create function public.add_group_members_internal(c public.conversations, p_users uuid[]) returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_user uuid;
  v_n int := 0;
begin
  foreach v_user in array coalesce(p_users, '{}') loop
    continue when v_user = auth.uid();
    continue when not public.is_active_alumnus(c.institution_id, v_user)
      and not (c.staff_run and public.has_permission(c.institution_id, 'messages.moderate')
               and exists (select 1 from public.institution_memberships
                           where institution_id = c.institution_id and user_id = v_user and status = 'active'
                             and role in ('school_admin', 'reviewer')));
    continue when public.is_active_alumnus(c.institution_id, v_user) and public.message_contact_of(c.institution_id, v_user)
      <> all (case when c.staff_run then array['school', 'alumni']::public.message_contact[]
                   else array['alumni']::public.message_contact[] end);
    continue when public.blocked_between(c.institution_id, auth.uid(), v_user);
    insert into public.conversation_members (conversation_id, user_id, institution_id)
    values (c.id, v_user, c.institution_id)
    on conflict (conversation_id, user_id) do update
      set left_at = null, joined_at = now(), is_admin = false, last_read_at = null
      where public.conversation_members.left_at is not null;
    if found then
      v_n := v_n + 1;
      insert into public.messages (conversation_id, institution_id, sender_id, system_event, system_user_id)
      values (c.id, c.institution_id, auth.uid(), 'joined', v_user);
    end if;
  end loop;
  if (select count(*) from public.conversation_members where conversation_id = c.id and left_at is null) > 256 then
    raise exception 'a group has at most 256 members' using errcode = '54000';
  end if;
  return v_n;
end $$;

-- Staff with messages.moderate create groups run by the school; alumni create their own where the school allows it.
create function public.create_group(
  p_inst uuid, p_name text, p_description text default null, p_announcements_only boolean default false,
  p_members uuid[] default '{}'
) returns table (id uuid, added int)
language plpgsql security definer set search_path = '' as $$
declare
  v_staff boolean := public.has_permission(p_inst, 'messages.moderate');
  c public.conversations;
begin
  perform public.assert_messaging(p_inst, 'group', v_staff);
  if not v_staff and not (public.is_active_alumnus(p_inst, auth.uid()) and public.has_permission(p_inst, 'directory.use')) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.conversations
    (institution_id, kind, name, description, staff_run, announcements_only, created_by)
  values (p_inst, 'group', trim(p_name), nullif(trim(coalesce(p_description, '')), ''), v_staff,
          coalesce(p_announcements_only, false), auth.uid())
  returning * into c;
  insert into public.conversation_members (conversation_id, user_id, institution_id, is_admin)
  values (c.id, auth.uid(), p_inst, true);
  insert into public.messages (conversation_id, institution_id, sender_id, system_event)
  values (c.id, p_inst, auth.uid(), 'created');
  id := c.id;
  added := public.add_group_members_internal(c, p_members);
  if v_staff then
    perform public.log_audit(p_inst, 'messages.group_created', 'conversation', c.id::text,
      jsonb_build_object('members', added));
  end if;
  return next;
end $$;

create function public.is_group_admin(c public.conversations) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.conversation_members
                 where conversation_id = c.id and user_id = auth.uid() and left_at is null and is_admin)
         or (c.staff_run and public.has_permission(c.institution_id, 'messages.moderate'));
$$;

create function public.add_group_members(p_conv uuid, p_users uuid[]) returns int
language plpgsql security definer set search_path = '' as $$
declare
  c public.conversations := public.assert_conversation(p_conv);
begin
  if c.kind <> 'group' or not public.is_group_admin(c) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.conversations set last_message_at = now() where id = c.id;
  return public.add_group_members_internal(c, p_users);
end $$;

create function public.update_group(
  p_conv uuid, p_name text, p_description text default null, p_announcements_only boolean default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.conversations := public.assert_conversation(p_conv);
begin
  if c.kind <> 'group' or not public.is_group_admin(c) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.conversations set
    name = coalesce(nullif(trim(p_name), ''), name),
    description = case when p_description is null then description else nullif(trim(p_description), '') end,
    announcements_only = coalesce(p_announcements_only, announcements_only)
  where id = c.id;
  if nullif(trim(p_name), '') is distinct from c.name and nullif(trim(p_name), '') is not null then
    insert into public.messages (conversation_id, institution_id, sender_id, system_event)
    values (c.id, c.institution_id, auth.uid(), 'renamed');
  end if;
end $$;

-- Group admins make or unmake admins.
create function public.set_group_admin(p_conv uuid, p_user uuid, p_admin boolean) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.conversations := public.assert_conversation(p_conv);
begin
  if c.kind <> 'group' or not public.is_group_admin(c) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.conversation_members set is_admin = p_admin
  where conversation_id = c.id and user_id = p_user and left_at is null;
  if not found then
    raise exception 'not a member' using errcode = '22023';
  end if;
end $$;

-- Hands the group to its longest-standing member when its last admin goes.
create function public.keep_a_group_admin(p_conv uuid) returns void
language sql security definer set search_path = '' as $$
  update public.conversation_members set is_admin = true
  where conversation_id = p_conv and user_id = (
    select user_id from public.conversation_members
    where conversation_id = p_conv and left_at is null order by joined_at, user_id limit 1)
    and not exists (select 1 from public.conversation_members
                    where conversation_id = p_conv and left_at is null and is_admin);
$$;

-- A group admin (or a moderator, in a school-run group) removes someone.
create function public.remove_group_member(p_conv uuid, p_user uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.conversations := public.assert_conversation(p_conv);
begin
  if c.kind <> 'group' or p_user = auth.uid() or not public.is_group_admin(c) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.conversation_members set left_at = now(), is_admin = false
  where conversation_id = c.id and user_id = p_user and left_at is null;
  if found then
    insert into public.messages (conversation_id, institution_id, sender_id, system_event, system_user_id)
    values (c.id, c.institution_id, auth.uid(), 'removed', p_user);
    perform public.keep_a_group_admin(c.id);
    if public.has_permission(c.institution_id, 'messages.moderate') then
      perform public.log_audit(c.institution_id, 'messages.member_removed', 'conversation', c.id::text,
        jsonb_build_object('user_id', p_user));
    end if;
  end if;
end $$;

create function public.leave_group(p_conv uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.conversations := public.assert_conversation(p_conv);
begin
  if c.kind <> 'group' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.conversation_members set left_at = now(), is_admin = false
  where conversation_id = c.id and user_id = auth.uid() and left_at is null;
  if found then
    insert into public.messages (conversation_id, institution_id, sender_id, system_event, system_user_id)
    values (c.id, c.institution_id, auth.uid(), 'left', auth.uid());
    perform public.keep_a_group_admin(c.id);
  end if;
end $$;

create function public.group_members(p_conv uuid)
returns table (user_id uuid, profile_id uuid, name text, is_admin boolean, joined_at timestamptz, is_me boolean)
language plpgsql stable security definer set search_path = '' as $$
declare
  c public.conversations := public.assert_conversation(p_conv);
begin
  if c.kind <> 'group' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
  select m.user_id,
         (select p.id from public.alumni_profiles p where p.institution_id = c.institution_id and p.user_id = m.user_id
            and p.status = 'active' and p.visibility = 'members' limit 1),
         coalesce(public.person_name(c.institution_id, m.user_id), ''), m.is_admin, m.joined_at, m.user_id = auth.uid()
  from public.conversation_members m
  where m.conversation_id = c.id and m.left_at is null
    -- Someone the caller blocked is hidden from them (ADR 0026).
    and not exists (select 1 from public.user_blocks b where b.institution_id = c.institution_id
                    and b.blocker_id = auth.uid() and b.blocked_id = m.user_id)
  order by m.is_admin desc, m.joined_at, m.user_id;
end $$;

-- Reading -----------------------------------------------------------------------------------------------------------

-- The caller's conversations: 'mine' (their own), 'requests' (direct requests to answer) or 'school' (the school
-- inbox, for messages.school).
create function public.list_conversations(p_inst uuid, p_box text default 'mine')
returns table (
  id uuid, kind public.conversation_kind, title text, staff_run boolean, other_user_id uuid, other_profile_id uuid,
  last_message_at timestamptz, last_body text, last_mine boolean, last_system text, unread int, muted boolean,
  request_state public.message_request_state, member_count int
)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_school text;
begin
  if auth.uid() is null or not public.is_member(p_inst) or not public.messaging_on(p_inst, 'school') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_box = 'school' and not public.has_permission(p_inst, 'messages.school') then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  select name into v_school from public.institutions where institutions.id = p_inst;
  return query
  with mine as (
    select c.*, m.last_read_at as read_at, m.joined_at, m.muted_until, m.request_state as req
    from public.conversations c
    join public.conversation_members m on m.conversation_id = c.id and m.user_id = auth.uid() and m.left_at is null
    where p_box in ('mine', 'requests') and c.institution_id = p_inst
      and public.messaging_on(p_inst, c.kind, c.staff_run)
      and case when p_box = 'requests' then m.request_state = 'pending'
               else m.request_state in ('none', 'accepted') end
    union all
    select c.*, c.school_last_read_at, c.created_at, null::timestamptz, 'none'::public.message_request_state
    from public.conversations c
    where p_box = 'school' and c.institution_id = p_inst and c.kind = 'school'
  ), shaped as (
    select x.*,
      case when x.kind = 'direct' then (select m2.user_id from public.conversation_members m2
                                         where m2.conversation_id = x.id and m2.user_id <> auth.uid() limit 1)
           when x.kind = 'school' and p_box = 'school' then x.subject_user_id end as other
    from mine x
  )
  select s.id, s.kind,
    case s.kind when 'group' then s.name
                when 'school' then case when p_box = 'school'
                                        then coalesce(public.person_name(p_inst, s.other), '') else v_school end
                else coalesce(public.person_name(p_inst, s.other), '') end,
    s.staff_run, s.other,
    (select p.id from public.alumni_profiles p where p.institution_id = p_inst and p.user_id = s.other
       and p.status = 'active' and p.visibility = 'members' limit 1),
    s.last_message_at,
    lm.body, lm.sender_id = auth.uid() and not lm.sent_as_school, lm.system_event,
    (select count(*)::int from public.messages u
     where u.conversation_id = s.id and u.system_event is null and u.deleted_at is null
       and u.created_at > coalesce(s.read_at, s.joined_at - interval '1 second')
       and case when p_box = 'school' then not u.sent_as_school
                else u.sender_id is distinct from auth.uid() or u.sent_as_school end
       and (s.kind <> 'school' or p_box = 'school' or u.sent_as_school)),
    coalesce(s.muted_until > now(), false), s.req,
    (select count(*)::int from public.conversation_members m3 where m3.conversation_id = s.id and m3.left_at is null)
  from shaped s
  left join lateral (
    select l.body, l.sender_id, l.sent_as_school, l.system_event from public.messages l
    where l.conversation_id = s.id and (s.kind <> 'group' or l.created_at >= s.joined_at)
    order by l.created_at desc limit 1
  ) lm on true
  where not (s.kind = 'direct' and exists (select 1 from public.user_blocks b where b.institution_id = p_inst
                                           and b.blocker_id = auth.uid() and b.blocked_id = s.other))
  order by s.last_message_at desc
  limit 200;
end $$;

-- One conversation's header and what the caller may do in it.
create function public.get_conversation(p_conv uuid)
returns table (
  id uuid, institution_id uuid, kind public.conversation_kind, title text, description text, staff_run boolean,
  announcements_only boolean, as_staff boolean, is_admin boolean, can_send boolean, request_state public.message_request_state,
  other_user_id uuid, other_profile_id uuid, member_count int, muted_until timestamptz, seen_at timestamptz,
  blocked boolean
)
language plpgsql stable security definer set search_path = '' as $$
declare
  c public.conversations := public.assert_conversation(p_conv);
  v_access text := public.conversation_access(p_conv);
  me public.conversation_members;
  v_other uuid;
  v_seen timestamptz;
  v_blocked boolean := false;
  v_send boolean := true;
begin
  select * into me from public.conversation_members m where m.conversation_id = c.id and m.user_id = auth.uid();
  if c.kind = 'direct' then
    select m.user_id into v_other from public.conversation_members m
    where m.conversation_id = c.id and m.user_id <> auth.uid() limit 1;
    v_blocked := public.blocked_between(c.institution_id, auth.uid(), v_other);
    v_send := not v_blocked and me.request_state <> 'pending'
      and public.is_active_alumnus(c.institution_id, v_other);
    if (select s.show_seen from public.my_message_settings(c.institution_id) s)
       and coalesce((select ms.show_seen from public.message_settings ms
                     where ms.user_id = v_other and ms.institution_id = c.institution_id), true) then
      select m.last_read_at into v_seen from public.conversation_members m
      where m.conversation_id = c.id and m.user_id = v_other and m.request_state <> 'pending';
    end if;
  elsif c.kind = 'school' then
    v_other := case when v_access = 'staff' then c.subject_user_id end;
    v_send := public.is_active_alumnus(c.institution_id, c.subject_user_id);
    if v_access = 'staff' then
      if coalesce((select ms.show_seen from public.message_settings ms
                   where ms.user_id = c.subject_user_id and ms.institution_id = c.institution_id), true) then
        select m.last_read_at into v_seen from public.conversation_members m
        where m.conversation_id = c.id and m.user_id = c.subject_user_id;
      end if;
    elsif coalesce(me.user_id is not null, false)
          and (select s.show_seen from public.my_message_settings(c.institution_id) s) then
      v_seen := c.school_last_read_at;
    end if;
  else
    v_send := not c.announcements_only or public.is_group_admin(c);
  end if;
  return query select c.id, c.institution_id, c.kind,
    case c.kind when 'group' then c.name
                when 'school' then case when v_access = 'staff'
                  then coalesce(public.person_name(c.institution_id, c.subject_user_id), '')
                  else (select i.name from public.institutions i where i.id = c.institution_id) end
                else coalesce(public.person_name(c.institution_id, v_other), '') end,
    c.description, c.staff_run, c.announcements_only, v_access = 'staff',
    c.kind = 'group' and public.is_group_admin(c), v_send, coalesce(me.request_state, 'none'),
    v_other,
    (select p.id from public.alumni_profiles p where p.institution_id = c.institution_id and p.user_id = v_other
       and p.status = 'active' and p.visibility = 'members' limit 1),
    (select count(*)::int from public.conversation_members m where m.conversation_id = c.id and m.left_at is null),
    me.muted_until, v_seen, v_blocked;
end $$;

-- Messages, newest first, 50 at a time (p_before pages back). Groups show what was sent since the caller joined.
create function public.get_messages(p_conv uuid, p_before timestamptz default null, p_limit int default 50)
returns table (
  id uuid, sender_id uuid, sender_name text, sent_as_school boolean, mine boolean, body text,
  system_event text, system_user_name text, created_at timestamptz, edited_at timestamptz, deleted boolean
)
language plpgsql stable security definer set search_path = '' as $$
declare
  c public.conversations := public.assert_conversation(p_conv);
  v_since timestamptz;
begin
  if c.kind = 'group' then
    select m.joined_at into v_since from public.conversation_members m
    where m.conversation_id = c.id and m.user_id = auth.uid();
  end if;
  return query
  select msg.id, msg.sender_id,
    case when msg.sender_id is null then null
         -- Staff replying for the school show their first name only.
         when msg.sent_as_school then split_part(coalesce(public.person_name(c.institution_id, msg.sender_id), ''), ' ', 1)
         else public.person_name(c.institution_id, msg.sender_id) end,
    msg.sent_as_school,
    msg.sender_id = auth.uid() and (msg.sent_as_school = (public.conversation_access(p_conv) = 'staff')),
    msg.body, msg.system_event,
    case when msg.system_user_id is not null then public.person_name(c.institution_id, msg.system_user_id) end,
    msg.created_at, msg.edited_at, msg.deleted_at is not null
  from public.messages msg
  where msg.conversation_id = c.id
    and (v_since is null or msg.created_at >= v_since)
    and (p_before is null or msg.created_at < p_before)
  order by msg.created_at desc, msg.id desc
  limit least(greatest(coalesce(p_limit, 50), 1), 100);
end $$;

-- How many conversations have unread messages, for the nav (the caller's own, plus the school inbox for staff).
create function public.unread_conversation_count(p_inst uuid) returns int
language plpgsql stable security definer set search_path = '' as $$
declare
  v_n int := 0;
begin
  if auth.uid() is null or not public.is_member(p_inst) or not public.messaging_on(p_inst, 'school') then
    return 0;
  end if;
  select count(*) into v_n from public.list_conversations(p_inst, 'mine') l where l.unread > 0;
  v_n := v_n + (select count(*) from public.list_conversations(p_inst, 'requests'));
  if public.has_permission(p_inst, 'messages.school') then
    v_n := v_n + (select count(*) from public.list_conversations(p_inst, 'school') l where l.unread > 0);
  end if;
  return v_n;
end $$;

-- Writing -----------------------------------------------------------------------------------------------------------

create function public.send_message(p_conv uuid, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  c public.conversations := public.assert_conversation(p_conv);
  v_staff boolean := public.conversation_access(p_conv) = 'staff';
  v_body text := trim(coalesce(p_body, ''));
  v_id uuid;
  v_can boolean;
  v_school text;
  r record;
begin
  select g.can_send into v_can from public.get_conversation(p_conv) g;
  if not v_can then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if length(v_body) not between 1 and 4000 then
    raise exception 'a message is 1 to 4000 characters' using errcode = '22023';
  end if;
  if (select count(*) from public.messages
      where sender_id = auth.uid() and created_at > now() - interval '1 minute') >= 30 then
    raise exception 'too many messages, wait a minute' using errcode = '54000';
  end if;
  insert into public.messages (conversation_id, institution_id, sender_id, sent_as_school, body)
  values (c.id, c.institution_id, auth.uid(), v_staff, v_body)
  returning id into v_id;
  update public.conversations
  set last_message_at = now(), school_last_read_at = case when v_staff then now() else school_last_read_at end
  where id = c.id;
  update public.conversation_members set last_read_at = now() where conversation_id = c.id and user_id = auth.uid();

  -- Notify: each other member who hasn't muted it, and for a message to the school, those who answer.
  select name into v_school from public.institutions where id = c.institution_id;
  for r in
    select m.user_id, m.request_state from public.conversation_members m
    where m.conversation_id = c.id and m.user_id <> auth.uid() and m.left_at is null
      and m.request_state <> 'declined' and coalesce(m.muted_until, '-infinity') <= now()
      and public.is_member(c.institution_id) and exists (
        select 1 from public.institution_memberships im where im.institution_id = c.institution_id
          and im.user_id = m.user_id and im.status = 'active')
      and not exists (select 1 from public.user_blocks b where b.institution_id = c.institution_id
                      and b.blocker_id = m.user_id and b.blocked_id = auth.uid())
  loop
    perform public.notify_message(c.institution_id, r.user_id,
      case when r.request_state = 'pending' then 'message_request' else 'message_received' end::public.notification_type,
      c.id, '/messages/' || c.id,
      case c.kind when 'school' then 'from_school' when 'direct' then 'direct'
                  else case when c.staff_run then 'staff_group' else 'group' end end,
      case c.kind when 'school' then v_school when 'group' then c.name end);
  end loop;
  if c.kind = 'school' and not v_staff then
    for r in select h.user_id from public.holders_of(c.institution_id, 'messages.school') as h (user_id)
             where h.user_id <> auth.uid() loop
      perform public.notify_message(c.institution_id, r.user_id, 'message_received', c.id, '/messages/' || c.id,
        'to_school', null);
    end loop;
  end if;
  perform public.broadcast_message_change(c.id, v_id, 'message');
  return v_id;
end $$;

-- Own text messages, within 15 minutes.
create function public.edit_message(p_message uuid, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  msg public.messages;
  v_body text := trim(coalesce(p_body, ''));
begin
  select * into msg from public.messages where id = p_message;
  perform public.assert_conversation(msg.conversation_id);
  if msg.sender_id is distinct from auth.uid() or msg.system_event is not null or msg.deleted_at is not null
     or msg.created_at < now() - interval '15 minutes' then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if length(v_body) not between 1 and 4000 then
    raise exception 'a message is 1 to 4000 characters' using errcode = '22023';
  end if;
  update public.messages set body = v_body, edited_at = now() where id = msg.id;
  perform public.broadcast_message_change(msg.conversation_id, msg.id, 'update');
end $$;

-- The sender deletes their own; a group admin any in their group. The text is erased at once.
create function public.delete_message(p_message uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  msg public.messages;
  c public.conversations;
begin
  select * into msg from public.messages where id = p_message;
  c := public.assert_conversation(msg.conversation_id);
  if msg.system_event is not null or msg.deleted_at is not null
     or not (msg.sender_id = auth.uid() or (c.kind = 'group' and public.is_group_admin(c))) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  update public.messages set body = null, deleted_at = now() where id = msg.id;
  update public.message_reports set status = 'removed', decided_by = auth.uid(), decided_at = now()
  where message_id = msg.id and status = 'open';
  perform public.broadcast_message_change(msg.conversation_id, msg.id, 'update');
end $$;

create function public.mark_conversation_read(p_conv uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.conversations := public.assert_conversation(p_conv);
begin
  if public.conversation_access(p_conv) = 'staff' then
    update public.conversations set school_last_read_at = now() where id = c.id;
  else
    update public.conversation_members set last_read_at = now()
    where conversation_id = c.id and user_id = auth.uid() and request_state <> 'pending';
  end if;
  update public.notifications set read_at = now()
  where user_id = auth.uid() and subject_id = c.id and type = 'message_received' and read_at is null;
  delete from public.push_outbox o using public.notifications n
  where o.notification_id = n.id and n.user_id = auth.uid() and n.subject_id = c.id and o.status = 'queued';
  perform public.broadcast_message_change(c.id, null, 'read');
end $$;

-- Mute until a time (null: unmute; 'infinity': always).
create function public.mute_conversation(p_conv uuid, p_until timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare
  c public.conversations := public.assert_conversation(p_conv);
begin
  update public.conversation_members set muted_until = p_until where conversation_id = c.id and user_id = auth.uid();
  if not found then
    raise exception 'not allowed' using errcode = '42501';
  end if;
end $$;

-- Blocking and reporting --------------------------------------------------------------------------------------------

create function public.block_user(p_inst uuid, p_user uuid, p_block boolean default true) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if auth.uid() is null or not public.is_member(p_inst) or p_user = auth.uid() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_block then
    if not public.is_active_alumnus(p_inst, p_user) and not exists (
         select 1 from public.institution_memberships where institution_id = p_inst and user_id = p_user) then
      raise exception 'not allowed' using errcode = '42501';
    end if;
    insert into public.user_blocks (institution_id, blocker_id, blocked_id) values (p_inst, auth.uid(), p_user)
    on conflict do nothing;
    -- A request from them goes away.
    update public.conversation_members m set request_state = 'declined'
    from public.conversations c
    where c.id = m.conversation_id and c.institution_id = p_inst and c.kind = 'direct'
      and m.user_id = auth.uid() and m.request_state = 'pending'
      and exists (select 1 from public.conversation_members o where o.conversation_id = c.id and o.user_id = p_user);
  else
    delete from public.user_blocks where institution_id = p_inst and blocker_id = auth.uid() and blocked_id = p_user;
  end if;
end $$;

create function public.my_blocks(p_inst uuid) returns table (user_id uuid, name text, blocked_at timestamptz)
language sql stable security definer set search_path = '' as $$
  select b.blocked_id, coalesce(public.person_name(p_inst, b.blocked_id), ''), b.created_at
  from public.user_blocks b
  where b.institution_id = p_inst and b.blocker_id = auth.uid() and public.is_member(p_inst)
  order by b.created_at desc;
$$;

create function public.report_message(p_message uuid, p_reason text default '') returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  msg public.messages;
  v_id uuid;
  r record;
begin
  select * into msg from public.messages where id = p_message;
  perform public.assert_conversation(msg.conversation_id);
  if msg.sender_id = auth.uid() or msg.system_event is not null or msg.deleted_at is not null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  insert into public.message_reports (institution_id, message_id, reporter_id, reason)
  values (msg.institution_id, msg.id, auth.uid(), left(trim(coalesce(p_reason, '')), 500))
  on conflict (message_id, reporter_id) do update set reason = excluded.reason
  returning id into v_id;
  for r in select h.user_id from public.holders_of(msg.institution_id, 'messages.moderate') as h (user_id) loop
    perform public.notify_message(msg.institution_id, r.user_id, 'message_report', null, '/admin/messages/reports',
      'report', null);
  end loop;
  return v_id;
end $$;

-- Moderators: the queue, each with the reported message and the 10 before it in its conversation (the only window
-- staff have into conversations they are not in).
create function public.message_reports_queue(p_inst uuid, p_status public.message_report_status default 'open')
returns table (
  id uuid, created_at timestamptz, reason text, status public.message_report_status, conversation_id uuid,
  conversation_kind public.conversation_kind, conversation_name text, message_id uuid, sender_id uuid,
  sender_name text, reporter_name text, context jsonb
)
language plpgsql stable security definer set search_path = '' as $$
begin
  perform public.assert_permission(p_inst, 'messages.moderate');
  return query
  select r.id, r.created_at, r.reason, r.status, c.id, c.kind, c.name, m.id, m.sender_id,
    coalesce(public.person_name(p_inst, m.sender_id), ''), coalesce(public.person_name(p_inst, r.reporter_id), ''),
    (select coalesce(jsonb_agg(jsonb_build_object(
              'id', x.id, 'sender_name', coalesce(public.person_name(p_inst, x.sender_id), ''),
              'sent_as_school', x.sent_as_school, 'body', x.body, 'system_event', x.system_event,
              'created_at', x.created_at, 'reported', x.id = m.id) order by x.created_at), '[]'::jsonb)
     from (select * from public.messages y
           where y.conversation_id = c.id and y.created_at <= m.created_at
           order by y.created_at desc limit 11) x)
  from public.message_reports r
  join public.messages m on m.id = r.message_id
  join public.conversations c on c.id = m.conversation_id
  where r.institution_id = p_inst and r.status = p_status
  order by r.created_at
  limit 200;
end $$;

-- 'remove' erases the message; 'remove_member' also takes the sender out of the group; 'dismiss' keeps it.
create function public.decide_message_report(p_report uuid, p_action text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  r public.message_reports;
  msg public.messages;
  c public.conversations;
begin
  select * into r from public.message_reports where id = p_report;
  if r.id is null then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  perform public.assert_permission(r.institution_id, 'messages.moderate');
  select * into msg from public.messages where id = r.message_id;
  select * into c from public.conversations where id = msg.conversation_id;
  if p_action in ('remove', 'remove_member') then
    update public.messages set body = null, deleted_at = coalesce(deleted_at, now()) where id = msg.id;
    if p_action = 'remove_member' and c.kind = 'group' and msg.sender_id is not null then
      update public.conversation_members set left_at = now(), is_admin = false
      where conversation_id = c.id and user_id = msg.sender_id and left_at is null;
      if found then
        insert into public.messages (conversation_id, institution_id, sender_id, system_event, system_user_id)
        values (c.id, c.institution_id, auth.uid(), 'removed', msg.sender_id);
        perform public.keep_a_group_admin(c.id);
      end if;
    end if;
    update public.message_reports set status = 'removed', decided_by = auth.uid(), decided_at = now()
    where message_id = msg.id and status = 'open';
    perform public.broadcast_message_change(c.id, msg.id, 'update');
  elsif p_action = 'dismiss' then
    update public.message_reports set status = 'dismissed', decided_by = auth.uid(), decided_at = now()
    where id = r.id;
  else
    raise exception 'unknown action' using errcode = '22023';
  end if;
  perform public.log_audit(r.institution_id, 'messages.report_' || p_action, 'message_report', r.id::text,
    jsonb_build_object('message_id', msg.id, 'sender_id', msg.sender_id));
end $$;

-- Privacy: erasure, export, retention ----------------------------------------------------------------------------

-- A deleted profile's messages at the school lose their text ("Former member"); its settings and blocks go.
create function public.erase_messages_on_profile_delete() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if old.user_id is null then
    return null;
  end if;
  update public.messages set body = null, deleted_at = coalesce(deleted_at, now())
  where institution_id = old.institution_id and sender_id = old.user_id and system_event is null;
  update public.conversation_members set left_at = coalesce(left_at, now())
  where institution_id = old.institution_id and user_id = old.user_id;
  delete from public.message_settings where institution_id = old.institution_id and user_id = old.user_id;
  delete from public.user_blocks
  where institution_id = old.institution_id and (blocker_id = old.user_id or blocked_id = old.user_id);
  return null;
end $$;
create trigger alumni_profiles_erase_messages after update of status on public.alumni_profiles
  for each row when (new.status = 'deleted' and old.status <> 'deleted')
  execute function public.erase_messages_on_profile_delete();

create or replace function public.export_my_data(p_inst uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_profile uuid;
  v_data jsonb;
begin
  select id into v_profile from public.alumni_profiles where institution_id = p_inst and user_id = auth.uid();
  select jsonb_build_object(
    'profile', (select to_jsonb(p) - 'institution_id' from public.alumni_profiles p where p.id = v_profile),
    'maiden_name', (select maiden_name from public.alumni_private where profile_id = v_profile),
    'school_student_id', (select school_student_id from public.alumni_private where profile_id = v_profile),
    'contact_channels', coalesce((select jsonb_agg(jsonb_build_object('type', type, 'value', value, 'is_public', is_public))
                         from public.profile_contact_channels where profile_id = v_profile), '[]'::jsonb),
    'education', coalesce((select jsonb_agg(to_jsonb(e) - 'institution_id' - 'profile_id')
                  from public.alumni_education e where e.profile_id = v_profile), '[]'::jsonb),
    'experience', coalesce((select jsonb_agg(to_jsonb(x) - 'institution_id' - 'profile_id')
                   from public.alumni_experience x where x.profile_id = v_profile), '[]'::jsonb),
    'yeshiva', coalesce((select jsonb_agg(to_jsonb(y) - 'institution_id' - 'profile_id' order by y.sort_order)
                from public.alumni_yeshiva y where y.profile_id = v_profile), '[]'::jsonb),
    'offers', coalesce((select jsonb_agg(o.key) from public.profile_offers po
               join public.offer_types o on o.id = po.offer_type_id where po.profile_id = v_profile), '[]'::jsonb),
    'consents', coalesce((select jsonb_agg(jsonb_build_object('document', document, 'version', version,
                   'accepted_at', accepted_at, 'withdrawn_at', withdrawn_at))
                 from public.consents where institution_id = p_inst and user_id = auth.uid()), '[]'::jsonb),
    'contacts_initiated', coalesce((select jsonb_agg(jsonb_build_object('recipient_profile_id', recipient_profile_id,
                   'channel', channel, 'at', created_at))
                 from public.contact_events where institution_id = p_inst and initiator_user_id = auth.uid()), '[]'::jsonb),
    'access_requests', coalesce((select jsonb_agg(to_jsonb(r) - 'institution_id' - 'user_id' - 'decided_by')
                 from public.access_requests r where r.institution_id = p_inst and r.user_id = auth.uid()), '[]'::jsonb),
    -- Their own messages (the text they wrote), whatever the school's switches say.
    'message_settings', (select jsonb_build_object('contact', s.contact, 'show_seen', s.show_seen)
                         from public.message_settings s where s.institution_id = p_inst and s.user_id = auth.uid()),
    'messages', coalesce((select jsonb_agg(jsonb_build_object('conversation_id', m.conversation_id,
                   'conversation_kind', c.kind, 'body', m.body, 'sent_at', m.created_at, 'edited_at', m.edited_at)
                   order by m.created_at)
                 from public.messages m join public.conversations c on c.id = m.conversation_id
                 where m.institution_id = p_inst and m.sender_id = auth.uid() and m.system_event is null
                   and m.body is not null), '[]'::jsonb)
  ) into v_data;
  if v_profile is null and v_data -> 'access_requests' = '[]'::jsonb then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  perform public.log_audit(p_inst, 'profile.data_exported', 'alumni_profile', v_profile::text);
  return v_data;
end $$;

-- Retention (ADR 0026): idle conversations after 2 years, decided reports after 1 year.
create function public.purge_messages() returns int
language plpgsql security definer set search_path = '' as $$
declare
  v_n int;
begin
  delete from public.message_reports where status <> 'open' and decided_at < now() - interval '1 year';
  delete from public.conversations where last_message_at < now() - interval '2 years';
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Grants ------------------------------------------------------------------------------------------------------------
revoke execute on function
  public.messages_erase_without_sender(),
  public.messaging_on(uuid, public.conversation_kind, boolean),
  public.message_contact_of(uuid, uuid),
  public.blocked_between(uuid, uuid, uuid),
  public.conversation_access(uuid),
  public.assert_conversation(uuid),
  public.assert_messaging(uuid, public.conversation_kind, boolean),
  public.message_notification_text(public.notification_type, public.locale, text, text, int),
  public.notify_message(uuid, uuid, public.notification_type, uuid, text, text, text),
  public.broadcast_message_change(uuid, uuid, text),
  public.add_group_members_internal(public.conversations, uuid[]),
  public.is_group_admin(public.conversations),
  public.keep_a_group_admin(uuid),
  public.erase_messages_on_profile_delete(),
  public.purge_messages()
from public, anon, authenticated;
grant execute on function public.purge_messages() to service_role;
-- Realtime evaluates the channel policy as the listener.
revoke execute on function public.can_listen(text) from public, anon;
grant execute on function public.can_listen(text) to authenticated;

revoke execute on function
  public.my_message_settings(uuid),
  public.set_message_settings(uuid, public.message_contact, boolean),
  public.set_school_messages(uuid, boolean, boolean),
  public.platform_school_messages(uuid),
  public.start_school_conversation(uuid, uuid),
  public.start_direct(uuid, uuid),
  public.answer_message_request(uuid, boolean),
  public.messageable_people(uuid, text, int),
  public.messageable_group_source(uuid, int, uuid),
  public.create_group(uuid, text, text, boolean, uuid[]),
  public.add_group_members(uuid, uuid[]),
  public.update_group(uuid, text, text, boolean),
  public.set_group_admin(uuid, uuid, boolean),
  public.remove_group_member(uuid, uuid),
  public.leave_group(uuid),
  public.group_members(uuid),
  public.list_conversations(uuid, text),
  public.get_conversation(uuid),
  public.get_messages(uuid, timestamptz, int),
  public.unread_conversation_count(uuid),
  public.send_message(uuid, text),
  public.edit_message(uuid, text),
  public.delete_message(uuid),
  public.mark_conversation_read(uuid),
  public.mute_conversation(uuid, timestamptz),
  public.block_user(uuid, uuid, boolean),
  public.my_blocks(uuid),
  public.report_message(uuid, text),
  public.message_reports_queue(uuid, public.message_report_status),
  public.decide_message_report(uuid, text)
from public, anon;
grant execute on function
  public.my_message_settings(uuid),
  public.set_message_settings(uuid, public.message_contact, boolean),
  public.set_school_messages(uuid, boolean, boolean),
  public.platform_school_messages(uuid),
  public.start_school_conversation(uuid, uuid),
  public.start_direct(uuid, uuid),
  public.answer_message_request(uuid, boolean),
  public.messageable_people(uuid, text, int),
  public.messageable_group_source(uuid, int, uuid),
  public.create_group(uuid, text, text, boolean, uuid[]),
  public.add_group_members(uuid, uuid[]),
  public.update_group(uuid, text, text, boolean),
  public.set_group_admin(uuid, uuid, boolean),
  public.remove_group_member(uuid, uuid),
  public.leave_group(uuid),
  public.group_members(uuid),
  public.list_conversations(uuid, text),
  public.get_conversation(uuid),
  public.get_messages(uuid, timestamptz, int),
  public.unread_conversation_count(uuid),
  public.send_message(uuid, text),
  public.edit_message(uuid, text),
  public.delete_message(uuid),
  public.mark_conversation_read(uuid),
  public.mute_conversation(uuid, timestamptz),
  public.block_user(uuid, uuid, boolean),
  public.my_blocks(uuid),
  public.report_message(uuid, text),
  public.message_reports_queue(uuid, public.message_report_status),
  public.decide_message_report(uuid, text)
to authenticated;
