-- Events and reunions (EVT-01..EVT-07, ADR 0023): who creates, who sees what (school, years, invite-only, status),
-- review, answers and capacity, what organizers see, cancellation, emails and the audit log.
-- Seed ids as 01_isolation.test.sql: schools H = aaaaaaaa-…01, T = aaaaaaaa-…02; users 11111111-…01 school admin H,
-- …02 alumnus H (class of 1988, visible profile), …04 reviewer H, …05 alumnus T, …06 system admin, …07 school
-- admin T, …15 active H alumnus (class of 2019, hidden profile).
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

create function pg_temp.login(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true),
         set_config('role', 'authenticated', true);
$$;
create temp table ids (name text primary key, id uuid);
grant all on ids to authenticated;
create function pg_temp.id(p text) returns uuid language sql as $$ select id from ids where name = p $$;
grant execute on function pg_temp.id(text) to authenticated;

-- Creating ---------------------------------------------------------------------------------------------------------
select pg_temp.login('11111111-1111-4111-8111-000000000004'); -- reviewer H
select throws_ok(
  $$ select public.save_event('aaaaaaaa-0000-4000-8000-000000000001', null, 'other', 'Game night', '',
       now() + interval '30 days', now() + interval '30 days 3 hours', 'Gym') $$,
  '42501', null, 'a reviewer cannot create an event'
);
reset role;
select pg_temp.login('11111111-1111-4111-8111-000000000005'); -- alumnus T
select throws_ok(
  $$ select public.save_event('aaaaaaaa-0000-4000-8000-000000000001', null, 'other', 'Game night', '',
       now() + interval '30 days', now() + interval '30 days 3 hours', 'Gym') $$,
  '42501', null, 'an alumnus of another school cannot create an event here'
);
reset role;

select pg_temp.login('11111111-1111-4111-8111-000000000002'); -- alumnus H, class of 1988
select throws_ok(
  $$ select public.save_event('aaaaaaaa-0000-4000-8000-000000000001', null, 'reunion', '2019 reunion', '',
       now() + interval '30 days', now() + interval '30 days 3 hours', 'Gym', null, null, null, null, 'years', '{2019}') $$,
  '22023', null, 'an alumnus cannot start a reunion for another class'
);
select throws_ok(
  $$ select public.save_event('aaaaaaaa-0000-4000-8000-000000000001', null, 'other', 'Old', '',
       now() - interval '1 day', now() + interval '1 hour', 'Gym') $$,
  '22023', null, 'an event must start in the future'
);
select throws_ok(
  $$ select public.save_event('aaaaaaaa-0000-4000-8000-000000000001', null, 'other', 'Nowhere', '',
       now() + interval '30 days', now() + interval '30 days 3 hours') $$,
  '22023', null, 'an event needs a place or an online link'
);
select throws_ok(
  $$ select public.save_event('aaaaaaaa-0000-4000-8000-000000000001', null, 'other', 'Tix', '',
       now() + interval '30 days', now() + interval '30 days 3 hours', 'Gym', null, null, 'http://tix.test/x') $$,
  '23514', null, 'an http ticket link is refused'
);
select throws_ok(
  $$ select public.save_event('aaaaaaaa-0000-4000-8000-000000000001', null, 'other', 'Online', '',
       now() + interval '30 days', now() + interval '30 days 3 hours', null, null, 'javascript:alert(1)') $$,
  '23514', null, 'a javascript: online link is refused'
);
select throws_ok(
  $$ select public.save_event('aaaaaaaa-0000-4000-8000-000000000001', null, 'other', 'Invite', '',
       now() + interval '30 days', now() + interval '30 days 3 hours', 'Gym', null, null, null, null, 'invite', '{}',
       '{}', array['11111111-1111-4111-8111-000000000005']::uuid[]) $$,
  '22023', null, 'an organizer cannot invite someone from another school'
);
insert into ids values ('reunion', public.save_event('aaaaaaaa-0000-4000-8000-000000000001', null, 'reunion',
  'Class of 1988 reunion', 'Drinks and stories', now() + interval '30 days', now() + interval '30 days 4 hours',
  'Le Windsor', '1170 Peel St', null, 'https://tix.test/1988', 150, 'years', '{1988}'));
