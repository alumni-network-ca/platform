-- Audit coverage (FND-12): each privileged RPC writes exactly one audit row with the expected action, raw
-- tokens never reach the log, and a new client RPC cannot ship without deciding whether it is audited.
-- Same seed ids as 01_isolation.test.sql. Append-only is checked in 00_structure.
begin;
create extension if not exists pgtap with schema extensions;
select no_plan();

create function pg_temp.login(p_uid uuid) returns void language sql as $$
  select set_config('request.jwt.claims', json_build_object('sub', p_uid, 'role', 'authenticated')::text, true),
         set_config('role', 'authenticated', true);
$$;

-- Runs p_sql as p_uid (or as the anon / service_role database role when p_uid is null) and returns the
-- actions of the audit rows it wrote, oldest first.
create function pg_temp.audited(p_sql text, p_uid uuid default null, p_role text default 'anon')
returns text[] language plpgsql as $$
declare
  v_mark bigint := coalesce((select max(id) from public.audit_log), 0);
begin
  if p_uid is null then
    perform set_config('request.jwt.claims', json_build_object('role', p_role)::text, true),
            set_config('role', p_role, true);
  else
    perform pg_temp.login(p_uid);
  end if;
  execute p_sql;
  reset role;
  return (select coalesce(array_agg(action order by id), '{}') from public.audit_log where id > v_mark);
end $$;

-- Sign-up queue ---------------------------------------------------------------------------------------
select is(
  pg_temp.audited($$ select public.request_access('aaaaaaaa-0000-4000-8000-000000000001', 'Olive', 'Outsider', null, 2004, null) $$,
                  '11111111-1111-4111-8111-000000000011'),
  array['access_request.created'], 'request_access writes one audit row'
);
select is(
  pg_temp.audited($$ select public.withdraw_access_request(
                       (select id from public.access_requests where user_id = auth.uid() and status = 'pending')) $$,
                  '11111111-1111-4111-8111-000000000011'),
  array['access_request.withdrawn'], 'withdraw_access_request writes one audit row'
);
select is(
  pg_temp.audited($$ select public.reply_to_info_request('33333333-3333-4333-8333-000000000003', 'Mr. Katz, 12B') $$,
                  '11111111-1111-4111-8111-000000000012'),
  array['access_request.replied'], 'reply_to_info_request writes one audit row'
);
select is(
  pg_temp.audited($$ select public.decide_access_request('33333333-3333-4333-8333-000000000001', 'approve') $$,
                  '11111111-1111-4111-8111-000000000004'),
  array['access_request.approve'], 'approving writes one audit row (profile, membership and email included)'
);
select is(
  pg_temp.audited($$ select public.decide_access_request('33333333-3333-4333-8333-000000000003', 'reject', 'Not on the class list') $$,
                  '11111111-1111-4111-8111-000000000001'),
  array['access_request.reject'], 'rejecting writes one audit row'
);
-- ONB-08: a fresh applicant, so the batch has one clean pending request.
insert into auth.users (id, aud, role, email, email_confirmed_at)
values ('99999999-9999-4999-8999-000000000101', 'authenticated', 'authenticated', 'bulk-audit@example.test', now());
insert into public.access_requests (id, institution_id, user_id, email, first_name, last_name, grad_year)
values ('33333333-3333-4333-8333-000000000101', 'aaaaaaaa-0000-4000-8000-000000000001',
        '99999999-9999-4999-8999-000000000101', 'bulk-audit@example.test', 'Quillon', 'Zarvesty', 1956);
select is(
  pg_temp.audited($$ select * from public.approve_access_requests(array['33333333-3333-4333-8333-000000000101']::uuid[]) $$,
                  '11111111-1111-4111-8111-000000000001'),
  array['access_request.approve', 'access_request.bulk_approve'],
  'bulk approval audits each approval, then the batch'
);
select is(
  pg_temp.audited($$ select public.decide_access_request('33333333-3333-4333-8333-000000000002', 'needs_info', 'Quelle classe ?') $$,
                  '11111111-1111-4111-8111-000000000007'),
  array['access_request.needs_info'], 'asking for more information writes one audit row'
);

