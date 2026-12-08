-- direct_message_people: who an alumnus finds when searching the Messages inbox (ADR 0026, docs/design/messages.md
-- §2). Seed ids as 21_messages.test.sql: school H = aaaaaaaa-…01; 11111111-…01 school admin H, …02 alumnus H,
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
create function pg_temp.found(p_query text) returns boolean language sql as $$
  select exists (select 1 from public.direct_message_people('aaaaaaaa-0000-4000-8000-000000000001', p_query)
                 where profile_id = '22222222-2222-4222-8222-000000000005') $$;
grant execute on function pg_temp.found(text) to authenticated;

select ok(not has_function_privilege('anon', 'public.direct_message_people(uuid, text, int)', 'execute'),
  'visitors can''t search');
update public.alumni_profiles set visibility = 'members' where user_id = pg_temp.u('15');

select pg_temp.login(pg_temp.u('02'));
select throws_ok($$ select * from public.direct_message_people('aaaaaaaa-0000-4000-8000-000000000001', '') $$,
  '42501', null, 'with messages off, no search');
reset role;

select pg_temp.login(pg_temp.u('01'));
select public.set_school_messages('aaaaaaaa-0000-4000-8000-000000000001', true, true);
select throws_ok($$ select * from public.direct_message_people('aaaaaaaa-0000-4000-8000-000000000001', '') $$,
  '42501', null, 'staff who are not alumni can''t start direct messages');
reset role;

select pg_temp.login(pg_temp.u('15'));
select public.set_message_settings('aaaaaaaa-0000-4000-8000-000000000001', 'school');
reset role;
select pg_temp.login(pg_temp.u('02'));
select ok(not pg_temp.found(''), 'someone who allows only the school is not found');
reset role;

select pg_temp.login(pg_temp.u('15'));
select public.set_message_settings('aaaaaaaa-0000-4000-8000-000000000001', 'alumni');
reset role;
select set_config('test.fragment',
  lower(left(public.person_name('aaaaaaaa-0000-4000-8000-000000000001', pg_temp.u('15')), 3)), true);
select pg_temp.login(pg_temp.u('02'));
select ok(pg_temp.found(''), 'someone who allows alumni is found');
select ok(pg_temp.found(current_setting('test.fragment')), 'by part of their name');
select ok(not pg_temp.found('zzzz-nobody'), 'not by an unrelated query');
select ok(not exists (select 1 from public.direct_message_people('aaaaaaaa-0000-4000-8000-000000000001', '')
  where user_id = pg_temp.u('02')), 'never yourself');
select lives_ok($$ select public.start_direct('aaaaaaaa-0000-4000-8000-000000000001',
  '22222222-2222-4222-8222-000000000005') $$, 'a result can be messaged');
reset role;

select pg_temp.login(pg_temp.u('15'));
select public.set_message_settings('aaaaaaaa-0000-4000-8000-000000000001', 'nobody');
reset role;
select pg_temp.login(pg_temp.u('02'));
select ok(pg_temp.found(''), 'an existing conversation is still found after they close their messages');
reset role;

select pg_temp.login(pg_temp.u('15'));
select public.block_user('aaaaaaaa-0000-4000-8000-000000000001', pg_temp.u('02'), true);
reset role;
select pg_temp.login(pg_temp.u('02'));
select ok(not pg_temp.found(''), 'not once they blocked you');
reset role;

select pg_temp.login(pg_temp.u('05'));
select throws_ok($$ select * from public.direct_message_people('aaaaaaaa-0000-4000-8000-000000000001', '') $$,
  '42501', null, 'never from another school');
reset role;

select * from finish();
rollback;
