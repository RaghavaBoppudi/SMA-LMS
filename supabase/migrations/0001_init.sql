-- SMATech LMS: initial schema
-- Run in Supabase > SQL Editor (or `supabase db push`).
-- Spec section 4. The spec's "users" table is `profiles` here, keyed by auth.users.id.

create extension if not exists pgcrypto;

-- ---------------------------------------------------------------------------
-- Enums
-- ---------------------------------------------------------------------------
create type user_role as enum ('admin', 'mentor', 'student');
create type user_status as enum ('pending', 'active', 'inactive'); -- pending = signup form not done
create type batch_status as enum ('draft', 'open', 'running', 'closed');
create type enrollment_status as enum ('requested', 'approved', 'rejected', 'removed');
create type session_status as enum ('scheduled', 'held', 'cancelled');
create type attendance_status as enum ('present', 'partial', 'absent', 'excused');
create type attendance_source as enum ('zoom', 'csv', 'manual');
create type material_type as enum ('note', 'recording', 'other');

-- ---------------------------------------------------------------------------
-- updated_at helper
-- ---------------------------------------------------------------------------
create or replace function set_updated_at() returns trigger
language plpgsql as $$
begin
  new.updated_at = now();
  return new;
end $$;

-- ---------------------------------------------------------------------------
-- Tables
-- ---------------------------------------------------------------------------
create table profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null unique,
  name text,
  phone text,
  role user_role not null default 'student',
  github_profile text,
  repo_url text,
  time_zone text,
  status user_status not null default 'pending',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Admin invites (mentors/admins). On first login the invited role is applied.