-- Alumni self-service (alumni@herzliah.test) ---------------------------------------------------------
select is(
  pg_temp.audited($$ select public.save_my_profile('aaaaaaaa-0000-4000-8000-000000000001', '{"profile": {"city": "Laval"}}') $$,
                  '11111111-1111-4111-8111-000000000002'),
  array['profile.saved'], 'save_my_profile writes one audit row'
);
select is(
  pg_temp.audited($$ select public.record_consent('aaaaaaaa-0000-4000-8000-000000000001', 'terms', '2026-11') $$,
                  '11111111-1111-4111-8111-000000000002'),
  array['consent.accepted'], 'record_consent writes one audit row'
);
select is(
  pg_temp.audited($$ select public.confirm_still_accurate_in_app('aaaaaaaa-0000-4000-8000-000000000001') $$,
                  '11111111-1111-4111-8111-000000000002'),
  array['profile.confirmed'], 'confirm_still_accurate_in_app writes one audit row'
);
select is(
  pg_temp.audited($$ select public.export_my_data('aaaaaaaa-0000-4000-8000-000000000001') $$,
                  '11111111-1111-4111-8111-000000000002'),
  array['profile.data_exported'], 'export_my_data writes one audit row'
);
select is(
  pg_temp.audited($$ select public.set_my_visibility('aaaaaaaa-0000-4000-8000-000000000001', 'hidden') $$,
                  '11111111-1111-4111-8111-000000000002'),
  array['profile.visibility'], 'set_my_visibility writes one audit row'
);
select is(
  pg_temp.audited($$ select public.withdraw_consent('aaaaaaaa-0000-4000-8000-000000000001', 'directory_publication') $$,
                  '11111111-1111-4111-8111-000000000002'),
  array['consent.withdrawn'], 'withdraw_consent writes one audit row'
);
select is(
  pg_temp.audited($$ select public.delete_my_profile('aaaaaaaa-0000-4000-8000-000000000002') $$,
                  '11111111-1111-4111-8111-000000000005'),
  array['profile.self_deleted'], 'delete_my_profile writes one audit row'
);

-- Confirmation from the email link (anonymous) ---------------------------------------------------------
insert into public.confirmation_requests (id, institution_id, profile_id, due_at)
values ('44444444-4444-4444-8444-000000000002', 'aaaaaaaa-0000-4000-8000-000000000001',
        '00000000-0000-4000-8000-000000000002', now());
select set_config('test.confirm_token', public.mint_token('confirmation_request', '44444444-4444-4444-8444-000000000002'), true);
select is(
  pg_temp.audited($$ select public.confirm_still_accurate(current_setting('test.confirm_token')) $$),
  array['profile.confirmed'], 'confirm_still_accurate writes one audit row'
);
select is(
  (select actor_kind from public.audit_log where target_id = '00000000-0000-4000-8000-000000000002' and action = 'profile.confirmed'),
  'system', 'a confirmation by email link is recorded with no user'
);

-- Staff: records, people, texts and settings (school admin of herzliah) --------------------------------
select is(
  pg_temp.audited($$ select public.admin_update_profile('00000000-0000-4000-8000-000000000003', '{"city": "Quebec City", "admin_notes": "Moved"}') $$,
                  '11111111-1111-4111-8111-000000000001'),
  array['profile.admin_updated'], 'admin_update_profile writes one audit row'
);
select is(
  (select metadata -> 'fields' from public.audit_log where action = 'profile.admin_updated'),
  '["city", "admin_notes"]'::jsonb, 'the audit row names the changed fields, not their values'
);
select is(
  pg_temp.audited($$ select public.set_profile_status('00000000-0000-4000-8000-000000000004', 'archived', 'Asked to be removed') $$,
                  '11111111-1111-4111-8111-000000000001'),
  array['profile.status'], 'set_profile_status writes one audit row'
);
select is(
  pg_temp.audited($$ select public.invite_staff('aaaaaaaa-0000-4000-8000-000000000001', 'outsider@alumninetwork.test', 'reviewer') $$,
                  '11111111-1111-4111-8111-000000000001'),
  array['staff.invited'], 'invite_staff writes one audit row'
);
select set_config('test.staff_token',
  (select public.mint_token('staff_invitation', id) from public.staff_invitations where email = 'outsider@alumninetwork.test'), true);
