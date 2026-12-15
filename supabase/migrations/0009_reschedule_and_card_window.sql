-- SMELearn: rescheduled classes stay where the instructor moved them, and the
-- student's class card (with the Join button) opens 30 minutes before class.
--
-- A class the weekly schedule created remembers its slot in `planned_at`. When
-- the instructor moves it to another date or time, the schedule no longer
-- recreates a class in the slot it left, even after the schedule is saved again.

alter table public.sessions add column planned_at timestamptz;
update public.sessions set planned_at = starts_at where from_schedule;

create or replace function private.sync_sessions(p_course_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.courses;
begin
  select * into c from public.courses where id = p_course_id;
  if c.id is null or c.status = 'closed' then return; end if;
  -- future classes the schedule no longer calls for
  delete from public.sessions s
  where s.course_id = p_course_id and s.from_schedule and s.starts_at > now()
    and s.starts_at not in (select private.planned_sessions(p_course_id));
  -- new ones, skipping slots that a class was moved out of
  insert into public.sessions (course_id, starts_at, planned_at, topic, duration_min, from_schedule)
  select p_course_id, p, p, 'Live class', c.meet_duration_min, true
  from private.planned_sessions(p_course_id) p
  where p > now() and not exists (select 1 from public.sessions s where s.course_id = p_course_id and (s.starts_at = p or s.planned_at = p));
  -- a new class length applies to future scheduled classes
  update public.sessions set duration_min = c.meet_duration_min, updated_at = now()
  where course_id = p_course_id and from_schedule and starts_at > now() and duration_min <> c.meet_duration_min;
end $$;
revoke execute on function private.sync_sessions(uuid) from public, anon, authenticated;

-- Students see the class card and can join from 30 minutes before the start.
-- Admins can still pick 5, 10 or 15 minutes in Settings.
alter table public.app_settings alter column join_open_min set default 30;
update public.app_settings set join_open_min = 30 where join_open_min = 10;
