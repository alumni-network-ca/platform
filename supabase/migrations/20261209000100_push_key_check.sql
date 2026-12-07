-- A device's keys must be what a browser makes (RFC 8291): p256dh an uncompressed P-256 point (65 bytes, 0x04 first),
-- auth 16 bytes. Checking the length in characters let crafted keys in, and one bad device stopped the push worker's
-- whole batch. The worker now survives bad keys anyway (lib/push/outbox.ts); this keeps most of them out.

create or replace function public.save_push_subscription(
  p_inst uuid, p_endpoint text, p_p256dh text, p_auth text, p_label text default ''
) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_id uuid;
  v_point bytea;
  v_secret bytea;
begin
  if not public.is_member(p_inst) then
    raise exception 'not allowed' using errcode = '42501';
  end if;
  -- base64url, padding optional.
  if coalesce(p_p256dh, '') !~ '^[A-Za-z0-9_-]+$' or coalesce(p_auth, '') !~ '^[A-Za-z0-9_-]+$' then
    raise exception 'invalid device keys' using errcode = '22023';
  end if;
  begin
    v_point := decode(rpad(translate(p_p256dh, '-_', '+/'), ((length(p_p256dh) + 3) / 4) * 4, '='), 'base64');
    v_secret := decode(rpad(translate(p_auth, '-_', '+/'), ((length(p_auth) + 3) / 4) * 4, '='), 'base64');
  exception when others then
    raise exception 'invalid device keys' using errcode = '22023';
  end;
  if length(v_point) <> 65 or get_byte(v_point, 0) <> 4 or length(v_secret) <> 16 then
    raise exception 'invalid device keys' using errcode = '22023';
  end if;
  insert into public.push_subscriptions (institution_id, user_id, endpoint, p256dh, auth, label)
  values (p_inst, auth.uid(), p_endpoint, p_p256dh, p_auth, left(coalesce(p_label, ''), 80))
  on conflict (endpoint) do update
    set institution_id = excluded.institution_id, user_id = excluded.user_id, p256dh = excluded.p256dh,
        auth = excluded.auth, label = excluded.label, failures = 0
  returning id into v_id;
  return v_id;
end $$;