select is(
  pg_temp.audited($$ select public.accept_staff_invitation(current_setting('test.staff_token')) $$,
                  '11111111-1111-4111-8111-000000000011'),
  array['staff.joined'], 'accept_staff_invitation writes one audit row'
);
select is(
  pg_temp.audited($$ select public.change_staff_role('aaaaaaaa-0000-4000-8000-000000000001', '11111111-1111-4111-8111-000000000011', 'school_admin') $$,
                  '11111111-1111-4111-8111-000000000001'),
  array['staff.role_changed'], 'change_staff_role writes one audit row'
);
select is(
  pg_temp.audited($$ select public.remove_staff('aaaaaaaa-0000-4000-8000-000000000001', '11111111-1111-4111-8111-000000000011') $$,
                  '11111111-1111-4111-8111-000000000001'),
  array['staff.removed'], 'remove_staff writes one audit row'
);
select is(
  pg_temp.audited($$ select public.save_email_template('aaaaaaaa-0000-4000-8000-000000000001', 'welcome', 'en', 'Welcome!', 'Hi {first_name}') $$,
                  '11111111-1111-4111-8111-000000000001'),
  array['template.saved'], 'save_email_template writes one audit row'
);
select is(
  pg_temp.audited($$ select public.approve_email_template('aaaaaaaa-0000-4000-8000-000000000001', 'welcome', 'en') $$,
                  '11111111-1111-4111-8111-000000000001'),
  array['template.approved'], 'approve_email_template writes one audit row'
);
select is(
  pg_temp.audited($$ select public.update_school_settings('aaaaaaaa-0000-4000-8000-000000000001', '{"reply_to_email": "office@herzliah.test"}') $$,
                  '11111111-1111-4111-8111-000000000001'),
  array['school.settings_updated'], 'update_school_settings writes one audit row'
);
select is(
  pg_temp.audited($$ select public.set_school_page('aaaaaaaa-0000-4000-8000-000000000001', '{"website_url": "https://www.herzliah.test"}') $$,
                  '11111111-1111-4111-8111-000000000001'),
  array['school.page_updated'], 'set_school_page writes one audit row'
);

-- Platform --------------------------------------------------------------------------------------------
select is(
  pg_temp.audited($$ select public.platform_create_school('Third School', 'third-school') $$,
                  '11111111-1111-4111-8111-000000000006'),
  array['school.created'], 'platform_create_school writes one audit row'
);
select is(
  pg_temp.audited($$ select public.platform_appoint_school_admin((select id from public.institutions where slug = 'third-school'), 'head@third.test') $$,
                  '11111111-1111-4111-8111-000000000006'),
  array['staff.invited'], 'platform_appoint_school_admin writes one audit row'
);
select is(
  pg_temp.audited($$ select public.platform_invite_staff((select id from public.institutions where slug = 'third-school'), 'reviewer@third.test', 'reviewer') $$,
                  '11111111-1111-4111-8111-000000000006'),
  array['staff.invited'], 'platform_invite_staff writes one audit row'
);
select is(
  pg_temp.audited($$ select public.platform_open_grant('aaaaaaaa-0000-4000-8000-000000000001', 'Support ticket 31', 1) $$,
                  '11111111-1111-4111-8111-000000000006'),
  array['platform.grant_opened'], 'platform_open_grant writes one audit row'
);
select set_config('test.grant', (select id::text from public.platform_access_grants where revoked_at is null), true);
select is(
  pg_temp.audited($$ select public.platform_revoke_grant(current_setting('test.grant')::uuid) $$,
                  '11111111-1111-4111-8111-000000000006'),
  array['platform.grant_revoked'], 'platform_revoke_grant writes one audit row'
);
select is(
  pg_temp.audited($$ select public.platform_set_school_status((select id from public.institutions where slug = 'third-school'), 'suspended', 'Contract paused') $$,
                  '11111111-1111-4111-8111-000000000006'),
  array['school.suspended'], 'platform_set_school_status writes one audit row'
);
select is(
  pg_temp.audited($$ select public.platform_set_school_features('aaaaaaaa-0000-4000-8000-000000000002', '{"yeshiva_seminary": true}') $$,
                  '11111111-1111-4111-8111-000000000006'),
  array['school.features_updated'], 'platform_set_school_features writes one audit row'
);
-- School posts (POST-01): every write is audited; a click is recorded in post_link_clicks instead.
select set_config('test.post', (select public.save_post('aaaaaaaa-0000-4000-8000-000000000001', null, 'news', 'Audit me',
  null, null, null, null, null, null)::text
  from (select pg_temp.login('11111111-1111-4111-8111-000000000001')) l), true);
