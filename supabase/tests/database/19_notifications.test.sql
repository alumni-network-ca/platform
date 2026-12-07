-- Notifications (EPIC-NOTIF, ADR 0025): who is notified of what, what they can read, push queuing per device and
-- preference, grouped counts, withdrawn reminders, leaving the school, and what only the server may call.
-- Seed ids as 01_isolation.test.sql: schools H = aaaaaaaa-…01, T = aaaaaaaa-…02; users 11111111-…01 school admin H,
-- …02 alumnus H (class of 1988), …04 reviewer H, …05 alumnus T, …07 school admin T, …15 active H alumnus (2019).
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
-- Notifications of a type for a person, as the server sees them.
create function pg_temp.got(p_user text, p_type text, p_subject text default null) returns int language sql as $$
  select count(*)::int from public.notifications
  where user_id = ('11111111-1111-4111-8111-0000000000' || p_user)::uuid and type::text = p_type
    and (p_subject is null or subject_id = pg_temp.id(p_subject));
$$;

-- Structure ---------------------------------------------------------------------------------------------------------
select ok((select relrowsecurity from pg_class where oid = 'public.notifications'::regclass), 'notifications have RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.push_subscriptions'::regclass), 'subscriptions have RLS');
select ok((select relrowsecurity from pg_class where oid = 'public.push_outbox'::regclass), 'the push outbox has RLS');
select ok(not has_column_privilege('authenticated', 'public.push_subscriptions', 'endpoint', 'select'),
  'nobody signed in reads a device''s endpoint');
select ok(not has_column_privilege('authenticated', 'public.push_subscriptions', 'p256dh', 'select'),
  'nor its keys');
select ok(not has_table_privilege('authenticated', 'public.push_outbox', 'select'), 'nor the push outbox');
select ok(not has_function_privilege('authenticated', 'public.claim_push_outbox(uuid, int)', 'execute'),
  'only the server claims pushes');
select ok(not has_function_privilege('authenticated',
  'public.notify(uuid, uuid, public.notification_type, uuid, text, text, text, timestamptz, uuid)', 'execute'),
  'nobody writes a notification directly');

-- Devices -------------------------------------------------------------------------------------------------------------
select pg_temp.login('11111111-1111-4111-8111-000000000002'); -- alumnus H
insert into ids values ('phone', public.save_push_subscription('aaaaaaaa-0000-4000-8000-000000000001',
  'https://push.test/phone-1', repeat('B', 87), repeat('a', 22), 'iPhone · Safari'));
select is((select label from public.push_subscriptions where id = pg_temp.id('phone')), 'iPhone · Safari',
  'an alumnus saves their phone and sees its label');
reset role;
select pg_temp.login('11111111-1111-4111-8111-000000000005'); -- alumnus T
select throws_ok(
  $$ select public.save_push_subscription('aaaaaaaa-0000-4000-8000-000000000001', 'https://push.test/x',
       repeat('B', 87), repeat('a', 22)) $$,
  '42501', null, 'nobody saves a device at a school they are not a member of'
);
select is((select count(*)::int from public.push_subscriptions), 0, 'nor sees another person''s devices');
reset role;
select pg_temp.login('11111111-1111-4111-8111-000000000002'); -- alumnus H
select throws_ok(
  $$ select public.save_push_subscription('aaaaaaaa-0000-4000-8000-000000000001', 'https://push.test/bad',
       'A' || repeat('B', 86), repeat('a', 22)) $$,
  '22023', null, 'a device whose p256dh is not an uncompressed P-256 point is refused'
);
select throws_ok(
  $$ select public.save_push_subscription('aaaaaaaa-0000-4000-8000-000000000001', 'https://push.test/bad',
       repeat('B', 87), repeat('a', 24)) $$,
  '22023', null, 'so is one whose auth secret is not 16 bytes'
);
select throws_ok(
  $$ select public.save_push_subscription('aaaaaaaa-0000-4000-8000-000000000001', 'https://push.test/bad',
       repeat('B', 86) || '!', repeat('a', 22)) $$,
  '22023', null, 'or that is not base64url'
);
reset role;
select pg_temp.login('11111111-1111-4111-8111-000000000001'); -- school admin H
insert into ids values ('admin-phone', public.save_push_subscription('aaaaaaaa-0000-4000-8000-000000000001',
  'https://push.test/admin-1', 'B' || repeat('C', 86), repeat('c', 22), 'Pixel · Chrome'));
reset role;

-- An alumnus's event: review, publication, answers -------------------------------------------------------------------
select pg_temp.login('11111111-1111-4111-8111-000000000002');
insert into ids values ('reunion', public.save_event('aaaaaaaa-0000-4000-8000-000000000001', null, 'other',
  'Class of 1988 reunion', '', now() + interval '30 days', now() + interval '30 days 4 hours', 'Le Windsor'));
