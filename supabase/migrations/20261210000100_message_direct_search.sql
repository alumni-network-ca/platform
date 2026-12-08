-- Search on the Messages inbox (ADR 0026, docs/design/messages.md §2 "New message"): the alumni the caller could start
-- (or reopen) a direct conversation with, by name or class year. The same rules as start_direct and message_reach:
-- both active alumni with published profiles, messages between alumni on, the other allows alumni (or the two already
-- have a conversation), not blocked either way. start_direct still checks everything again.

create function public.direct_message_people(p_inst uuid, p_query text default '', p_limit int default 20)
returns table (user_id uuid, profile_id uuid, name text, grad_year int)
language plpgsql stable security definer set search_path = '' as $$
declare
  v_query text := lower(trim(coalesce(p_query, '')));
begin
  perform public.assert_messaging(p_inst, 'direct', false);
  if not public.has_permission(p_inst, 'directory.use') or not public.is_active_alumnus(p_inst, auth.uid()) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  return query
  select p.user_id, p.id, public.person_name(p_inst, p.user_id), p.grad_year
  from public.alumni_profiles p
  where p.institution_id = p_inst and p.status = 'active' and p.visibility = 'members'
    and p.user_id <> auth.uid()
    and public.is_active_alumnus(p_inst, p.user_id)
    and not public.blocked_between(p_inst, auth.uid(), p.user_id)
    and (public.message_contact_of(p_inst, p.user_id) = 'alumni'
         or exists (select 1 from public.conversations c
                    where c.institution_id = p_inst and c.kind = 'direct'
                      and c.direct_key = least(auth.uid()::text, p.user_id::text) || ':'
                                         || greatest(auth.uid()::text, p.user_id::text)))
    and (v_query = ''
         or strpos(lower(coalesce(public.person_name(p_inst, p.user_id), '')), v_query) > 0
         or p.grad_year::text = v_query)
  order by 3, p.grad_year nulls last
  limit least(greatest(coalesce(p_limit, 20), 1), 50);
end $$;

revoke execute on function public.direct_message_people(uuid, text, int) from public, anon;
grant execute on function public.direct_message_people(uuid, text, int) to authenticated;