reset role;
select is(
  pg_temp.audited($$ select public.save_post('aaaaaaaa-0000-4000-8000-000000000001', current_setting('test.post')::uuid,
                       'news', 'Audit me again', null, null, null, null, null, null) $$,
                  '11111111-1111-4111-8111-000000000001'),
  array['post.updated'], 'save_post writes one audit row'
);
select is(
  pg_temp.audited($$ select public.publish_post(current_setting('test.post')::uuid) $$, '11111111-1111-4111-8111-000000000001'),
  array['post.published'], 'publish_post writes one audit row'
);
select is(
  pg_temp.audited($$ select public.unpublish_post(current_setting('test.post')::uuid) $$, '11111111-1111-4111-8111-000000000001'),
  array['post.unpublished'], 'unpublish_post writes one audit row'
);
select is(
  pg_temp.audited($$ select public.delete_post(current_setting('test.post')::uuid) $$, '11111111-1111-4111-8111-000000000001'),
  array['post.deleted'], 'delete_post writes one audit row'
);
select set_config('test.post', (select public.save_post('aaaaaaaa-0000-4000-8000-000000000001', null, 'news', 'Archive me',
  null, null, null, null, null, null)::text
  from (select pg_temp.login('11111111-1111-4111-8111-000000000001')) l), true);
reset role;
select is(
  pg_temp.audited($$ select public.archive_post(current_setting('test.post')::uuid) $$, '11111111-1111-4111-8111-000000000001'),
  array['post.archived'], 'archive_post writes one audit row'
);
select set_config('test.invitation', (select id::text from public.staff_invitations where email = 'head@third.test'), true);
select is(
  pg_temp.audited($$ select public.issue_staff_invitation_link(current_setting('test.invitation')::uuid) $$,
                  '11111111-1111-4111-8111-000000000006'),
  array['staff.invitation_link_issued'], 'issue_staff_invitation_link writes one audit row'
);
select is(
  pg_temp.audited($$ select public.revoke_staff_invitation(current_setting('test.invitation')::uuid) $$,
                  '11111111-1111-4111-8111-000000000006'),
  array['staff.invitation_revoked'], 'revoke_staff_invitation writes one audit row'
);

-- Bootstrap (FND-13): service role only, idempotent ----------------------------------------------------
select is(
  pg_temp.audited($$ select public.platform_add_admin(' Outsider@AlumniNetwork.test ') $$, null, 'service_role'),
  array['platform.admin_added'], 'platform_add_admin writes one audit row'
);
select ok(
  exists (select 1 from public.platform_admins where user_id = '11111111-1111-4111-8111-000000000011'),
  'the account is now a system admin'
);
select is(
  pg_temp.audited($$ select public.platform_add_admin('outsider@alumninetwork.test') $$, null, 'service_role'),
  '{}'::text[], 'adding an existing system admin changes nothing and writes no audit row'
);
update auth.users set email_confirmed_at = null where id = '11111111-1111-4111-8111-000000000009';
set local role service_role;
select throws_ok($$ select public.platform_add_admin('pending@test-school.test') $$, 'P0002', null,
  'an unverified account cannot be made a system admin');
select throws_ok($$ select public.platform_add_admin('nobody@example.test') $$, 'P0002', null,
  'an unknown email is refused');
reset role;
select pg_temp.login('11111111-1111-4111-8111-000000000006');
select throws_ok($$ select public.platform_add_admin('alumni@herzliah.test') $$, '42501', null,
  'not even a system admin can call it from the app');
