create or replace function public.semester_session_totals()
returns table (semester_label text, session_count bigint, total_seconds bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    coalesce(nullif(btrim(t.semester), ''), 'Ohne Semester'),
    count(s.id),
    coalesce(sum(s.duration), 0)::bigint
  from public.topics t
  left join public.sessions s
    on s.topic_id = t.id and coalesce(s.category, 'study') <> 'work'
  group by coalesce(nullif(btrim(t.semester), ''), 'Ohne Semester');
$$;

create or replace function public.semester_topic_session_totals(p_semester_label text)
returns table (topic_id uuid, session_count bigint, total_seconds bigint)
language sql
stable
security invoker
set search_path = ''
as $$
  select
    t.id,
    count(s.id),
    coalesce(sum(s.duration), 0)::bigint
  from public.topics t
  left join public.sessions s
    on s.topic_id = t.id and coalesce(s.category, 'study') <> 'work'
  where coalesce(nullif(btrim(t.semester), ''), 'Ohne Semester') = p_semester_label
  group by t.id;
$$;

revoke all on function public.semester_session_totals() from public;
revoke all on function public.semester_topic_session_totals(text) from public;
grant execute on function public.semester_session_totals() to anon, authenticated;
grant execute on function public.semester_topic_session_totals(text) to anon, authenticated;
