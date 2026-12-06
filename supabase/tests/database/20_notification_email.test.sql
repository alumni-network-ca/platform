-- Email choices per notification type (ADR 0025 amendment): the switches, the sender skipping an email whose type
-- was turned off (when due, not when queued), account emails always going out, and stopping from the email itself.
-- Seed ids as 01_isolation.test.sql: school H = aaaaaaaa-…01; users 11111111-…02 alumnus H, …05 alumnus T,
-- …15 active H alumnus.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

create function pg_temp.login(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true),
         set_config('role', 'authenticated', true);
$$;
create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated, service_role;
create function pg_temp.id(p text) returns uuid language sql as $$ select id from ids where name = p $$;
grant execute on function pg_temp.id(text) to authenticated, service_role;
-- A due email to a person of school H.
create function pg_temp.queue(p_template text, p_user text, p_due interval default '-1 minute') returns uuid
language sql as $$
  insert into public.email_outbox (institution_id, template_key, locale, to_email, to_user_id, subject_id,
                                   next_attempt_at)
  values ('aaaaaaaa-0000-4000-8000-000000000001', p_template, 'en', p_user || '@example.test',
          ('11111111-1111-4111-8111-0000000000' || p_user)::uuid, gen_random_uuid(), now() + p_due)
  returning id;
$$;
create function pg_temp.status(p text) returns text language sql as $$
  select status::text from public.email_outbox where id = pg_temp.id(p)
$$;

-- What only the server may call --------------------------------------------------------------------------------------
select ok(not has_table_privilege('authenticated', 'public.notification_email_tokens', 'select'),
  'nobody signed in reads unsubscribe tokens');
select ok(not has_function_privilege('anon', 'public.stop_notification_email(uuid, public.notification_type)',
  'execute'), 'the unsubscribe page goes through the server');
select ok(not has_function_privilege('authenticated', 'public.notification_email_token(uuid, uuid)', 'execute'),
  'only the sender makes tokens');

-- The switches -------------------------------------------------------------------------------------------------------
select pg_temp.login('11111111-1111-4111-8111-000000000002'); -- alumnus H
select results_eq(
  $$ select type::text, push, email from public.my_notification_settings('aaaaaaaa-0000-4000-8000-000000000001')
     where type in ('event_published', 'post_published', 'event_rsvp') order by type::text $$,
  $$ values ('event_published', true, true), ('event_rsvp', false, null::boolean), ('post_published', false, true) $$,
  'by default every type that has an email comes by email, school news included; staff types have no email'
);
select public.set_notification_email('aaaaaaaa-0000-4000-8000-000000000001', 'post_published', false);
select public.set_notification_push('aaaaaaaa-0000-4000-8000-000000000001', 'post_published', true);
select results_eq(
  $$ select push, email from public.my_notification_settings('aaaaaaaa-0000-4000-8000-000000000001')
     where type = 'post_published' $$,
  $$ values (true, false) $$,
  'an alumnus turns school news emails off and its push on: each switch keeps the other'
);
select throws_ok(
  $$ select public.set_notification_email('aaaaaaaa-0000-4000-8000-000000000001', 'event_rsvp', true) $$,
  '22023', null, 'a type without an email has no email switch'
);
reset role;
select pg_temp.login('11111111-1111-4111-8111-000000000005'); -- alumnus T
select throws_ok(
  $$ select public.set_notification_email('aaaaaaaa-0000-4000-8000-000000000001', 'post_published', false) $$,
  '42501', null, 'nobody sets a switch at a school they are not a member of'
);
reset role;

-- The sender ---------------------------------------------------------------------------------------------------------
insert into ids values
  ('off', pg_temp.queue('post_published', '02')),
  ('on', pg_temp.queue('post_published', '15')),
  ('later', pg_temp.queue('post_published', '02', '1 day')),
  ('account', pg_temp.queue('access_approved', '02'));
set local role service_role;
select results_eq(
  $$ select id from public.claim_email_outbox(array['post_published', 'access_approved']) order by id $$,
  $$ select id from ids where name in ('on', 'account') order by id $$,
  'the sender sends school news to those who kept it, and account emails to everyone'
);
reset role;
select is(pg_temp.status('off'), 'opted_out', 'an email whose type was turned off is marked, never sent');
select is(pg_temp.status('later'), 'queued', 'one not due yet waits, so a reminder keeps following its event');
select public.set_notification_email('aaaaaaaa-0000-4000-8000-000000000001', 'post_published', true)
from (select pg_temp.login('11111111-1111-4111-8111-000000000002')) _;
reset role;
update public.email_outbox set next_attempt_at = now() - interval '1 minute' where id = pg_temp.id('later');
set local role service_role;
select results_eq(
  $$ select id from public.claim_email_outbox(array['post_published']) $$,
  $$ select pg_temp.id('later') $$,
  'turned back on before it is due, it goes out'
);
reset role;

-- Stopping from the email ------------------------------------------------------------------------------------------
set local role service_role;
insert into ids values ('token', public.notification_email_token('aaaaaaaa-0000-4000-8000-000000000001',
  '11111111-1111-4111-8111-000000000002'));
select is(public.notification_email_token('aaaaaaaa-0000-4000-8000-000000000001',
  '11111111-1111-4111-8111-000000000002'), pg_temp.id('token'), 'a person keeps one token per school');
select results_eq(
  $$ select institution_id, email from public.notification_email_link(pg_temp.id('token'), 'event_published') $$,
  $$ values ('aaaaaaaa-0000-4000-8000-000000000001'::uuid, true) $$,
  'the page learns the school and that the email is on, nothing about the person'
);
select ok(public.stop_notification_email(pg_temp.id('token'), 'event_published'), 'one tap stops it');
select results_eq(
  $$ select email from public.notification_email_link(pg_temp.id('token'), 'event_published') $$,
  $$ values (false) $$,
  'and the page then says so'
);
select ok(not public.stop_notification_email(gen_random_uuid(), 'event_published'), 'an unknown token does nothing');
select ok(not public.stop_notification_email(pg_temp.id('token'), 'event_rsvp'), 'nor a type without email');
select is((select count(*)::int from public.notification_email_link(gen_random_uuid(), 'event_published')), 0,
  'an unknown token shows nothing');
reset role;
select pg_temp.login('11111111-1111-4111-8111-000000000002');
select is(
  (select email from public.my_notification_settings('aaaaaaaa-0000-4000-8000-000000000001')
   where type = 'event_published'),
  false, 'the settings page shows the switch the email turned off'
);
reset role;

select * from finish();
rollback;
