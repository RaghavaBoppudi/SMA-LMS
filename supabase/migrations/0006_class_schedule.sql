-- SMELearn: weekly class schedule that creates sessions automatically,
-- cancelling one date or a range, and "new" counts on Sessions.
--
-- A course can have a weekly schedule: weekdays (1 = Monday ... 7 = Sunday),
-- a start time in India time and a length. Every matching day between the
-- course's start and end dates gets a session row, created and kept in step by
-- private.sync_sessions whenever the schedule or the dates change. Sessions that
-- were edited by hand, and past sessions, are left alone.

alter table public.courses
  add column meet_days smallint[] not null default '{}',
  add column meet_time time,
  add column meet_duration_min int not null default 90;

alter table public.sessions
  add column from_schedule boolean not null default false,
  add column note text,
  add column created_at timestamptz not null default now(),
  add column updated_at timestamptz not null default now();

alter table public.section_seen drop constraint section_seen_section_check;
alter table public.section_seen add constraint section_seen_section_check
  check (section in ('assignments', 'files', 'announcements', 'grades', 'sessions'));

-- The start time of every class the schedule calls for.
create function private.planned_sessions(p_course_id uuid) returns setof timestamptz
language sql stable security definer set search_path = '' as $$
  select (d::date + c.meet_time) at time zone 'Asia/Kolkata'
  from public.courses c, generate_series(c.starts_on::timestamp, c.ends_on::timestamp, interval '1 day') d
  where c.id = p_course_id and c.meet_time is not null and extract(isodow from d)::smallint = any (c.meet_days)
$$;

