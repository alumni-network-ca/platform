-- Messages (EPIC-MSG, ADR 0026): the school's switches, each alumnus's contact choice, the three kinds of
-- conversation, who reads and sends what, requests, blocks, groups, reports, notifications, erasure and export.
-- Seed ids as 01_isolation.test.sql: schools H = aaaaaaaa-…01, T = aaaaaaaa-…02; users 11111111-…01 school admin H,
-- …02 alumnus H (class of 1988, published), …04 reviewer H, …05 alumnus T, …06 system admin, …07 school admin T,
-- …10 suspended alumnus H, …15 active H alumnus (2019, hidden profile).
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

create function pg_temp.login(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true),
         set_config('role', 'authenticated', true);
$$;
create function pg_temp.u(p text) returns uuid language sql as $$
  select ('11111111-1111-4111-8111-0000000000' || p)::uuid $$;
create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated, service_role;
create function pg_temp.id(p text) returns uuid language sql as $$ select id from ids where name = p $$;
grant execute on function pg_temp.id(text), pg_temp.u(text) to authenticated, service_role;

-- Structure ---------------------------------------------------------------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.messages'::regclass), 'messages have RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.conversations'::regclass), 'conversations have RLS');
select ok(not has_table_privilege('authenticated', 'public.messages', 'select'), 'nobody signed in reads the messages table');
select ok(not has_table_privilege('authenticated', 'public.conversations', 'select'), 'nor the conversations table');
select ok(not has_table_privilege('authenticated', 'public.message_reports', 'select'), 'nor reports');
select ok(not has_function_privilege('authenticated', 'public.purge_messages()', 'execute'), 'only the server purges');
select ok(not has_function_privilege('anon', 'public.send_message(uuid, text)', 'execute'), 'visitors send nothing');
select is((select messages_enabled from public.institutions where id = 'aaaaaaaa-0000-4000-8000-000000000001'), false,
  'a school starts with messages off');

-- The school's switches ----------------------------------------------------------------------------------------------
select pg_temp.login(pg_temp.u('02'));
select throws_ok($$ select public.start_school_conversation('aaaaaaaa-0000-4000-8000-000000000001') $$,
  '42501', null, 'with messages off, an alumnus can''t message the school');
reset role;
select pg_temp.login(pg_temp.u('04'));
select throws_ok($$ select public.set_school_messages('aaaaaaaa-0000-4000-8000-000000000001', true, true) $$,
  '42501', null, 'a reviewer can''t turn messages on');
reset role;
select pg_temp.login(pg_temp.u('07'));
select throws_ok($$ select public.set_school_messages('aaaaaaaa-0000-4000-8000-000000000001', true, true) $$,
  '42501', null, 'another school''s admin can''t either');
reset role;
select pg_temp.login(pg_temp.u('06'));
select lives_ok($$ select public.set_school_messages('aaaaaaaa-0000-4000-8000-000000000002', true, false) $$,
  'a platform admin turns messages on for a school');
reset role;
select is((select alumni_messages_enabled from public.institutions where id = 'aaaaaaaa-0000-4000-8000-000000000002'),
  false, 'with messages between alumni left off');
select pg_temp.login(pg_temp.u('01'));
select lives_ok($$ select public.set_school_messages('aaaaaaaa-0000-4000-8000-000000000001', true, false) $$,
  'a school admin turns messages on for their school');
select is(public.school_config('aaaaaaaa-0000-4000-8000-000000000001') -> 'messages',
  '{"enabled": true, "alumni": false}'::jsonb, 'the cached config carries the switches');
reset role;
select is((select count(*)::int from public.audit_log where action = 'school.messages_updated'), 2,
  'each change is audited');

-- Contact choice ------------------------------------------------------------------------------------------------------
select pg_temp.login(pg_temp.u('15'));
select is((select contact::text || '/' || chosen from public.my_message_settings('aaaaaaaa-0000-4000-8000-000000000001')),
  'nobody/false', 'nobody can contact an alumnus until they choose');
reset role;

-- An alumnus and the school -------------------------------------------------------------------------------------------
select pg_temp.login(pg_temp.u('02'));
insert into ids values ('school-02', public.start_school_conversation('aaaaaaaa-0000-4000-8000-000000000001'));
select is(public.start_school_conversation('aaaaaaaa-0000-4000-8000-000000000001'), pg_temp.id('school-02'),
  'an alumnus has one conversation with the school');