select is((select status::text from public.events where id = pg_temp.id('reunion')), 'draft', 'a new event is a draft');
select is(
  (select array_agg(user_id) from public.event_organizers where event_id = pg_temp.id('reunion')),
  array['11111111-1111-4111-8111-000000000002']::uuid[], 'the alumnus who creates it organizes it'
);
select throws_ok(
  $$ insert into public.events (institution_id, kind, title, starts_at, ends_at, place_name)
     values ('aaaaaaaa-0000-4000-8000-000000000001', 'other', 'Direct', now() + interval '1 day', now() + interval '2 days', 'X') $$,
  '42501', null, 'nobody writes events directly'
);
reset role;

-- Who sees a draft or a pending event --------------------------------------------------------------------------
select pg_temp.login('11111111-1111-4111-8111-000000000015'); -- alumnus H, 2019
select is((select count(*)::int from public.events where id = pg_temp.id('reunion')), 0, 'another alumnus cannot see a draft');
reset role;
select pg_temp.login('11111111-1111-4111-8111-000000000001'); -- school admin H
select is((select count(*)::int from public.events where id = pg_temp.id('reunion')), 1, 'the school admin sees the draft');
reset role;
select pg_temp.login('11111111-1111-4111-8111-000000000007'); -- school admin T
select is((select count(*)::int from public.events where id = pg_temp.id('reunion')), 0, 'another school''s admin cannot see it');
select throws_ok($$ select public.submit_event(pg_temp.id('reunion')) $$, '42501', null, 'nor send it');
reset role;

select pg_temp.login('11111111-1111-4111-8111-000000000002');
select is(public.submit_event(pg_temp.id('reunion'))::text, 'pending', 'an alumnus''s event goes to review');
reset role;
select pg_temp.login('11111111-1111-4111-8111-000000000004'); -- reviewer H
select is((select count(*)::int from public.events where id = pg_temp.id('reunion')), 0, 'a reviewer cannot see a pending event');
select throws_ok($$ select public.review_event(pg_temp.id('reunion'), true) $$, '42501', null, 'a reviewer cannot approve');
reset role;

-- Review -------------------------------------------------------------------------------------------------------
select pg_temp.login('11111111-1111-4111-8111-000000000001');
select throws_ok($$ select public.review_event(pg_temp.id('reunion'), false, '  ') $$, '22023', null, 'a rejection needs a reason');
select lives_ok($$ select public.review_event(pg_temp.id('reunion'), false, 'Add the address') $$, 'the admin rejects with a reason');
reset role;
select is(
  (select count(*)::int from public.email_outbox where subject_id = pg_temp.id('reunion') and template_key = 'event_rejected'),
  1, 'the organizer is emailed the rejection'
);
select pg_temp.login('11111111-1111-4111-8111-000000000002');
select is((select review_reason from public.events where id = pg_temp.id('reunion')), 'Add the address', 'the organizer reads the reason');
select is(public.submit_event(pg_temp.id('reunion'))::text, 'pending', 'a rejected event can be sent again');
reset role;
select pg_temp.login('11111111-1111-4111-8111-000000000001');
select lives_ok($$ select public.review_event(pg_temp.id('reunion'), true, null, true) $$, 'the admin approves');
reset role;
select is((select status::text from public.events where id = pg_temp.id('reunion')), 'published', 'approval publishes');
select is(
  (select count(*)::int from public.email_outbox where subject_id = pg_temp.id('reunion') and template_key = 'event_approved'),
  1, 'the organizer is emailed the approval'
);
select is(
  (select count(*)::int from public.email_outbox where subject_id = pg_temp.id('reunion') and template_key = 'event_published'
     and to_user_id = '11111111-1111-4111-8111-000000000002'),
  0, 'the audience notice leaves the organizers out'
);

-- Audience: graduation years ------------------------------------------------------------------------------------
select pg_temp.login('11111111-1111-4111-8111-000000000015'); -- class of 2019
select is((select count(*)::int from public.events where id = pg_temp.id('reunion')), 0, 'an alumnus outside the class cannot see the reunion');
select throws_ok($$ select public.rsvp_event(pg_temp.id('reunion'), 'going') $$, '42501', null, 'nor answer it');
select throws_ok($$ select * from public.event_attendees(pg_temp.id('reunion')) $$, '42501', null, 'nor list who is going');
reset role;
select pg_temp.login('11111111-1111-4111-8111-000000000002');
select is((select grad_year from public.my_class_summary('aaaaaaaa-0000-4000-8000-000000000001')), 1988, 'the class helper knows the caller''s class');
select is((select has_reunion from public.my_class_summary('aaaaaaaa-0000-4000-8000-000000000001')), true, 'and that a reunion is planned');
reset role;