select public.submit_event(pg_temp.id('reunion'), true);
reset role;
select is(pg_temp.got('01', 'event_pending', 'reunion'), 1, 'the school admin is told an event waits for review');
select is(pg_temp.got('04', 'event_pending', 'reunion'), 0, 'a reviewer, who cannot approve events, is not');
select is(pg_temp.got('02', 'event_pending', 'reunion'), 0, 'nor the alumnus who submitted it');
select is(
  (select title from public.notifications where type = 'event_pending' and subject_id = pg_temp.id('reunion')),
  'Event to review: Class of 1988 reunion', 'the title names the event, not who submitted it'
);
select is(
  (select link from public.notifications where type = 'event_pending' and subject_id = pg_temp.id('reunion')),
  '/admin/posts/events/' || pg_temp.id('reunion') || '/review', 'and opens its review'
);
select is(
  (select count(*)::int from public.push_outbox o join public.notifications n on n.id = o.notification_id
   where n.type = 'event_pending' and o.subscription_id = pg_temp.id('admin-phone')),
  1, 'the admin''s phone gets a push (on by default)'
);

select pg_temp.login('11111111-1111-4111-8111-000000000001');
select public.review_event(pg_temp.id('reunion'), true, null, true);
reset role;
select is(pg_temp.got('02', 'event_reviewed', 'reunion'), 1, 'the organizer is told the event is published');
select is(
  (select title from public.notifications where type = 'event_reviewed' and subject_id = pg_temp.id('reunion')),
  'Your event is published: Class of 1988 reunion', 'with the approved wording'
);
select is(pg_temp.got('05', 'event_published', 'reunion'), 0, 'an alumnus of another school hears nothing');
select is(
  (select count(*)::int from public.notifications n where n.type = 'event_published' and n.subject_id = pg_temp.id('reunion')),
  (select count(*)::int from public.email_outbox e where e.template_key = 'event_published' and e.subject_id = pg_temp.id('reunion')),
  'the audience notified is exactly the audience emailed'
);

-- A French reader.
insert into public.user_preferences (user_id, locale) values ('11111111-1111-4111-8111-000000000002', 'fr')
on conflict (user_id) do update set locale = 'fr';
select pg_temp.login('11111111-1111-4111-8111-000000000001');
insert into ids values ('party', public.save_event('aaaaaaaa-0000-4000-8000-000000000001', null, 'other',
  'Gala', '', now() + interval '20 days', now() + interval '20 days 3 hours', 'Gym'));
select public.submit_event(pg_temp.id('party'), true);
reset role;
select is(
  (select title from public.notifications where user_id = '11111111-1111-4111-8111-000000000002'
     and type = 'event_published' and subject_id = pg_temp.id('party')),
  'Nouvel événement : Gala', 'a French reader gets French'
);

-- Answers: the organizers hear, grouped; the reminder waits for its day.
select pg_temp.login('11111111-1111-4111-8111-000000000015');
select public.rsvp_event(pg_temp.id('reunion'), 'going');
reset role;
-- …15 is class of 2019: this event is for the whole school (audience 'school' by default).
select is(pg_temp.got('02', 'event_rsvp', 'reunion'), 1, 'the organizer is told someone answered');
select is(
  (select body from public.notifications where type = 'event_rsvp' and subject_id = pg_temp.id('reunion')),
  '1 nouvelle réponse', 'without saying who, in the organizer''s language'
);
select is(
  (select count(*)::int from public.push_outbox o join public.notifications n on n.id = o.notification_id
   where n.type = 'event_rsvp'),
  0, 'answers are not pushed by default'
);
select pg_temp.login('11111111-1111-4111-8111-000000000015');
select public.rsvp_event(pg_temp.id('reunion'), 'maybe');
reset role;
select is(
  (select count from public.notifications where type = 'event_rsvp' and subject_id = pg_temp.id('reunion')),
  2, 'a second answer grows the same unread notification'
);
select is(
  (select count(*)::int from public.notifications
   where user_id = '11111111-1111-4111-8111-000000000015' and type = 'event_reminder' and subject_id = pg_temp.id('reunion')
     and visible_at > now() + interval '27 days'),
  1, 'the reminder is written now and shows two days before'
);
select pg_temp.login('11111111-1111-4111-8111-000000000015');
select is(
  (select count(*)::int from public.notifications where type = 'event_reminder'),
  0, 'and cannot be read before then'
);
select public.rsvp_event(pg_temp.id('reunion'), 'declined');
reset role;
select is(pg_temp.got('15', 'event_reminder', 'reunion'), 0, 'can''t go withdraws the reminder');

