-- SMELearn: attendance from Zoom's participant report, with manual override.
--
-- After a class ends, the server (service role) reads who joined the Zoom
-- meeting and for how long, matches people to enrolled students by email (then
-- by name), and records one row per student: minutes attended and present or
-- absent against the portal-wide threshold (percent of the class length).
-- Instructors can mark anyone present or absent by hand; a manual mark is never
-- overwritten by a later sync. Pressing "Join session" is recorded as a
-- fallback signal.

alter table public.app_settings
  add column attendance_min_pct int not null default 50 check (attendance_min_pct between 1 and 100);

alter table public.sessions
  add column attendance_synced_at timestamptz,
  add column zoom_instance text,
  add column zoom_unmatched jsonb not null default '[]';

create type public.attendance_status as enum ('present', 'absent');

create table public.attendance (
  session_id uuid not null references public.sessions on delete cascade,
  student_id uuid not null references public.profiles on delete cascade,
  status public.attendance_status,          -- empty until Zoom's report is in or the instructor marks it
  minutes int not null default 0,
  first_join timestamptz,
  clicked_at timestamptz,                   -- when the student pressed Join session in the portal
  source text not null default 'click' check (source in ('click', 'zoom', 'manual')),
  updated_at timestamptz not null default now(),
  primary key (session_id, student_id)
);
create index on public.attendance (student_id);
alter table public.attendance enable row level security;
create policy read on public.attendance for select to authenticated using (
  student_id = auth.uid() and public.is_active()
  or public.teaches((select course_id from public.sessions where id = session_id))
);
revoke all on public.attendance from anon, authenticated;
grant select on public.attendance to authenticated;
grant all on public.attendance to service_role;

-- A student pressed Join session.
create function public.record_join(p_session_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.sessions;
begin
  select * into s from public.sessions where id = p_session_id;
  perform private.need(s.id is not null and public.enrolled(s.course_id));
  if s.status <> 'scheduled' then return; end if;
  insert into public.attendance (session_id, student_id, clicked_at) values (p_session_id, auth.uid(), now())
  on conflict (session_id, student_id) do update set clicked_at = coalesce(public.attendance.clicked_at, excluded.clicked_at);
end $$;

-- The instructor marks a student present or absent by hand.
create function public.set_attendance(p_session_id uuid, p_student_id uuid, p_status public.attendance_status) returns void
language plpgsql security definer set search_path = '' as $$
declare v_course uuid;
begin
  select course_id into v_course from public.sessions where id = p_session_id;
  perform private.need(v_course is not null and public.teaches(v_course));
  perform private.need(exists (select 1 from public.enrollments where course_id = v_course and student_id = p_student_id and status = 'approved'), 'That student isn’t in this course.');
  insert into public.attendance (session_id, student_id, status, source, updated_at) values (p_session_id, p_student_id, p_status, 'manual', now())
  on conflict (session_id, student_id) do update set status = excluded.status, source = 'manual', updated_at = now();
end $$;

create function public.set_attendance_threshold(p_pct int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need(public.is_admin());
  perform private.need(p_pct in (25, 50, 60, 75, 90), 'Pick one of the listed values');
  update public.app_settings set attendance_min_pct = p_pct where id = 1;
  perform private.audit('courses', 'settings.update', private.name_of(auth.uid()) || ' changed portal settings', 'Attendance threshold ' || p_pct || '%');
end $$;

-- Server only: the students to match against, with their sign-in emails.
create function public.attendance_roster(p_session_id uuid) returns table (student_id uuid, full_name text, email text)
language sql stable security definer set search_path = '' as $$
  select p.id, p.full_name, c.email
  from public.sessions s
  join public.enrollments e on e.course_id = s.course_id and e.status = 'approved'
  join public.profiles p on p.id = e.student_id
  join private.contacts c on c.user_id = p.id
  where s.id = p_session_id
$$;

-- Server only: save a Zoom sync. p_rows: [{student_id, minutes, first_join}] for matched students;
-- everyone else enrolled is absent. Manual marks are kept.
create function public.apply_attendance(p_session_id uuid, p_rows jsonb, p_unmatched jsonb, p_instance text) returns int
language plpgsql security definer set search_path = '' as $$
declare s public.sessions; v_need int; n int;
begin
  select * into s from public.sessions where id = p_session_id;
  if s.id is null then raise exception 'No such session'; end if;
  v_need := ceil(s.duration_min * (select attendance_min_pct from public.app_settings where id = 1) / 100.0);
  insert into public.attendance (session_id, student_id, status, minutes, first_join, source, updated_at)
  select p_session_id, e.student_id,
    case when coalesce((r->>'minutes')::int, 0) >= v_need then 'present' else 'absent' end::public.attendance_status,
    coalesce((r->>'minutes')::int, 0), (r->>'first_join')::timestamptz, 'zoom', now()
  from public.enrollments e
  left join lateral (select x from jsonb_array_elements(coalesce(p_rows, '[]')) x where (x->>'student_id')::uuid = e.student_id limit 1) j(r) on true
  where e.course_id = s.course_id and e.status = 'approved'
  on conflict (session_id, student_id) do update set
    minutes = excluded.minutes, first_join = excluded.first_join, updated_at = now(),
    status = case when public.attendance.source = 'manual' then public.attendance.status else excluded.status end,
    source = case when public.attendance.source = 'manual' then 'manual' else 'zoom' end;
  get diagnostics n = row_count;
  update public.sessions set attendance_synced_at = now(), zoom_instance = p_instance, zoom_unmatched = coalesce(p_unmatched, '[]') where id = p_session_id;
  return n;
end $$;

revoke execute on function public.attendance_roster(uuid) from public, anon, authenticated;
revoke execute on function public.apply_attendance(uuid, jsonb, jsonb, text) from public, anon, authenticated;
grant execute on function public.attendance_roster(uuid), public.apply_attendance(uuid, jsonb, jsonb, text) to service_role;
revoke execute on function public.record_join(uuid), public.set_attendance(uuid, uuid, public.attendance_status), public.set_attendance_threshold(int) from public, anon;
grant execute on function public.record_join(uuid), public.set_attendance(uuid, uuid, public.attendance_status), public.set_attendance_threshold(int) to authenticated;