reset role;

-- Not audited on purpose -------------------------------------------------------------------------------
select is(
  pg_temp.audited($$ select public.set_my_locale('fr') $$, '11111111-1111-4111-8111-000000000004'),
  '{}'::text[], 'a language preference is not audited'
);
select is(
  pg_temp.audited($$ select public.initiate_contact('00000000-0000-4000-8000-000000000005', 'email') $$,
                  '11111111-1111-4111-8111-000000000003'),
  '{}'::text[], 'contact reveals are logged in contact_events, not the audit log (DEC-03)'
);

select is(pg_temp.audited($$ select * from public.school_staff('aaaaaaaa-0000-4000-8000-000000000001') $$, '11111111-1111-4111-8111-000000000001'), '{}'::text[], 'console reader 1 does not write an audit row');
select is(pg_temp.audited($$ select * from public.platform_school_staff('aaaaaaaa-0000-4000-8000-000000000001') $$, '11111111-1111-4111-8111-000000000006'), '{}'::text[], 'the platform staff list does not write an audit row');
select is(pg_temp.audited($$ select * from public.audit_people('aaaaaaaa-0000-4000-8000-000000000001') $$, '11111111-1111-4111-8111-000000000001'), '{}'::text[], 'console reader 2 does not write an audit row');
select is(pg_temp.audited($$ select public.admin_dashboard('aaaaaaaa-0000-4000-8000-000000000001') $$, '11111111-1111-4111-8111-000000000001'), '{}'::text[], 'console reader 3 does not write an audit row');
select is(pg_temp.audited($$ select * from public.admin_roster('aaaaaaaa-0000-4000-8000-000000000001') $$, '11111111-1111-4111-8111-000000000001'), '{}'::text[], 'console reader 4 does not write an audit row');
select is(pg_temp.audited($$ select * from public.admin_export_alumni('aaaaaaaa-0000-4000-8000-000000000001') $$, '11111111-1111-4111-8111-000000000001'), array['export.alumni'], 'an alumni export writes one audit row');
select is(pg_temp.audited($$ select public.admin_profile_email('00000000-0000-4000-8000-000000000001') $$, '11111111-1111-4111-8111-000000000001'), '{}'::text[], 'console reader 5 does not write an audit row');
select is(pg_temp.audited($$ select * from public.access_request_matches(array['33333333-3333-4333-8333-000000000001']::uuid[]) $$, '11111111-1111-4111-8111-000000000001'), '{}'::text[], 'console reader 6 does not write an audit row');

-- Secrets never reach the log ---------------------------------------------------------------------------
select is_empty(
  format($$ select id from public.audit_log where target_id in (%L, %L) or metadata::text like %L or metadata::text like %L $$,
         current_setting('test.confirm_token'), current_setting('test.staff_token'),
         '%' || current_setting('test.confirm_token') || '%', '%' || current_setting('test.staff_token') || '%'),
  'raw tokens never appear in the audit log'
);