insert into ids values ('m1', public.send_message(pg_temp.id('school-02'), '  Hello, where are the yearbooks?  '));
select is((select body from public.get_messages(pg_temp.id('school-02')) limit 1), 'Hello, where are the yearbooks?',
  'they write to the school (trimmed)');
select throws_ok($$ select public.send_message(pg_temp.id('school-02'), '   ') $$, '22023', null, 'not an empty one');
select throws_ok($$ select public.send_message(pg_temp.id('school-02'), repeat('x', 4001)) $$, '22023', null,
  'nor one over 4000 characters');
select is((select title from public.list_conversations('aaaaaaaa-0000-4000-8000-000000000001') limit 1),
  'Herzliah High School', 'the alumnus sees the school''s name');
reset role;

select pg_temp.login(pg_temp.u('05'));
select throws_ok($$ select * from public.get_messages(pg_temp.id('school-02')) $$, '42501', null,
  'an alumnus of another school can''t read it');
reset role;
select pg_temp.login(pg_temp.u('06'));
select throws_ok($$ select * from public.get_messages(pg_temp.id('school-02')) $$, '42501', null,
  'nor a platform admin');
reset role;
select pg_temp.login(pg_temp.u('15'));
select throws_ok($$ select * from public.get_messages(pg_temp.id('school-02')) $$, '42501', null,
  'nor another alumnus of the same school');
reset role;

select is((select count(*)::int from public.notifications where user_id = pg_temp.u('04') and type = 'message_received'),
  1, 'the reviewer, who answers the school inbox, is notified');
select is((select title from public.notifications where user_id = pg_temp.u('04') and type = 'message_received'),
  'New message to the school', 'without the sender''s name or the text');
select is((select body from public.notifications where user_id = pg_temp.u('04') and type = 'message_received'),
  'From an alumnus', 'the text says who it is from, without a name');
select pg_temp.login(pg_temp.u('04'));
select is((select unread from public.list_conversations('aaaaaaaa-0000-4000-8000-000000000001', 'school')
           where id = pg_temp.id('school-02')), 1, 'the school inbox shows it unread');
select is((select title from public.list_conversations('aaaaaaaa-0000-4000-8000-000000000001', 'school')
           where id = pg_temp.id('school-02')),
  (select concat_ws(' ', coalesce(preferred_name, first_name), last_name) from public.alumni_profiles
   where user_id = pg_temp.u('02')), 'with the alumnus''s name');
select is(public.unread_notification_count('aaaaaaaa-0000-4000-8000-000000000001'),
  (select count(*)::int from public.notifications where user_id = pg_temp.u('04') and read_at is null
     and institution_id = 'aaaaaaaa-0000-4000-8000-000000000001' and type::text not like 'message_%'),
  'messages don''t count on the bell');
select is(public.unread_conversation_count('aaaaaaaa-0000-4000-8000-000000000001'), 1, 'Messages counts them');
insert into ids values ('m2', public.send_message(pg_temp.id('school-02'), 'In the library, second floor.'));
select is((select sent_as_school from public.get_messages(pg_temp.id('school-02')) where id = pg_temp.id('m2')), true,
  'staff answer as the school');
select is(public.unread_conversation_count('aaaaaaaa-0000-4000-8000-000000000001'), 0, 'answering reads it');
reset role;
select is((select title from public.notifications where user_id = pg_temp.u('02') and type = 'message_received'),
  'New message', 'the title leaves the school out: iOS already shows the app''s name');
select is((select body from public.notifications where user_id = pg_temp.u('02') and type = 'message_received'),
  'From the alumni office', 'the alumnus is notified that the school answered');
select pg_temp.login(pg_temp.u('02'));
select ok((select sender_name not like '% %' from public.get_messages(pg_temp.id('school-02')) where id = pg_temp.id('m2')),
  'and sees only the staff member''s first name');
select ok((select seen_at is not null from public.get_conversation(pg_temp.id('school-02'))),
  'and that the school has seen their message');
select lives_ok($$ select public.mark_conversation_read(pg_temp.id('school-02')) $$, 'reading it');
select is((select count(*)::int from public.notifications where user_id = pg_temp.u('02') and read_at is null
           and type = 'message_received'), 0, 'marks its notification read');
reset role;

-- Staff start a conversation only with alumni who allow the school ------------------------------------------------------
select pg_temp.login(pg_temp.u('01'));
select throws_ok($$ select public.start_school_conversation('aaaaaaaa-0000-4000-8000-000000000001', pg_temp.u('15')) $$,
  '42501', null, 'staff can''t message an alumnus who chose Nobody');