-- Preferences: pushing answers once the organizer asks for it.
select pg_temp.login('11111111-1111-4111-8111-000000000002');
select public.set_notification_push('aaaaaaaa-0000-4000-8000-000000000001', 'event_rsvp', true);
select is(
  (select push from public.my_notification_settings('aaaaaaaa-0000-4000-8000-000000000001') where type = 'event_rsvp'),
  true, 'the organizer turns answers on'
);
select is(
  (select push from public.my_notification_settings('aaaaaaaa-0000-4000-8000-000000000001') where type = 'post_published'),
  false, 'school news is off by default'
);
reset role;
select pg_temp.login('11111111-1111-4111-8111-000000000015');
select public.rsvp_event(pg_temp.id('reunion'), 'going');
reset role;
select is(
  (select count(*)::int from public.push_outbox o join public.notifications n on n.id = o.notification_id
   where n.type = 'event_rsvp' and o.subscription_id = pg_temp.id('phone') and o.status = 'queued'),
  1, 'then the next answer is pushed to their phone, once'
);

-- Reading ------------------------------------------------------------------------------------------------------------
select pg_temp.login('11111111-1111-4111-8111-000000000002');
select ok(public.unread_notification_count('aaaaaaaa-0000-4000-8000-000000000001') >= 2, 'the organizer has unread notifications');
select ok((select bool_and(user_id = '11111111-1111-4111-8111-000000000002') from public.notifications), 'and reads only their own');
select ok(public.mark_notifications_read('aaaaaaaa-0000-4000-8000-000000000001') >= 2, 'marks them all read');
select is(public.unread_notification_count('aaaaaaaa-0000-4000-8000-000000000001'), 0, 'none left unread');
select throws_ok(
  $$ update public.notifications set read_at = null $$, '42501', null, 'and cannot change them directly'
);
reset role;
select pg_temp.login('11111111-1111-4111-8111-000000000005'); -- alumnus T
select is((select count(*)::int from public.notifications), 0, 'another school''s alumnus reads nothing of school H');
select is(public.mark_notifications_read('aaaaaaaa-0000-4000-8000-000000000001'), 0, 'and marks nothing');
reset role;

-- Sign-ups -----------------------------------------------------------------------------------------------------------
insert into public.access_requests (institution_id, user_id, email, first_name, last_name, grad_year, status)
select 'aaaaaaaa-0000-4000-8000-000000000001', u.id, u.email, 'Test', 'Applicant', 2001, 'pending'
from auth.users u where u.id = '11111111-1111-4111-8111-000000000005'
on conflict do nothing;
select ok(pg_temp.got('04', 'access_received') = 1, 'the reviewer is told a sign-up waits');
select ok(pg_temp.got('01', 'access_received') = 1, 'so is the school admin');
select is(pg_temp.got('02', 'access_received'), 0, 'alumni are not');
select ok(
  (select title from public.notifications where type = 'access_received' and user_id = '11111111-1111-4111-8111-000000000004')
    ~ '^(New sign-up to review|[0-9]+ sign-ups to review|Nouvelle inscription à examiner|[0-9]+ inscriptions à examiner)$',
  'the title counts sign-ups and never names who asked'
);

-- A shared phone -----------------------------------------------------------------------------------------------------
select pg_temp.login('11111111-1111-4111-8111-000000000015');
select public.save_push_subscription('aaaaaaaa-0000-4000-8000-000000000001',
  'https://push.test/phone-1', 'B' || repeat('D', 86), repeat('d', 22), 'iPhone · Safari');
reset role;
select is(
  (select user_id from public.push_subscriptions where endpoint = 'https://push.test/phone-1'),
  '11111111-1111-4111-8111-000000000015'::uuid, 'a phone signed in by someone else now only notifies them'
);
select pg_temp.login('11111111-1111-4111-8111-000000000002');
select is(public.remove_push_subscription('https://push.test/phone-1'), 0, 'the previous person cannot remove it');
reset role;
select pg_temp.login('11111111-1111-4111-8111-000000000015');
select is(public.remove_push_subscription('https://push.test/phone-1'), 1, 'signing out removes it');
reset role;

-- The server ---------------------------------------------------------------------------------------------------------
set local role service_role;
select ok((select count(*) >= 1 and bool_and(badge >= 1) from public.claim_push_outbox(null, 100)),
  'the server claims due pushes, each with the recipient''s unread count for the app icon');
select public.finish_push(
  (select id from public.push_outbox where subscription_id = pg_temp.id('admin-phone') limit 1), false, 410);
select is((select count(*)::int from public.push_subscriptions where id = pg_temp.id('admin-phone')), 0,
  'a device the push service says is gone is forgotten');
reset role;

-- Leaving the school -------------------------------------------------------------------------------------------------
update public.institution_memberships set status = 'suspended'
where institution_id = 'aaaaaaaa-0000-4000-8000-000000000001' and user_id = '11111111-1111-4111-8111-000000000002';
select is(
  (select count(*)::int from public.notifications
   where institution_id = 'aaaaaaaa-0000-4000-8000-000000000001' and user_id = '11111111-1111-4111-8111-000000000002'),
  0, 'leaving the school deletes its notifications'
);

select * from finish();
rollback;
