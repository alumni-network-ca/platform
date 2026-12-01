-- Demo events (EPIC-EVT) for the demo schools: fictional events only, so News & events, the event pages, answers and
-- the admin review queue have something to show. Safe to run again: every row has a fixed id and is skipped when
-- it exists. No email is queued and nobody is notified. Answers come only from the schools' *.test accounts.
-- Herzliah's events are titled "[Sample] …", like its sample posts, because its staging copy also has real accounts.
--   local:   docker exec -i supabase_db_alumni-network psql -U postgres -d postgres < scripts/demo/events-demo.sql
--   staging: supabase db query --linked -f scripts/demo/events-demo.sql   (from the checkout linked to staging)
do $$
declare
  s record;
  v_admin uuid;
  v_alum uuid;
  v_year int;
  v_fr boolean;
  v_pre text;
  -- One block of ids per school: events are e0000000-<n>-…, by the school's position below.
  v_n int := 0;
  id_party uuid; id_reunion uuid; id_online uuid; id_pending uuid; id_cancelled uuid; id_past uuid;
begin
  for s in
    select i.id, i.slug from public.institutions i
    where i.slug in ('herzliah', 'maimonide', 'hebrew-academy')
    order by i.slug
  loop
    v_n := v_n + 1;
    select m.user_id into v_admin from public.institution_memberships m join auth.users u on u.id = m.user_id
    where m.institution_id = s.id and m.role = 'school_admin' and m.status = 'active' and u.email like '%.test'
    order by u.email limit 1;
    select m.user_id, p.grad_year into v_alum, v_year from public.institution_memberships m
    join auth.users u on u.id = m.user_id
    join public.alumni_profiles p on p.institution_id = m.institution_id and p.user_id = m.user_id and p.status = 'active'
    where m.institution_id = s.id and m.role = 'alumni' and m.status = 'active' and u.email like 'alumni@%.test'
    limit 1;
    if v_alum is null then
      raise notice 'skipping %: no alumni@….test account with an active profile', s.slug;
      continue;
    end if;
    v_fr := s.slug = 'maimonide';
    v_pre := case when s.slug = 'herzliah' then '[Sample] ' else '' end;
    id_party := ('e0000000-000' || v_n || '-4000-8000-000000000001')::uuid;
    id_reunion := ('e0000000-000' || v_n || '-4000-8000-000000000002')::uuid;
    id_online := ('e0000000-000' || v_n || '-4000-8000-000000000003')::uuid;
    id_pending := ('e0000000-000' || v_n || '-4000-8000-000000000004')::uuid;
    id_cancelled := ('e0000000-000' || v_n || '-4000-8000-000000000005')::uuid;
    id_past := ('e0000000-000' || v_n || '-4000-8000-000000000006')::uuid;

    insert into public.events (id, institution_id, kind, title, description, starts_at, ends_at, place_name,
      place_address, online_url, ticket_url, capacity, audience, audience_years, status, submitted_at, published_at,
      reviewed_at, reviewed_by, cancelled_at, cancel_message, created_by, updated_by, created_at)
    values
      -- A school-wide party, organized by the school, with a capacity.
      (id_party, s.id, 'other',
       v_pre || case when v_fr then 'Soirée des anciens de fin d''année' else 'End-of-year alumni party' end,
       case when v_fr then 'Un verre, des retrouvailles et une visite de la nouvelle aile. Conjoints bienvenus.'
            else 'Drinks, old friends and a tour of the new wing. Partners welcome.' end,
       date_trunc('day', now()) + interval '18 days 23 hours', date_trunc('day', now()) + interval '19 days 2 hours',
       case when v_fr then 'Gymnase de l''école' else 'School gym' end, null, null, null, 150, 'school', '{}',
       'published', now() - interval '6 days', now() - interval '6 days', null, null, null, null,
       v_admin, v_admin, now() - interval '6 days'),
      -- The alumnus's class reunion, approved, with a ticket link.
      (id_reunion, s.id, 'reunion',
       v_pre || case when v_fr then 'Retrouvailles de la promotion ' || v_year else 'Class of ' || v_year || ' reunion' end,
       case when v_fr then 'Souper, photos d''époque et le diaporama promis à la remise des diplômes.'
            else 'Dinner, old yearbooks and the slideshow we promised at graduation.' end,
       date_trunc('day', now()) + interval '52 days 23 hours', date_trunc('day', now()) + interval '53 days 3 hours',
       'Le Windsor', '1170 Peel St, Montreal', null, 'https://lu.ma/demo-reunion', null, 'years', array[v_year],
       'published', now() - interval '12 days', now() - interval '11 days', now() - interval '11 days', v_admin,
       null, null, v_alum, v_alum, now() - interval '13 days'),
      -- An online talk for everyone.
      (id_online, s.id, 'other',
       v_pre || case when v_fr then 'Réseautage en ligne : carrières en santé' else 'Online networking: careers in health' end,
       case when v_fr then 'Trois anciens parlent de leur parcours, puis questions et réponses.'
            else 'Three alumni talk about their paths, then questions and answers.' end,
       date_trunc('day', now()) + interval '30 days 23 hours 30 minutes', date_trunc('day', now()) + interval '31 days 1 hour',
       null, null, 'https://zoom.us/j/0000000000', null, null, 'school', '{}',
       'published', now() - interval '3 days', now() - interval '3 days', null, null, null, null,
       v_admin, v_admin, now() - interval '3 days'),
      -- Waiting for review: something in the admin queue.
      (id_pending, s.id, 'other',
       v_pre || case when v_fr then 'Match de basketball anciens contre élèves' else 'Alumni vs. students basketball game' end,
       case when v_fr then 'Un match amical suivi de pizza à la cafétéria.'
            else 'A friendly game followed by pizza in the cafeteria.' end,
       date_trunc('day', now()) + interval '40 days 19 hours', date_trunc('day', now()) + interval '40 days 22 hours',
       case when v_fr then 'Gymnase de l''école' else 'School gym' end, null, null, null, 60, 'school', '{}',
       'pending', now() - interval '1 day', null, null, null, null, null, v_alum, v_alum, now() - interval '1 day'),
      -- A cancelled event, still shown.
      (id_cancelled, s.id, 'other',
       v_pre || case when v_fr then 'Brunch des anciens' else 'Alumni brunch' end,
       case when v_fr then 'Brunch au café du coin.' else 'Brunch at the corner café.' end,
       date_trunc('day', now()) + interval '9 days 15 hours', date_trunc('day', now()) + interval '9 days 17 hours',
       'Café Olimpico', '124 St-Viateur W, Montreal', null, null, null, 'school', '{}',
       'cancelled', now() - interval '20 days', now() - interval '20 days', null, null, now() - interval '2 days',
       case when v_fr then 'Le café ferme pour rénovations. Nous choisirons une nouvelle date.'
            else 'The café is closed for renovations. We''ll pick a new date.' end,
       v_admin, v_admin, now() - interval '20 days'),
      -- A past event.
      (id_past, s.id, 'other',
       v_pre || case when v_fr then 'Visite de la nouvelle bibliothèque' else 'Tour of the new library' end,
       case when v_fr then 'Une visite guidée avec la bibliothécaire.' else 'A guided tour with the librarian.' end,
       date_trunc('day', now()) - interval '10 days' + interval '23 hours', date_trunc('day', now()) - interval '9 days',
       case when v_fr then 'Bibliothèque' else 'Library' end, null, null, null, null, 'school', '{}',
       'published', now() - interval '35 days', now() - interval '35 days', null, null, null, null,
       v_admin, v_admin, now() - interval '35 days')
    on conflict (id) do nothing;

    insert into public.event_organizers (event_id, institution_id, user_id, added_by)
    values (id_reunion, s.id, v_alum, v_alum), (id_pending, s.id, v_alum, v_alum)
    on conflict do nothing;

    -- Answers from the school's *.test alumni accounts only (never a real person's).
    insert into public.event_rsvps (event_id, institution_id, user_id, answer, guests, note)
    select e.event_id, s.id, m.user_id, e.answer::public.rsvp_answer, e.guests, e.note
    from public.institution_memberships m
    join auth.users u on u.id = m.user_id
    cross join (values (id_party, 'going', 1, null::text), (id_online, 'maybe', 0, null),
                       (id_past, 'going', 0, null)) e (event_id, answer, guests, note)
    where m.institution_id = s.id and m.role = 'alumni' and m.status = 'active' and u.email like '%.test'
      and m.user_id <> v_alum
    on conflict do nothing;
    insert into public.event_rsvps (event_id, institution_id, user_id, answer, guests, note)
    values (id_party, s.id, v_alum, 'going', 1,
            case when v_fr then 'Végétarien pour ma conjointe, svp' else 'Vegetarian for my partner, please' end)
    on conflict do nothing;
  end loop;
end $$;

select i.slug, e.status, count(*) as events
from public.events e join public.institutions i on i.id = e.institution_id
where e.id::text like 'e0000000-%'
group by 1, 2 order by 1, 2;