reset role;
select pg_temp.login(pg_temp.u('15'));
select lives_ok($$ select public.set_message_settings('aaaaaaaa-0000-4000-8000-000000000001', 'school') $$,
  'the alumnus allows the school');
reset role;
select pg_temp.login(pg_temp.u('01'));
select lives_ok($$ select public.start_school_conversation('aaaaaaaa-0000-4000-8000-000000000001', pg_temp.u('15')) $$,
  'now staff can');
select throws_ok($$ select public.start_school_conversation('aaaaaaaa-0000-4000-8000-000000000001', pg_temp.u('05')) $$,
  '42501', null, 'never with another school''s alumnus');
reset role;

-- Between alumni ---------------------------------------------------------------------------------------------------------
update public.alumni_profiles set visibility = 'members' where user_id = pg_temp.u('15');
select pg_temp.login(pg_temp.u('02'));
select throws_ok($$ select public.start_direct('aaaaaaaa-0000-4000-8000-000000000001', '22222222-2222-4222-8222-000000000005') $$,
  '42501', null, 'with messages between alumni off, no direct messages');
reset role;
select pg_temp.login(pg_temp.u('01'));
select public.set_school_messages('aaaaaaaa-0000-4000-8000-000000000001', true, true);
reset role;
select pg_temp.login(pg_temp.u('02'));
select throws_ok($$ select public.start_direct('aaaaaaaa-0000-4000-8000-000000000001', '22222222-2222-4222-8222-000000000005') $$,
  '42501', null, 'not to an alumnus who allows only the school');
reset role;
select pg_temp.login(pg_temp.u('15'));
select public.set_message_settings('aaaaaaaa-0000-4000-8000-000000000001', 'alumni');
reset role;
select pg_temp.login(pg_temp.u('02'));
insert into ids values ('direct', public.start_direct('aaaaaaaa-0000-4000-8000-000000000001',
  '22222222-2222-4222-8222-000000000005'));
select public.send_message(pg_temp.id('direct'), 'Hi! We were in the same class trip.');
reset role;
select is((select type::text from public.notifications where user_id = pg_temp.u('15') and subject_id = pg_temp.id('direct')),
  'message_request', 'the first message is a request');
select is((select count(*)::int from public.push_outbox o join public.notifications n on n.id = o.notification_id
           where n.user_id = pg_temp.u('15') and n.type = 'message_request'), 0, 'and requests don''t push');
select pg_temp.login(pg_temp.u('15'));
select is((select count(*)::int from public.list_conversations('aaaaaaaa-0000-4000-8000-000000000001', 'requests')), 1,
  'the recipient sees it in Requests');
select is((select count(*)::int from public.list_conversations('aaaaaaaa-0000-4000-8000-000000000001', 'mine')
           where kind = 'direct'), 0, 'not in the inbox');
select throws_ok($$ select public.send_message(pg_temp.id('direct'), 'Hi') $$, '42501', null,
  'they answer only after accepting');
select lives_ok($$ select public.answer_message_request(pg_temp.id('direct'), true) $$, 'they accept');
select lives_ok($$ select public.send_message(pg_temp.id('direct'), 'Of course, hi Ari!') $$, 'and answer');
reset role;
select pg_temp.login(pg_temp.u('02'));
select lives_ok($$ select public.block_user('aaaaaaaa-0000-4000-8000-000000000001', pg_temp.u('15')) $$,
  'an alumnus blocks another');
select ok(not (select can_send from public.get_conversation(pg_temp.id('direct'))), 'no one sends in a blocked chat');
reset role;
select pg_temp.login(pg_temp.u('15'));
select throws_ok($$ select public.send_message(pg_temp.id('direct'), 'Hello?') $$, '42501', null,
  'not even the blocked person');
select throws_ok($$ select public.start_direct('aaaaaaaa-0000-4000-8000-000000000001', '00000000-0000-4000-8000-000000000001') $$,
  '42501', null, 'who can''t start another one');
reset role;
select pg_temp.login(pg_temp.u('02'));
select public.block_user('aaaaaaaa-0000-4000-8000-000000000001', pg_temp.u('15'), false);
select is((select count(*)::int from public.my_blocks('aaaaaaaa-0000-4000-8000-000000000001')), 0, 'and unblocks');
select public.set_message_settings('aaaaaaaa-0000-4000-8000-000000000001', 'alumni', false);
reset role;
select pg_temp.login(pg_temp.u('15'));
select ok((select seen_at is null from public.get_conversation(pg_temp.id('direct'))),
  'someone who turned "Seen" off doesn''t share it');