-- A school admin's event publishes at once, for the whole school ------------------------------------------------
select pg_temp.login('11111111-1111-4111-8111-000000000001');
insert into ids values ('party', public.save_event('aaaaaaaa-0000-4000-8000-000000000001', null, 'other',
  'Hanukkah party', 'Latkes', now() + interval '20 days', now() + interval '20 days 3 hours', 'Gym', null, null, null, 3));
select is(public.submit_event(pg_temp.id('party'), true)::text, 'published', 'an admin''s event publishes at once');
select is((select count(*)::int from public.event_organizers where event_id = pg_temp.id('party')), 0, 'organized by the school');
reset role;
select is(
  (select count(*)::int from public.email_outbox where subject_id = pg_temp.id('party') and template_key = 'event_published'),
  (select count(*)::int from public.institution_memberships m
   join public.alumni_profiles p on p.institution_id = m.institution_id and p.user_id = m.user_id
     and p.status = 'active' and p.onboarding_completed_at is not null
   where m.institution_id = 'aaaaaaaa-0000-4000-8000-000000000001' and m.role = 'alumni' and m.status = 'active'),
  'the audience notice goes to every active, onboarded alumnus'
);
select pg_temp.login('11111111-1111-4111-8111-000000000015');
select is((select count(*)::int from public.events where id = pg_temp.id('party')), 1, 'every alumnus of the school sees it');
reset role;
select pg_temp.login('11111111-1111-4111-8111-000000000004');
select is((select count(*)::int from public.events where id = pg_temp.id('party')), 1, 'a reviewer reads published events');
select throws_ok($$ select public.rsvp_event(pg_temp.id('party'), 'going') $$, '42501', null, 'but staff are not the audience and cannot answer');
reset role;
select pg_temp.login('11111111-1111-4111-8111-000000000005');
select is((select count(*)::int from public.events where id = pg_temp.id('party')), 0, 'an alumnus of another school does not');
select throws_ok($$ select public.rsvp_event(pg_temp.id('party'), 'going') $$, '42501', null, 'and cannot answer');
reset role;
select pg_temp.login('11111111-1111-4111-8111-000000000006');
select is((select count(*)::int from public.events where id = pg_temp.id('party')), 0, 'a system admin without a grant does not');
reset role;

-- Answers and capacity (3 places) ------------------------------------------------------------------------------
select pg_temp.login('11111111-1111-4111-8111-000000000015');
select lives_ok($$ select public.rsvp_event(pg_temp.id('party'), 'going', 2, 'Two friends') $$, 'an alumnus answers going with two guests');
reset role;
select is(
  (select count(*)::int from public.email_outbox where subject_id = pg_temp.id('party') and template_key = 'event_rsvp'
     and to_user_id = '11111111-1111-4111-8111-000000000015'),
  1, 'the answer is confirmed by email'
);
select is(
  (select next_attempt_at from public.email_outbox where subject_id = pg_temp.id('party') and template_key = 'event_reminder'
     and to_user_id = '11111111-1111-4111-8111-000000000015'),
  (select starts_at - interval '2 days' from public.events where id = pg_temp.id('party')),
  'one reminder is queued for two days before'
);
select pg_temp.login('11111111-1111-4111-8111-000000000002');
select throws_ok($$ select public.rsvp_event(pg_temp.id('party'), 'going') $$, '22023', 'the event is full', 'a full event refuses going');
select lives_ok($$ select public.rsvp_event(pg_temp.id('party'), 'maybe') $$, 'but maybe stays open');
select throws_ok($$ select public.rsvp_event(pg_temp.id('party'), 'maybe', 9) $$, '23514', null, 'at most five guests');
-- Someone who is not an organizer sees only the "going" people with visible profiles: 015's profile is hidden.
select is((select count(*)::int from public.event_attendees(pg_temp.id('party'))), 0, 'hidden profiles are not listed to other attendees');
select is((select count(*)::int from public.event_rsvps where event_id = pg_temp.id('party')), 1, 'an alumnus reads only their own answer');
select is((select going from public.event_counts(array[pg_temp.id('party')])), 1, 'counts: one going');
select is((select guests from public.event_counts(array[pg_temp.id('party')])), 2, 'counts: two guests');
select is((select maybe from public.event_counts(array[pg_temp.id('party')])), 1, 'counts: one maybe');
reset role;
select pg_temp.login('11111111-1111-4111-8111-000000000001');
select is((select count(*)::int from public.event_attendees(pg_temp.id('party'))), 2, 'the admin sees every answer');
select is(
  (select name from public.event_attendees(pg_temp.id('party')) where user_id = '11111111-1111-4111-8111-000000000015'),
  null, 'but not the name of a hidden profile'
);
select is(
  (select note from public.event_attendees(pg_temp.id('party')) where user_id = '11111111-1111-4111-8111-000000000015'),
  'Two friends', 'with the note and guests'
);
select isnt(
  (select name from public.event_attendees(pg_temp.id('party')) where user_id = '11111111-1111-4111-8111-000000000002'),
  null, 'a visible profile is named'
);
reset role;
select pg_temp.login('11111111-1111-4111-8111-000000000015');
select lives_ok($$ select public.rsvp_event(pg_temp.id('party'), 'declined') $$, 'changing to can''t go');
reset role;
select is(
  (select count(*)::int from public.email_outbox where subject_id = pg_temp.id('party') and template_key = 'event_reminder'
     and to_user_id = '11111111-1111-4111-8111-000000000015' and status = 'queued'),
  0, 'drops the reminder'
);
select pg_temp.login('11111111-1111-4111-8111-000000000002');
select lives_ok($$ select public.rsvp_event(pg_temp.id('party'), 'going', 1) $$, 'a place freed up is taken');
reset role;

