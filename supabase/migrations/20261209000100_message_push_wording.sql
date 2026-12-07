-- Message notifications read better on a lock screen (ADR 0025, ADR 0026). iOS already adds "from <app name>"
-- under the title of a web push, so the title no longer names the school: it stays short ("New message") and
-- the text says who it is from or where it was posted, also once several are grouped ("12 new messages from the
-- alumni office"). Still no person's name and never the message itself. Rows already sent keep their text.

create or replace function public.message_notification_text(
  p_type public.notification_type, p_locale public.locale, p_where text, p_name text, p_count int
) returns table (title text, body text)
language sql immutable security definer set search_path = '' as $$
  select
    left(case
      when p_type = 'message_report' then
        case p_locale when 'fr' then 'Message signalé' else 'Message reported' end
      when p_type = 'message_request' then
        case p_locale when 'fr' then 'Nouvelle demande de message' else 'New message request' end
      when p_where = 'to_school' then
        case p_locale when 'fr' then 'Nouveau message à l’école' else 'New message to the school' end
      else case p_locale when 'fr' then 'Nouveau message' else 'New message' end
    end, 200),
    left(case
      when p_type = 'message_report' then
        case p_locale when 'fr' then 'Ouvrez la liste des signalements.' else 'Open the reports list.' end
      when p_where = 'from_school' then
        case when p_count > 1
          then p_count || (case p_locale when 'fr' then ' nouveaux messages du bureau des anciens'
                                          else ' new messages from the alumni office' end)
          else case p_locale when 'fr' then 'Du bureau des anciens' else 'From the alumni office' end end
      when p_where = 'to_school' then
        case when p_count > 1
          then p_count || (case p_locale when 'fr' then ' nouveaux messages d’anciens' else ' new messages from alumni' end)
          else case p_locale when 'fr' then 'D’un ancien' else 'From an alumnus' end end
      when p_where = 'staff_group' then
        case when p_count > 1
          then p_count || (case p_locale when 'fr' then ' nouveaux messages dans ' else ' new messages in ' end) || p_name
          else (case p_locale when 'fr' then 'Dans ' else 'In ' end) || p_name end
      when p_where = 'group' then
        case when p_count > 1
          then p_count || (case p_locale when 'fr' then ' nouveaux messages dans un groupe' else ' new messages in a group' end)
          else case p_locale when 'fr' then 'Dans un groupe' else 'In a group' end end
      else
        case when p_count > 1
          then p_count || (case p_locale when 'fr' then ' nouveaux messages' else ' new messages' end)
          else case p_locale when 'fr' then 'D’un ancien' else 'From an alumnus' end end
    end, 200);
$$;