reset role;

-- Groups ------------------------------------------------------------------------------------------------------------------
select pg_temp.login(pg_temp.u('01'));
insert into ids select 'group', g.id from public.create_group('aaaaaaaa-0000-4000-8000-000000000001', 'Class of 1988',
  'Reunion planning', true, array[pg_temp.u('02'), pg_temp.u('15'), pg_temp.u('10'), pg_temp.u('05')]) g;
select is((select member_count from public.get_conversation(pg_temp.id('group'))), 3,
  'staff add only active alumni of the school who allow it (and themselves)');
select lives_ok($$ select public.send_message(pg_temp.id('group'), 'Welcome everyone!') $$,
  'a group admin writes in an announcements-only group');
reset role;
select ok((select count(*) = 1 from public.audit_log where action = 'messages.group_created'), 'staff groups are audited');
select is((select title from public.notifications where user_id = pg_temp.u('02') and subject_id = pg_temp.id('group')),
  'New message', 'a group message has the plain title');
select is((select body from public.notifications where user_id = pg_temp.u('02') and subject_id = pg_temp.id('group')),
  'In Class of 1988', 'a school group is named in its notification');
select pg_temp.login(pg_temp.u('15'));
select throws_ok($$ select public.send_message(pg_temp.id('group'), 'Thanks') $$, '42501', null,
  'members don''t, in an announcements-only group');
reset role;
select pg_temp.login(pg_temp.u('01'));
select public.update_group(pg_temp.id('group'), 'Class of 1988', null, false);
reset role;
select pg_temp.login(pg_temp.u('02'));
insert into ids values ('rude', public.send_message(pg_temp.id('group'), 'Something rude'));
select throws_ok($$ select public.remove_group_member(pg_temp.id('group'), pg_temp.u('15')) $$, '42501', null,
  'a member who isn''t an admin removes nobody');
select ok((select bool_and(name <> '') from public.group_members(pg_temp.id('group')) where profile_id is not null),
  'members see each other''s names');
reset role;

select pg_temp.login(pg_temp.u('02'));
insert into ids select 'alumni-group', g.id from public.create_group('aaaaaaaa-0000-4000-8000-000000000001',
  'Hockey team', null, false, array[pg_temp.u('15')]) g;
select is((select member_count from public.get_conversation(pg_temp.id('alumni-group'))), 2,
  'an alumnus starts a group with alumni who allow alumni');
select public.send_message(pg_temp.id('alumni-group'), 'Game on Sunday?');
reset role;
select is((select title from public.notifications where user_id = pg_temp.u('15') and subject_id = pg_temp.id('alumni-group')),
  'New message', 'an alumni group has the plain title');
select is((select body from public.notifications where user_id = pg_temp.u('15') and subject_id = pg_temp.id('alumni-group')),
  'In a group', 'an alumni group isn''t named on the lock screen');
select pg_temp.login(pg_temp.u('01'));
select throws_ok($$ select * from public.get_messages(pg_temp.id('alumni-group')) $$, '42501', null,
  'staff can''t read an alumni group they are not in');
select throws_ok($$ select * from public.get_messages(pg_temp.id('direct')) $$, '42501', null,
  'nor a direct conversation');
reset role;

-- Reports --------------------------------------------------------------------------------------------------------------------
select pg_temp.login(pg_temp.u('15'));
select lives_ok($$ select public.report_message(pg_temp.id('rude'), 'Not okay') $$, 'a member reports a message');
select throws_ok($$ select public.report_message(pg_temp.id('m1')) $$, '42501', null,
  'not one in a conversation they can''t read');
reset role;
select pg_temp.login(pg_temp.u('04'));
select throws_ok($$ select * from public.message_reports_queue('aaaaaaaa-0000-4000-8000-000000000001') $$, '42501', null,
  'reviewers don''t moderate');
reset role;
select pg_temp.login(pg_temp.u('01'));
select is((select count(*)::int from public.message_reports_queue('aaaaaaaa-0000-4000-8000-000000000001') q,
                  jsonb_array_elements(q.context) e where (e ->> 'reported')::boolean), 1,
  'a moderator sees the reported message among the ones around it');