create function private.sync_sessions(p_course_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.courses;
begin
  select * into c from public.courses where id = p_course_id;
  if c.id is null or c.status = 'closed' then return; end if;
  -- future classes the schedule no longer calls for
  delete from public.sessions s
  where s.course_id = p_course_id and s.from_schedule and s.starts_at > now()
    and s.starts_at not in (select private.planned_sessions(p_course_id));
  -- new ones
  insert into public.sessions (course_id, starts_at, topic, duration_min, from_schedule)
  select p_course_id, p, 'Live class', c.meet_duration_min, true
  from private.planned_sessions(p_course_id) p
  where p > now() and not exists (select 1 from public.sessions s where s.course_id = p_course_id and s.starts_at = p);
  -- a new class length applies to future scheduled classes
  update public.sessions set duration_min = c.meet_duration_min, updated_at = now()
  where course_id = p_course_id and from_schedule and starts_at > now() and duration_min <> c.meet_duration_min;
end $$;

create function private.courses_sync_sessions() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  perform private.sync_sessions(new.id);
  return new;
end $$;
create trigger sync_sessions after insert or update of starts_on, ends_on, meet_days, meet_time, meet_duration_min, status
  on public.courses for each row execute function private.courses_sync_sessions();

create function public.set_course_schedule(p_course_id uuid, p_days smallint[], p_time time, p_duration_min int, p_schedule_text text) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  perform private.need(public.teaches(p_course_id));
  perform private.need((select status from public.courses where id = p_course_id) <> 'closed', 'This course is closed.');
  perform private.need(coalesce(array_length(p_days, 1), 0) > 0 and p_days <@ array[1,2,3,4,5,6,7]::smallint[], 'Pick at least one day', 'days');
  perform private.need(p_time is not null, 'Pick a start time', 'time');
  perform private.need(p_duration_min between 15 and 300, 'Enter 15 to 300 minutes', 'duration');
  update public.courses set meet_days = (select array_agg(distinct x order by x) from unnest(p_days) x), meet_time = p_time,
    meet_duration_min = p_duration_min, schedule_text = left(trim(p_schedule_text), 120)
  where id = p_course_id;
  select count(*) into n from public.sessions where course_id = p_course_id and from_schedule and starts_at > now();
  return n;
end $$;

-- Cancel (or restore) every class on a date, or on each date in a range, in India time.
create function public.cancel_sessions(p_course_id uuid, p_from date, p_to date, p_cancel boolean, p_note text default null) returns int
language plpgsql security definer set search_path = '' as $$
declare n int;
begin
  perform private.need(public.teaches(p_course_id));
  perform private.need(p_from is not null, 'Pick a date', 'from');
  perform private.need(p_to is null or (p_to >= p_from and p_to - p_from <= 366), 'The end date must be on or after the start date', 'to');
  update public.sessions set status = case when p_cancel then 'cancelled' else 'scheduled' end::public.session_status,
    note = case when p_cancel then nullif(left(trim(coalesce(p_note, '')), 200), '') else null end, updated_at = now()
  where course_id = p_course_id and (starts_at at time zone 'Asia/Kolkata')::date between p_from and coalesce(p_to, p_from)
    and status <> case when p_cancel then 'cancelled' else 'scheduled' end::public.session_status;
  get diagnostics n = row_count;
  return n;
end $$;

-- Editing one class by hand takes it out of the schedule's control.
create or replace function public.upsert_session(p_course_id uuid, p_starts_at timestamptz, p_topic text, p_id uuid default null, p_duration_min int default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform private.need(public.teaches(p_course_id));
  perform private.need(length(trim(p_topic)) > 0, 'Give the session a topic', 'topic');
  if p_id is not null then
    update public.sessions set from_schedule = from_schedule and starts_at = p_starts_at,
      starts_at = p_starts_at, topic = trim(p_topic), duration_min = coalesce(p_duration_min, duration_min), updated_at = now()
    where id = p_id and course_id = p_course_id returning id into v_id;
    perform private.need(v_id is not null);
    return v_id;
  end if;
  insert into public.sessions (course_id, starts_at, topic, duration_min) values (p_course_id, p_starts_at, trim(p_topic), coalesce(p_duration_min, 90)) returning id into v_id;
  return v_id;
end $$;

create or replace function public.set_session_status(p_id uuid, p_status public.session_status) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need(public.teaches((select course_id from public.sessions where id = p_id)));
  update public.sessions set status = p_status, updated_at = now(), note = case when p_status = 'scheduled' then null else note end where id = p_id;
end $$;

create or replace function public.mark_seen(p_course_id uuid, p_sections text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need(public.can_see_course_content(p_course_id));
  insert into public.section_seen (user_id, course_id, section, seen_at)
  select auth.uid(), p_course_id, s, now() from unnest(p_sections) s
  where s in ('assignments', 'files', 'announcements', 'grades', 'sessions')
  on conflict (user_id, course_id, section) do update set seen_at = excluded.seen_at;
end $$;

revoke execute on function public.set_course_schedule(uuid, smallint[], time, int, text) from public, anon;
grant execute on function public.set_course_schedule(uuid, smallint[], time, int, text) to authenticated;
revoke execute on function public.cancel_sessions(uuid, date, date, boolean, text) from public, anon;
grant execute on function public.cancel_sessions(uuid, date, date, boolean, text) to authenticated;
revoke execute on function private.planned_sessions(uuid) from public, anon, authenticated;
revoke execute on function private.sync_sessions(uuid) from public, anon, authenticated;

-- Courses created before this migration chose their days and time from a fixed
-- list that was saved only as text. Turn that text into a real schedule, which
-- creates their classes through the trigger above.
update public.courses set
  meet_days = case split_part(schedule_text, ' · ', 1)
    when 'Mon–Fri' then '{1,2,3,4,5}' when 'Mon–Thu' then '{1,2,3,4}' when 'Tue & Thu' then '{2,4}' else '{}' end::smallint[],
  meet_time = case split_part(schedule_text, ' · ', 2)
    when '9:30 PM IST' then '21:30' when '8:30 PM IST' then '20:30' when '10:00 PM IST' then '22:00' when '9:00 PM IST' then '21:00' end::time
where meet_time is null and status <> 'closed';
