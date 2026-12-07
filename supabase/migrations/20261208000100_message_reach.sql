-- MSG-06 (ADR 0026, docs/design/messages.md §1): whether to show a "Message" button. The profile shows one only
-- when the caller could start (or reopen) a direct conversation with that alumnus; the admin record only when the
-- school could open that alumnus's school conversation. No dead buttons, and the answer reveals no more than the
-- button itself would: start_direct and start_school_conversation still check everything again.

create function public.message_reach(p_inst uuid, p_profile uuid)
returns table (direct boolean, school boolean, user_id uuid)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_other uuid;
  v_key text;
  v_direct boolean := false;
  v_school boolean := false;
begin
  select p.user_id into v_other from public.alumni_profiles p
  where p.id = p_profile and p.institution_id = p_inst and p.status = 'active';
  if v_other is null or v_other = auth.uid() or not public.is_active_alumnus(p_inst, v_other) then
    return query select false, false, null::uuid;
    return;
  end if;

  if public.messaging_on(p_inst, 'direct', false)
     and public.has_permission(p_inst, 'directory.use')
     and public.is_active_alumnus(p_inst, auth.uid())
     and exists (select 1 from public.alumni_profiles p
                 where p.id = p_profile and p.visibility = 'members')
     and not public.blocked_between(p_inst, auth.uid(), v_other) then
    v_key := least(auth.uid()::text, v_other::text) || ':' || greatest(auth.uid()::text, v_other::text);
    v_direct := public.message_contact_of(p_inst, v_other) = 'alumni'
      or exists (select 1 from public.conversations c
                 where c.institution_id = p_inst and c.kind = 'direct' and c.direct_key = v_key);
  end if;

  if public.messaging_on(p_inst, 'school') and public.has_permission(p_inst, 'messages.school') then
    v_school := public.message_contact_of(p_inst, v_other) <> 'nobody'
      or exists (select 1 from public.conversations c
                 where c.institution_id = p_inst and c.kind = 'school' and c.subject_user_id = v_other);
  end if;

  return query select v_direct, v_school, case when v_school then v_other end;
end $$;

revoke execute on function public.message_reach(uuid, uuid) from public, anon;
grant execute on function public.message_reach(uuid, uuid) to authenticated;