create table invites (
  id uuid primary key default gen_random_uuid(),
  email text not null unique,
  role user_role not null default 'mentor',
  invited_by uuid references profiles(id),
  accepted_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table tracks (
  id uuid primary key default gen_random_uuid(),
  name text not null unique,
  description text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Which tracks a mentor may create batches for (multi-track ready).
create table track_mentors (
  track_id uuid not null references tracks(id) on delete cascade,
  mentor_id uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (track_id, mentor_id)
);

create table batches (
  id uuid primary key default gen_random_uuid(),
  track_id uuid not null references tracks(id),
  name text not null,
  description text,
  start_date date not null,
  end_date date not null,
  days smallint[] not null default '{1,2,3,4,5}', -- ISO weekday 1=Mon..7=Sun
  start_time_ist time not null default '21:30',
  duration_min int not null default 90 check (duration_min > 0),
  capacity int not null default 100 check (capacity > 0),
  status batch_status not null default 'draft',
  zoom_link text,
  zoom_meeting_id text,
  drive_folder_id text,
  present_threshold numeric(3,2) not null default 0.50 check (present_threshold between 0 and 1),
  created_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (end_date >= start_date)
);

create table batch_mentors (
  batch_id uuid not null references batches(id) on delete cascade,
  mentor_id uuid not null references profiles(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (batch_id, mentor_id)
);

create table enrollments (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references batches(id) on delete cascade,
  student_id uuid not null references profiles(id) on delete cascade,
  status enrollment_status not null default 'requested',
  drive_permission_id text,
  decided_by uuid references profiles(id),
  decided_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (batch_id, student_id)
);

create table sessions (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references batches(id) on delete cascade,
  date date not null,
  start_time_ist time not null,
  zoom_link text, -- per-day override, null = batch link
  zoom_meeting_uuid text,
  topic text,
  status session_status not null default 'scheduled',
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (batch_id, date)
);

create table attendance (
  id uuid primary key default gen_random_uuid(),
  session_id uuid not null references sessions(id) on delete cascade,
  student_id uuid not null references profiles(id) on delete cascade,
  minutes int not null default 0,
  status attendance_status not null default 'absent',
  source attendance_source not null default 'manual',
  confirmed_by uuid references profiles(id),
  confirmed_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (session_id, student_id)
);

create table materials (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references batches(id) on delete cascade,
  session_id uuid references sessions(id) on delete set null,
  type material_type not null default 'note',
  title text not null,
  drive_file_id text not null,
  uploaded_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table assignments (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid not null references batches(id) on delete cascade,
  title text not null,
  instructions text,
  due_at timestamptz,
  max_marks int not null default 100,
  is_capstone boolean not null default false,
  rubric jsonb,
  topic_tags text[] not null default '{}',
  published boolean not null default false,
  created_by uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references assignments(id) on delete cascade,
  student_id uuid not null references profiles(id) on delete cascade,
  repo_url text not null,
  note text,
  submitted_at timestamptz not null default now(),
  is_late boolean not null default false,
  marks numeric,
  rubric_scores jsonb,
  feedback text,
  graded_by uuid references profiles(id),
  graded_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (assignment_id, student_id)
);

create table announcements (
  id uuid primary key default gen_random_uuid(),
  batch_id uuid references batches(id) on delete cascade, -- null = everyone
  title text not null,
  body text not null,
  author_id uuid references profiles(id),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table activity_log (
  id bigint generated always as identity primary key,
  actor_id uuid references profiles(id),
  action text not null,
  entity text not null,
  entity_id text,
  details jsonb,
  at timestamptz not null default now()
);

create index on enrollments (student_id);
create index on enrollments (batch_id, status);
create index on batch_mentors (mentor_id);
create index on batches (status);
create index on sessions (batch_id, date);
create index on attendance (student_id);
create index on materials (batch_id);
create index on assignments (batch_id);
create index on submissions (student_id);

-- updated_at triggers
do $$
declare t text;
begin
  foreach t in array array['profiles','invites','tracks','batches','enrollments','sessions',
                           'attendance','materials','assignments','submissions','announcements']
  loop
    execute format('create trigger %I_updated_at before update on %I for each row execute function set_updated_at()', t, t);
  end loop;
end $$;

-- ---------------------------------------------------------------------------
-- Access helpers (security definer so they can be used inside RLS policies
-- without recursive policy checks).
-- ---------------------------------------------------------------------------
create or replace function current_role_is(r user_role) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and role = r and status <> 'inactive');
$$;

create or replace function is_admin() returns boolean
language sql stable security definer set search_path = public as $$
  select current_role_is('admin');
$$;

create or replace function is_active_user() returns boolean
language sql stable security definer set search_path = public as $$
  select exists (select 1 from profiles where id = auth.uid() and status <> 'inactive');
$$;

create or replace function is_batch_mentor(b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from batch_mentors bm join profiles p on p.id = bm.mentor_id
    where bm.batch_id = b and bm.mentor_id = auth.uid() and p.status = 'active'
  );
$$;

create or replace function is_track_mentor(t uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from track_mentors tm join profiles p on p.id = tm.mentor_id
    where tm.track_id = t and tm.mentor_id = auth.uid() and p.status = 'active'
  );
$$;

create or replace function is_enrolled(b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from enrollments e join profiles p on p.id = e.student_id
    where e.batch_id = b and e.student_id = auth.uid() and e.status = 'approved' and p.status = 'active'
  );
$$;

-- Can the current user manage (admin or assigned mentor) this batch?
create or replace function can_manage_batch(b uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select is_admin() or is_batch_mentor(b);
$$;

-- Mentor can see a student's profile if the student is (or asked to be) in one of their batches.
create or replace function mentor_sees_student(s uuid) returns boolean
language sql stable security definer set search_path = public as $$
  select exists (
    select 1 from enrollments e join batch_mentors bm on bm.batch_id = e.batch_id
    where e.student_id = s and bm.mentor_id = auth.uid()
  );
$$;

-- ---------------------------------------------------------------------------
-- New auth user -> profile (role from invite if any)
-- ---------------------------------------------------------------------------
create or replace function handle_new_user() returns trigger
language plpgsql security definer set search_path = public as $$
declare inv invites%rowtype;
begin
  select * into inv from invites where lower(email) = lower(new.email);
  insert into profiles (id, email, name, role)
  values (
    new.id,
    lower(new.email),
    coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name'),
    coalesce(inv.role, 'student')
  );
  if inv.id is not null then
    update invites set accepted_at = now() where id = inv.id;
  end if;
  return new;
end $$;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function handle_new_user();

-- Users may edit their own profile but never their own role, status or email.
-- (auth.uid() is null for the service role / SQL editor, which is allowed.)
create or replace function guard_profile_update() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if auth.uid() is not null and not is_admin() then
    if new.role <> old.role or new.email <> old.email then
      raise exception 'Not allowed to change role or email';
    end if;
    -- a user may only move themselves from pending -> active (finishing signup)
    if new.status <> old.status and not (old.status = 'pending' and new.status = 'active' and new.id = auth.uid()) then
      raise exception 'Not allowed to change status';
    end if;
  end if;
  return new;
end $$;

create trigger profiles_guard before update on profiles
  for each row execute function guard_profile_update();

-- Students may only create a 'requested' enrollment for an open batch, and
-- only managers may decide. Enforced here in addition to RLS.
create or replace function guard_enrollment() returns trigger
language plpgsql security definer set search_path = public as $$
declare approved_count int; cap int;
begin
  if auth.uid() is null then return new; end if;

  if tg_op = 'INSERT' and not can_manage_batch(new.batch_id) then
    if new.student_id <> auth.uid() or new.status <> 'requested' then
      raise exception 'Students can only request to join';
    end if;
    if not exists (select 1 from batches where id = new.batch_id and status = 'open') then
      raise exception 'Batch is not open for enrollment';
    end if;
  end if;

  if tg_op = 'UPDATE' then
    if not can_manage_batch(new.batch_id) then
      -- a student may re-request after being rejected/removed only via delete+insert; block updates
      raise exception 'Not allowed';
    end if;
    if new.status is distinct from old.status then
      new.decided_by = auth.uid();
      new.decided_at = now();
    end if;
  end if;

  if new.status = 'approved' and (tg_op = 'INSERT' or old.status <> 'approved') then
    select capacity into cap from batches where id = new.batch_id;
    select count(*) into approved_count from enrollments where batch_id = new.batch_id and status = 'approved';
    if approved_count >= cap then
      raise exception 'Batch is full (capacity %)', cap;
    end if;
  end if;

  return new;
end $$;

create trigger enrollments_guard before insert or update on enrollments
  for each row execute function guard_enrollment();

-- Create a batch and make the creating mentor its mentor, atomically.
create or replace function create_batch(
  p_track_id uuid, p_name text, p_description text, p_start_date date, p_end_date date,
  p_days smallint[], p_start_time_ist time, p_duration_min int, p_capacity int,
  p_status batch_status, p_mentor_ids uuid[]
) returns uuid
language plpgsql security definer set search_path = public as $$
declare new_id uuid; m uuid;
begin
  if not (is_admin() or is_track_mentor(p_track_id)) then
    raise exception 'Not allowed to create a batch for this track';
  end if;
  insert into batches (track_id, name, description, start_date, end_date, days, start_time_ist,
                       duration_min, capacity, status, created_by)
  values (p_track_id, p_name, p_description, p_start_date, p_end_date, p_days, p_start_time_ist,
          p_duration_min, p_capacity, p_status, auth.uid())
  returning id into new_id;

  if current_role_is('mentor') then
    insert into batch_mentors (batch_id, mentor_id) values (new_id, auth.uid()) on conflict do nothing;
  end if;
  foreach m in array coalesce(p_mentor_ids, '{}') loop
    if exists (select 1 from profiles where id = m and role in ('mentor','admin')) then
      insert into batch_mentors (batch_id, mentor_id) values (new_id, m) on conflict do nothing;
    end if;
  end loop;

  insert into activity_log (actor_id, action, entity, entity_id, details)
  values (auth.uid(), 'create', 'batch', new_id::text, jsonb_build_object('name', p_name));
  return new_id;
end $$;

-- Generic activity logging for key tables.
create or replace function log_activity() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  insert into activity_log (actor_id, action, entity, entity_id, details)
  values (
    auth.uid(), lower(tg_op), tg_table_name,
    coalesce((case when tg_op = 'DELETE' then old.id else new.id end)::text, null),
    case when tg_op = 'UPDATE' then jsonb_build_object('old', to_jsonb(old), 'new', to_jsonb(new))
         when tg_op = 'DELETE' then to_jsonb(old) else to_jsonb(new) end
  );
  return null;
end $$;

create trigger enrollments_log after insert or update or delete on enrollments
  for each row execute function log_activity();
create trigger batches_log after update or delete on batches
  for each row execute function log_activity();
create trigger tracks_log after insert or update or delete on tracks
  for each row execute function log_activity();
create trigger invites_log after insert or update or delete on invites
  for each row execute function log_activity();

-- Profile role/status changes are logged (but not every profile edit).
create or replace function log_profile_admin_change() returns trigger
language plpgsql security definer set search_path = public as $$
begin
  if new.role <> old.role or new.status <> old.status then
    insert into activity_log (actor_id, action, entity, entity_id, details)
    values (auth.uid(), 'update', 'profiles', new.id::text,
            jsonb_build_object('role', jsonb_build_array(old.role, new.role),
                               'status', jsonb_build_array(old.status, new.status)));
  end if;
  return new;
end $$;
create trigger profiles_log after update on profiles
  for each row execute function log_profile_admin_change();

-- ---------------------------------------------------------------------------
-- Public catalogue: open batches with safe columns only (no Zoom link / Drive id).
-- Runs with the view owner's rights so students can browse open batches
-- without seeing the full batches row.
-- ---------------------------------------------------------------------------
create view batch_catalogue with (security_barrier) as
  select b.id, b.track_id, t.name as track_name, b.name, b.description, b.start_date, b.end_date,
         b.days, b.start_time_ist, b.duration_min, b.capacity,
         (select count(*) from enrollments e where e.batch_id = b.id and e.status = 'approved')::int as approved_count
  from batches b join tracks t on t.id = b.track_id
  where b.status = 'open' and is_active_user();

grant select on batch_catalogue to authenticated;

-- ---------------------------------------------------------------------------
-- Row-level security
-- ---------------------------------------------------------------------------
alter table profiles enable row level security;
alter table invites enable row level security;
alter table tracks enable row level security;
alter table track_mentors enable row level security;
alter table batches enable row level security;
alter table batch_mentors enable row level security;
alter table enrollments enable row level security;
alter table sessions enable row level security;
alter table attendance enable row level security;
alter table materials enable row level security;
alter table assignments enable row level security;
alter table submissions enable row level security;
alter table announcements enable row level security;
alter table activity_log enable row level security;

-- profiles
create policy profiles_select on profiles for select to authenticated using (
  id = auth.uid() or is_admin() or (current_role_is('mentor') and (role in ('mentor','admin') or mentor_sees_student(id)))
);
create policy profiles_update_self on profiles for update to authenticated
  using (id = auth.uid() and status <> 'inactive') with check (id = auth.uid());
create policy profiles_admin_update on profiles for update to authenticated
  using (is_admin()) with check (is_admin());

-- invites: admin only
create policy invites_admin on invites for all to authenticated using (is_admin()) with check (is_admin());

-- tracks: everyone signed in reads; admin writes
create policy tracks_select on tracks for select to authenticated using (is_active_user());
create policy tracks_admin on tracks for all to authenticated using (is_admin()) with check (is_admin());

-- track_mentors
create policy track_mentors_select on track_mentors for select to authenticated
  using (is_admin() or mentor_id = auth.uid());
create policy track_mentors_admin on track_mentors for all to authenticated using (is_admin()) with check (is_admin());

-- batches: managers and approved students see full rows; open-batch browsing goes through batch_catalogue.
-- Inserts go through create_batch().
create policy batches_select on batches for select to authenticated
  using (can_manage_batch(id) or is_enrolled(id));
create policy batches_update on batches for update to authenticated
  using (can_manage_batch(id)) with check (can_manage_batch(id));
create policy batches_delete on batches for delete to authenticated using (is_admin());

-- batch_mentors
create policy batch_mentors_select on batch_mentors for select to authenticated
  using (can_manage_batch(batch_id) or is_enrolled(batch_id));
create policy batch_mentors_write on batch_mentors for all to authenticated
  using (is_admin()) with check (is_admin());

-- enrollments
create policy enrollments_select on enrollments for select to authenticated
  using (student_id = auth.uid() or can_manage_batch(batch_id));
create policy enrollments_insert on enrollments for insert to authenticated
  with check (
    (student_id = auth.uid() and current_role_is('student') and exists (select 1 from profiles where id = auth.uid() and status = 'active'))
    or can_manage_batch(batch_id)
  );
create policy enrollments_update on enrollments for update to authenticated
  using (can_manage_batch(batch_id)) with check (can_manage_batch(batch_id));
create policy enrollments_delete on enrollments for delete to authenticated
  using ((student_id = auth.uid() and status in ('requested','rejected','removed')) or is_admin());

-- sessions
create policy sessions_select on sessions for select to authenticated
  using (can_manage_batch(batch_id) or is_enrolled(batch_id));
create policy sessions_write on sessions for all to authenticated
  using (can_manage_batch(batch_id)) with check (can_manage_batch(batch_id));

-- attendance
create policy attendance_select on attendance for select to authenticated using (
  student_id = auth.uid()
  or exists (select 1 from sessions s where s.id = session_id and can_manage_batch(s.batch_id))
);
create policy attendance_write on attendance for all to authenticated
  using (exists (select 1 from sessions s where s.id = session_id and can_manage_batch(s.batch_id)))
  with check (exists (select 1 from sessions s where s.id = session_id and can_manage_batch(s.batch_id)));

-- materials
create policy materials_select on materials for select to authenticated
  using (can_manage_batch(batch_id) or is_enrolled(batch_id));
create policy materials_write on materials for all to authenticated
  using (can_manage_batch(batch_id)) with check (can_manage_batch(batch_id));

-- assignments (students see published ones only)
create policy assignments_select on assignments for select to authenticated
  using (can_manage_batch(batch_id) or (published and is_enrolled(batch_id)));
create policy assignments_write on assignments for all to authenticated
  using (can_manage_batch(batch_id)) with check (can_manage_batch(batch_id));

-- submissions
create policy submissions_select on submissions for select to authenticated using (
  student_id = auth.uid()
  or exists (select 1 from assignments a where a.id = assignment_id and can_manage_batch(a.batch_id))
);
create policy submissions_student_insert on submissions for insert to authenticated with check (
  student_id = auth.uid()
  and exists (select 1 from assignments a where a.id = assignment_id and a.published and is_enrolled(a.batch_id))
);
create policy submissions_student_update on submissions for update to authenticated
  using (student_id = auth.uid() and graded_at is null) with check (student_id = auth.uid() and marks is null);
create policy submissions_mentor_update on submissions for update to authenticated
  using (exists (select 1 from assignments a where a.id = assignment_id and can_manage_batch(a.batch_id)))
  with check (exists (select 1 from assignments a where a.id = assignment_id and can_manage_batch(a.batch_id)));

-- announcements
create policy announcements_select on announcements for select to authenticated using (
  (batch_id is null and is_active_user()) or can_manage_batch(batch_id) or is_enrolled(batch_id)
);
create policy announcements_write on announcements for all to authenticated using (
  (batch_id is null and is_admin()) or (batch_id is not null and can_manage_batch(batch_id))
) with check (
  (batch_id is null and is_admin()) or (batch_id is not null and can_manage_batch(batch_id))
);

-- activity_log: admin reads; writes only via triggers
create policy activity_log_select on activity_log for select to authenticated using (is_admin());

-- Lock down helper functions from anonymous callers
revoke execute on function create_batch from public, anon;
grant execute on function create_batch to authenticated;

-- ---------------------------------------------------------------------------
-- Seed: v1 track
-- ---------------------------------------------------------------------------
insert into tracks (name, description) values
  ('AI/ML & Data Science',
   'SQL, Python, Pandas, visualisation, data warehousing, database design, statistics, ML, NLP, transformers, prompt engineering and GenAI, with an end-to-end capstone.')
on conflict (name) do nothing;
