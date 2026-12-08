-- ADR 0027: "pages_on_device", a school feature (ADR 0021) a platform admin switches on per school. When on, the
-- installed app keeps an alumnus's last-seen main tabs on the phone, so a cold reopen shows them at once. Off by
-- default. Only the list of keys platform_set_school_features accepts changes; the rest is as in 20261118000100.

create or replace function public.platform_set_school_features(p_inst uuid, p_features jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare
  v_out jsonb := '{}'::jsonb;
  v_key text;
begin
  if not public.is_system_admin() then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  if p_features is null or jsonb_typeof(p_features) <> 'object' then
    raise exception 'features must be an object' using errcode = '22023';
  end if;
  foreach v_key in array array['yeshiva_seminary', 'pages_on_device'] loop
    if jsonb_typeof(p_features -> v_key) = 'boolean' then
      v_out := v_out || jsonb_build_object(v_key, (p_features ->> v_key)::boolean);
    end if;
  end loop;
  update public.institutions set features = v_out where id = p_inst;
  if not found then
    raise exception 'unknown school' using errcode = '22023';
  end if;
  perform public.log_audit(p_inst, 'school.features_updated', 'institution', p_inst::text,
    jsonb_build_object('features', v_out));
  return v_out;
end $$;