select lives_ok($$ select public.decide_message_report(
  (select id from public.message_reports_queue('aaaaaaaa-0000-4000-8000-000000000001') limit 1), 'remove_member') $$,
  'and removes it and its sender');
reset role;
select is((select body from public.messages where id = pg_temp.id('rude')), null, 'the text is erased');
select ok((select left_at is not null from public.conversation_members
           where conversation_id = pg_temp.id('group') and user_id = pg_temp.u('02')), 'the sender left the group');
select ok(exists (select 1 from public.audit_log where action = 'messages.report_remove_member'), 'audited');

-- Turning messages off hides, never deletes ------------------------------------------------------------------------------------
select pg_temp.login(pg_temp.u('01'));
select public.set_school_messages('aaaaaaaa-0000-4000-8000-000000000001', false, true);
reset role;
select is((select alumni_messages_enabled from public.institutions where id = 'aaaaaaaa-0000-4000-8000-000000000001'),
  false, 'messages between alumni go off with messages');
select pg_temp.login(pg_temp.u('02'));
select throws_ok($$ select * from public.list_conversations('aaaaaaaa-0000-4000-8000-000000000001') $$, '42501', null,
  'with messages off, nobody reads them');
select throws_ok($$ select public.send_message(pg_temp.id('school-02'), 'Hello?') $$, '42501', null, 'or sends');
select is(public.unread_conversation_count('aaaaaaaa-0000-4000-8000-000000000001'), 0, 'and the nav counts nothing');
reset role;
select ok((select count(*) > 0 from public.messages where conversation_id = pg_temp.id('school-02')), 'but they are kept');
select pg_temp.login(pg_temp.u('01'));
select public.set_school_messages('aaaaaaaa-0000-4000-8000-000000000001', true, false);
reset role;
select pg_temp.login(pg_temp.u('02'));
select is((select count(*)::int from public.get_messages(pg_temp.id('school-02'))), 2, 'and come back when it''s on again');
select throws_ok($$ select * from public.get_messages(pg_temp.id('direct')) $$, '42501', null,
  'direct messages stay hidden while messages between alumni are off');
reset role;

-- A suspended member loses access at once --------------------------------------------------------------------------------------
update public.institution_memberships set status = 'suspended'
where institution_id = 'aaaaaaaa-0000-4000-8000-000000000001' and user_id = pg_temp.u('15');
select pg_temp.login(pg_temp.u('15'));
select throws_ok($$ select * from public.list_conversations('aaaaaaaa-0000-4000-8000-000000000001') $$, '42501', null,
  'a suspended alumnus reads no messages');
reset role;
update public.institution_memberships set status = 'active'
where institution_id = 'aaaaaaaa-0000-4000-8000-000000000001' and user_id = pg_temp.u('15');

-- Export, erasure and retention ---------------------------------------------------------------------------------------------------
select pg_temp.login(pg_temp.u('02'));
select is(jsonb_array_length(public.export_my_data('aaaaaaaa-0000-4000-8000-000000000001') -> 'messages'), 3,
  'an alumnus''s export has the messages they wrote that still have text');
select lives_ok($$ select public.delete_my_profile('aaaaaaaa-0000-4000-8000-000000000001') $$, 'they delete their profile');
reset role;
select is((select count(*)::int from public.messages where sender_id = pg_temp.u('02') and body is not null), 0,
  'and their text is erased everywhere at the school');
update public.conversations set last_message_at = now() - interval '25 months' where id = pg_temp.id('alumni-group');
set local role service_role;
select ok(public.purge_messages() >= 1, 'a conversation idle for 2 years is deleted');
reset role;
select is((select count(*)::int from public.conversations where id = pg_temp.id('alumni-group')), 0, 'with its messages');

-- The wording on a lock screen: who it is from stays when several are grouped, in both languages.
select is((select body from public.message_notification_text('message_received', 'en', 'from_school', 'Herzliah', 12)),
  '12 new messages from the alumni office', 'grouped messages still say who they are from');
select is((select title from public.message_notification_text('message_received', 'fr', 'from_school', 'Herzliah', 1)),
  'Nouveau message', 'in French too');
select is((select body from public.message_notification_text('message_received', 'fr', 'from_school', 'Herzliah', 1)),
  'Du bureau des anciens', 'from the alumni office, in French');
select is((select body from public.message_notification_text('message_received', 'en', 'staff_group', 'Class of 1988', 3)),
  '3 new messages in Class of 1988', 'a grouped school-group message keeps the group''s name');

select * from finish();
rollback;
