-- SMATech LMS: sessions calendar, attendance import, materials as Drive links.
-- Run after 0001_init.sql in Supabase > SQL Editor.

-- Sessions: per-day duration override; IST date+time -> UTC instant helper.
alter table sessions add column if not exists duration_min int check (duration_min > 0);

create or replace function session_start_utc(d date, t time) returns timestamptz
language sql immutable as $$
  select (d + t) at time zone 'Asia/Kolkata';
$$;

-- Create one session per scheduled weekday between the batch's start and end dates.
-- Existing sessions are kept (so per-day changes survive). Returns how many were added.
create or replace function generate_sessions(p_batch_id uuid) returns int
language plpgsql security definer set search_path = public as $$
declare b batches%rowtype; n int;
begin
  if not can_manage_batch(p_batch_id) then raise exception 'Not allowed'; end if;
  select * into b from batches where id = p_batch_id;
  insert into sessions (batch_id, date, start_time_ist)
  select b.id, d::date, b.start_time_ist
  from generate_series(b.start_date, b.end_date, interval '1 day') d
  where extract(isodow from d)::smallint = any (b.days)
  on conflict (batch_id, date) do nothing;
  get diagnostics n = row_count;
  return n;
end $$;
revoke execute on function generate_sessions from public, anon;
grant execute on function generate_sessions to authenticated;

-- Raw Zoom participants (from the API or a CSV), kept so the mentor can fix unmatched names.
create table if not exists zoom_participants (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions(id) on delete cascade,
  name text not null,
  email text,
  minutes int not null default 0,
  matched_student_id uuid references profiles(id) on delete set null,
  source attendance_source not null default 'zoom',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists zoom_participants_session on zoom_participants (session_id);
create trigger zoom_participants_updated_at before update on zoom_participants
  for each row execute function set_updated_at();

alter table zoom_participants enable row level security;
create policy zoom_participants_manage on zoom_participants for all to authenticated
  using (exists (select 1 from sessions s where s.id = session_id and can_manage_batch(s.batch_id)))
  with check (exists (select 1 from sessions s where s.id = session_id and can_manage_batch(s.batch_id)));

-- Materials: allow a plain Drive/URL link until the Drive API is connected.
alter table materials alter column drive_file_id drop not null;
alter table materials add column if not exists url text;
alter table materials add constraint materials_has_target check (drive_file_id is not null or url is not null);

-- Attendance summary per approved student per batch (only confirmed sessions count).
-- Present = 1, partial = 0.5, excused sessions are left out of the total.
create or replace view attendance_summary with (security_invoker = true) as
select
  e.batch_id,
  e.student_id,
  count(a.id) filter (where a.status <> 'excused') as sessions_counted,
  count(a.id) filter (where a.status = 'present') as present,
  count(a.id) filter (where a.status = 'partial') as partial,
  count(a.id) filter (where a.status = 'absent') as absent,
  case when count(a.id) filter (where a.status <> 'excused') = 0 then null
       else round(100.0 * (count(a.id) filter (where a.status = 'present')
                           + 0.5 * count(a.id) filter (where a.status = 'partial'))
                  / count(a.id) filter (where a.status <> 'excused'), 1)
  end as percent
from enrollments e
left join sessions s on s.batch_id = e.batch_id and s.status = 'held'
left join attendance a on a.session_id = s.id and a.student_id = e.student_id and a.confirmed_at is not null
where e.status = 'approved'
group by e.batch_id, e.student_id;

grant select on attendance_summary to authenticated;
