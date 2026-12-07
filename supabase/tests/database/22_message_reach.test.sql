-- MSG-06: message_reach decides the "Message" buttons (ADR 0026, docs/design/messages.md §1). Seed ids as
-- 21_messages.test.sql: school H = aaaaaaaa-…01; 11111111-…01 school admin H, …02 alumnus H, …04 reviewer H,
-- …05 alumnus T, …15 alumnus H whose profile is 22222222-…05.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

create function pg_temp.login(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true),
         set_config('role', 'authenticated', true);
$$;
create function pg_temp.u(p text) returns uuid language sql as $$
  select ('11111111-1111-4111-8111-0000000000' || p)::uuid $$;
grant execute on function pg_temp.u(text) to authenticated;

select ok(not has_function_privilege('anon', 'public.message_reach(uuid, uuid)', 'execute'), 'visitors can''t ask');
update public.alumni_profiles set visibility = 'members' where user_id = pg_temp.u('15');

-- Messages off: no buttons.
select pg_temp.login(pg_temp.u('02'));
select is((select row(direct, school, user_id)::text from public.message_reach(
  'aaaaaaaa-0000-4000-8000-000000000001', '22222222-2222-4222-8222-000000000005')),
  row(false, false, null::uuid)::text, 'with messages off, no Message button');
reset role;

select pg_temp.login(pg_temp.u('01'));
select public.set_school_messages('aaaaaaaa-0000-4000-8000-000000000001', true, true);
select is((select school from public.message_reach('aaaaaaaa-0000-4000-8000-000000000001',
  '22222222-2222-4222-8222-000000000005')), false, 'staff get no button for an alumnus who chose Nobody');
reset role;

select pg_temp.login(pg_temp.u('15'));
select public.set_message_settings('aaaaaaaa-0000-4000-8000-000000000001', 'school');
reset role;
select pg_temp.login(pg_temp.u('02'));
select is((select direct from public.message_reach('aaaaaaaa-0000-4000-8000-000000000001',
  '22222222-2222-4222-8222-000000000005')), false, 'an alumnus gets none for someone who allows only the school');
select is((select school from public.message_reach('aaaaaaaa-0000-4000-8000-000000000001',
  '22222222-2222-4222-8222-000000000005')), false, 'and alumni never get the school''s button');
reset role;
select pg_temp.login(pg_temp.u('01'));
select is((select row(school, user_id)::text from public.message_reach('aaaaaaaa-0000-4000-8000-000000000001',
  '22222222-2222-4222-8222-000000000005')), row(true, pg_temp.u('15'))::text,
  'staff get the button, with whom to message, once the alumnus allows the school');
reset role;
select pg_temp.login(pg_temp.u('04'));
select is((select school from public.message_reach('aaaaaaaa-0000-4000-8000-000000000001',
  '22222222-2222-4222-8222-000000000005')), true, 'reviewers have the school inbox too');
reset role;

select pg_temp.login(pg_temp.u('15'));
select public.set_message_settings('aaaaaaaa-0000-4000-8000-000000000001', 'alumni');
reset role;
select pg_temp.login(pg_temp.u('02'));
select is((select direct from public.message_reach('aaaaaaaa-0000-4000-8000-000000000001',
  '22222222-2222-4222-8222-000000000005')), true, 'an alumnus who allows alumni gets a Message button');
reset role;
select pg_temp.login(pg_temp.u('15'));
select public.block_user('aaaaaaaa-0000-4000-8000-000000000001', pg_temp.u('02'), true);
reset role;
select pg_temp.login(pg_temp.u('02'));
select is((select direct from public.message_reach('aaaaaaaa-0000-4000-8000-000000000001',
  '22222222-2222-4222-8222-000000000005')), false, 'not once they blocked you');
reset role;
select pg_temp.login(pg_temp.u('05'));
select is((select row(direct, school)::text from public.message_reach('aaaaaaaa-0000-4000-8000-000000000001',
  '22222222-2222-4222-8222-000000000005')), row(false, false)::text, 'never from another school');
reset role;

select * from finish();
rollback;