-- Edits by someone else, cancellation, deletion ------------------------------------------------------------------
select pg_temp.login('11111111-1111-4111-8111-000000000015');
select throws_ok($$ select public.cancel_event(pg_temp.id('reunion')) $$, '42501', null, 'an alumnus cannot cancel someone else''s event');
select throws_ok(
  $$ select public.save_event('aaaaaaaa-0000-4000-8000-000000000001', pg_temp.id('reunion'), null, 'Hijacked', '',
       now() + interval '30 days', now() + interval '30 days 3 hours', 'Gym', null, null, null, null, 'years', '{1988}') $$,
  '42501', null, 'nor edit it'
);
reset role;
select pg_temp.login('11111111-1111-4111-8111-000000000002');
select lives_ok(
  $$ select public.save_event('aaaaaaaa-0000-4000-8000-000000000001', pg_temp.id('reunion'), null, 'Class of 1988 reunion',
       'Drinks', now() + interval '31 days', now() + interval '31 days 4 hours', 'Le Windsor', '1170 Peel St', null,
       'https://tix.test/1988', 150, 'years', '{1988}') $$,
  'the organizer edits their published event'
);
select is((select edited_after_review from public.events where id = pg_temp.id('reunion')), true, 'the edit is flagged for the school');
select throws_ok($$ select public.delete_event(pg_temp.id('reunion')) $$, '22023', null, 'a published event is not deleted');
reset role;

select pg_temp.login('11111111-1111-4111-8111-000000000001');
select is(public.cancel_event(pg_temp.id('party'), 'Snowstorm'), 1, 'cancelling emails the going and maybe answers, not can''t go');
reset role;
select is((select status::text from public.events where id = pg_temp.id('party')), 'cancelled', 'the event is cancelled');
select is(
  (select count(*)::int from public.email_outbox where subject_id = pg_temp.id('party') and template_key = 'event_reminder' and status = 'queued'),
  0, 'its reminders are dropped'
);
select pg_temp.login('11111111-1111-4111-8111-000000000015');
select is((select count(*)::int from public.events where id = pg_temp.id('party')), 1, 'a cancelled event stays visible');
select throws_ok($$ select public.rsvp_event(pg_temp.id('party'), 'going') $$, '42501', null, 'but takes no answers');
reset role;

select pg_temp.login('11111111-1111-4111-8111-000000000002');
insert into ids values ('draft', public.save_event('aaaaaaaa-0000-4000-8000-000000000001', null, 'other', 'Draft', '',
  now() + interval '40 days', now() + interval '40 days 2 hours', null, null, 'https://zoom.test/j/1'));
select lives_ok($$ select public.delete_event(pg_temp.id('draft')) $$, 'a draft is deleted');

-- A co-organizer cannot remove the creator.
insert into ids values ('shared', public.save_event('aaaaaaaa-0000-4000-8000-000000000001', null, 'other', 'Shared', '',
  now() + interval '40 days', now() + interval '40 days 2 hours', 'Gym', null, null, null, null, 'school', '{}',
  array['11111111-1111-4111-8111-000000000015']::uuid[]));