-- Every client-callable function is accounted for --------------------------------------------------------
-- Adding an RPC fails this test until it is added to one of the lists below, with its audit test above.
select set_eq(
  $$ select p.proname::text from pg_proc p join pg_namespace n on n.oid = p.pronamespace
     where n.nspname = 'public'
       and (has_function_privilege('authenticated', p.oid, 'execute') or has_function_privilege('anon', p.oid, 'execute')) $$,
  array[
    -- audited, tested above
    'request_access', 'withdraw_access_request', 'reply_to_info_request', 'decide_access_request', 'approve_access_requests',
    'save_my_profile', 'record_consent', 'confirm_still_accurate_in_app', 'export_my_data', 'set_my_visibility',
    'withdraw_consent', 'delete_my_profile', 'confirm_still_accurate',
    'admin_update_profile', 'set_profile_status', 'invite_staff', 'accept_staff_invitation', 'accept_my_staff_invitation', 'change_staff_role',
    'remove_staff', 'approve_email_template_version', 'save_email_template', 'approve_email_template', 'update_school_settings', 'set_school_page',
    'platform_create_school', 'platform_appoint_school_admin', 'platform_invite_staff', 'platform_open_grant',
    'platform_revoke_grant', 'platform_set_school_status', 'platform_set_school_features', 'issue_staff_invitation_link', 'revoke_staff_invitation',
    'save_post', 'publish_post', 'unpublish_post', 'archive_post', 'delete_post', 'admin_export_alumni',
    -- events (EVT-01), audited in 18_events.test.sql
    'save_event', 'submit_event', 'review_event', 'cancel_event', 'delete_event', 'rsvp_event', 'withdraw_rsvp',
    -- not audited on purpose: reads, preferences, and contact reveals (contact_events)
    'public_school', 'school_config', 'search_directory', 'set_my_locale', 'initiate_contact', 'directory_facets',
    'profile_contact_types',
    'platform_school_summaries', 'platform_admin_emails', 'platform_school_staff',
    'school_staff', 'audit_people', 'admin_dashboard', 'admin_roster', 'admin_profile_email', 'access_request_matches',
    'staff_invitation_preview', 'my_staff_invitation', 'my_staff_invitation_preview',
    'event_counts', 'event_attendees', 'my_class_summary',
    -- notifications (ADR 0025): the person's own list, switches and devices
    'unread_notification_count', 'mark_notifications_read', 'set_notification_push', 'set_notification_email',
    'my_notification_settings',
    'save_push_subscription', 'remove_push_subscription',
    -- messages (ADR 0026), tested in 21_messages.test.sql. Audited: the school's switches, staff groups, staff
    -- removing a member, report decisions. Not audited: a person's own conversations, settings, blocks and reports.
    'set_school_messages', 'create_group', 'remove_group_member', 'decide_message_report',
    'my_message_settings', 'set_message_settings', 'platform_school_messages', 'start_school_conversation',
    'start_direct', 'answer_message_request', 'messageable_people', 'messageable_group_source', 'add_group_members',
    'update_group', 'set_group_admin', 'leave_group', 'group_members', 'list_conversations', 'get_conversation',
    'get_messages', 'unread_conversation_count', 'send_message', 'edit_message', 'delete_message',
    'mark_conversation_read', 'mute_conversation', 'block_user', 'my_blocks', 'report_message', 'message_reports_queue',
    'can_listen', 'message_reach', 'direct_message_people',
    -- a fundraising click is recorded in post_link_clicks (once per person, post and day), not the audit log
    'record_post_click',
    -- RLS helpers used inside policies (and by search_directory, which runs as the caller)
    'is_system_admin', 'has_active_grant', 'is_member', 'has_permission', 'permitted_institutions', 'my_profile_ids',
    'directory_profile_ids', 'feature_institutions', 'school_today', 'visible_event_ids', 'my_organized_event_ids'
  ],
  'every client-callable function is audited, deliberately unaudited, or an RLS helper'
);

select is((select metadata ->> 'reason' from public.audit_log where action = 'profile.status' and target_id = '00000000-0000-4000-8000-000000000004'), 'Asked to be removed', 'unclaimed record status reason is retained');
select pg_temp.login('11111111-1111-4111-8111-000000000001');
select set_config('test.demote', public.invite_staff('aaaaaaaa-0000-4000-8000-000000000001', 'admin@herzliah.test', 'reviewer')::text, true);
select set_config('test.demote_token', public.issue_staff_invitation_link(current_setting('test.demote')::uuid), true);
select public.accept_staff_invitation(current_setting('test.demote_token'));
reset role;
select is((select role::text from public.institution_memberships where institution_id = 'aaaaaaaa-0000-4000-8000-000000000001' and user_id = '11111111-1111-4111-8111-000000000001'), 'school_admin', 'accepting a reviewer invitation never demotes an active school admin');
select is(pg_temp.audited($$ select public.approve_email_template_version('aaaaaaaa-0000-4000-8000-000000000001','welcome','en','Atomic approval','Hello {first_name}') $$, '11111111-1111-4111-8111-000000000001'), array['template.saved','template.approved'], 'version approval audits both operations in one transaction');
select * from finish();
rollback;