reset role;
select pg_temp.login('11111111-1111-4111-8111-000000000015');
select lives_ok(
  $$ select public.save_event('aaaaaaaa-0000-4000-8000-000000000001', pg_temp.id('shared'), null, 'Shared', '',
       now() + interval '40 days', now() + interval '40 days 2 hours', 'Gym') $$,
  'a co-organizer edits the event, dropping everyone from the list'
);
select ok(
  exists (select 1 from public.event_organizers where event_id = pg_temp.id('shared')
          and user_id = '11111111-1111-4111-8111-000000000002'),
  'the creator stays an organizer'
);
reset role;

-- An event whose start has passed while it waited is not approved (a rejection still works).
insert into public.events (id, institution_id, kind, title, starts_at, ends_at, place_name, status, submitted_at, created_by)
values ('e0e0e0e0-0000-4000-8000-000000000001', 'aaaaaaaa-0000-4000-8000-000000000001', 'other', 'Stale',
        now() - interval '1 hour', now() + interval '2 hours', 'Gym', 'pending', now() - interval '3 days',
        '11111111-1111-4111-8111-000000000002');
insert into ids values ('stale', 'e0e0e0e0-0000-4000-8000-000000000001');
select pg_temp.login('11111111-1111-4111-8111-000000000001');
select throws_ok($$ select public.review_event(pg_temp.id('stale'), true) $$, '22023', 'the event has already started',
  'an event that has started is not approved');
select lives_ok($$ select public.review_event(pg_temp.id('stale'), false, 'Too late') $$, 'but it can be rejected');
reset role;

-- A suspended organizer loses access at once (ADR 0005) --------------------------------------------------------------
update public.institution_memberships set status = 'suspended'
where institution_id = 'aaaaaaaa-0000-4000-8000-000000000001' and user_id = '11111111-1111-4111-8111-000000000002';
select pg_temp.login('11111111-1111-4111-8111-000000000002');
select is((select count(*)::int from public.events where id = pg_temp.id('reunion')), 0, 'a suspended organizer no longer sees their event');
select is((select count(*)::int from public.event_organizers where event_id = pg_temp.id('reunion')), 0, 'nor its organizers');
select throws_ok($$ select * from public.event_attendees(pg_temp.id('reunion')) $$, '42501', null, 'nor who answered');
select throws_ok($$ select public.cancel_event(pg_temp.id('reunion')) $$, '42501', null, 'nor changes it');
reset role;
update public.institution_memberships set status = 'active'
where institution_id = 'aaaaaaaa-0000-4000-8000-000000000001' and user_id = '11111111-1111-4111-8111-000000000002';

-- Invite-only -----------------------------------------------------------------------------------------------------
select pg_temp.login('11111111-1111-4111-8111-000000000001');
insert into ids values ('invite', public.save_event('aaaaaaaa-0000-4000-8000-000000000001', null, 'other', 'Board dinner', '',
  now() + interval '10 days', now() + interval '10 days 3 hours', 'Boardroom', null, null, null, null, 'invite', '{}',
  '{}', array['11111111-1111-4111-8111-000000000015']::uuid[]));
select is(public.submit_event(pg_temp.id('invite'))::text, 'published', 'the admin publishes an invite-only event');
reset role;
select pg_temp.login('11111111-1111-4111-8111-000000000002');
select is((select count(*)::int from public.events where id = pg_temp.id('invite')), 0, 'someone not invited cannot see it');
select is((select count(*)::int from public.event_invites where event_id = pg_temp.id('invite')), 0, 'nor who is invited');
reset role;
select pg_temp.login('11111111-1111-4111-8111-000000000015');
select is((select count(*)::int from public.events where id = pg_temp.id('invite')), 1, 'the invitee sees it');
select lives_ok($$ select public.rsvp_event(pg_temp.id('invite'), 'going') $$, 'and answers');
select is((select count(*)::int from public.event_attendees(pg_temp.id('invite'))), 0, 'an invitee never sees the other guests');
reset role;

-- Audit ------------------------------------------------------------------------------------------------------------
select is(
  (select array_agg(distinct action order by action) from public.audit_log
   where target_type = 'event' and target_id in (select id::text from ids)),
  array['event.approved', 'event.cancelled', 'event.created', 'event.deleted', 'event.published', 'event.rejected',
        'event.rsvp', 'event.submitted', 'event.updated'],
  'every status change and answer is audited'
);

select * from finish();
rollback;
