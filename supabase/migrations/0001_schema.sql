-- SMELearn v1 schema: tables, permission helpers and row-level security.
-- Every write goes through a guarded function in 0002_functions.sql: no table
-- has insert/update/delete policies, so the browser can only read, and only
-- what these policies allow. Mirrors src/lib/data/mock.ts (POLICY).
--
-- Run on a fresh Supabase project, in order: 0001, 0002, 0003.

-- gen_random_uuid() is built into Postgres 13+.
create schema if not exists private;
revoke all on schema private from public, anon, authenticated;

-- ---------------------------------------------------------------- types
create type public.role as enum ('student', 'grader', 'instructor', 'admin');
create type public.user_status as enum ('active', 'deactivated');
create type public.course_status as enum ('draft', 'open', 'running', 'closed');
create type public.enrollment_status as enum ('requested', 'approved', 'rejected', 'withdrawn', 'removed');
create type public.session_status as enum ('scheduled', 'cancelled');
create type public.file_kind as enum ('note', 'recording');
create type public.late_policy as enum ('accept', 'block');
create type public.submission_status as enum ('checking', 'submitted', 'rejected');
create type public.check_status as enum ('pending', 'ok', 'rejected');
create type public.grade_status as enum ('draft', 'approved');
create type public.audit_kind as enum ('grades', 'roles', 'enrollments', 'courses');

-- ---------------------------------------------------------------- tables
create table public.profiles (
  id uuid primary key references auth.users on delete cascade,
  full_name text not null default '',
  role public.role not null default 'student',
  status public.user_status not null default 'active',
  time_zone text not null default 'America/New_York',
  onboarded_at timestamptz,
  prefs jsonb not null default '{"gradeMail": true, "remind": "60", "daily": true}',
  created_at timestamptz not null default now()
);

-- Email and phone live apart so a student's address is never readable by other users.
create table private.contacts (
  user_id uuid primary key references public.profiles on delete cascade,
  email text not null,
  phone text
);
create unique index contacts_email_idx on private.contacts (lower(email));

create table public.staff_invites (
  id uuid primary key default gen_random_uuid(),
  email text not null,
  role public.role not null check (role in ('instructor', 'grader')),
  token_hash text not null unique,
  invited_by uuid references public.profiles,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default now() + interval '7 days',
  used_at timestamptz,
  revoked_at timestamptz
);

create table public.domains (
  id uuid primary key default gen_random_uuid(),
  name text not null unique
);

create table public.courses (
  id uuid primary key default gen_random_uuid(),
  domain_id uuid not null references public.domains,
  name text not null,
  description text not null default '',
  instructor_id uuid not null references public.profiles,
  starts_on date not null,
  ends_on date not null,
  seats int not null check (seats between 1 and 500),
  status public.course_status not null default 'draft',
  schedule_text text not null default '',
  zoom_url text,
  closed_at timestamptz,
  files_expire_on date,
  created_at timestamptz not null default now(),
  check (ends_on > starts_on)
);
create unique index courses_name_idx on public.courses (lower(name));

-- Graders who may be put on this course's assignments (not in the original 18-table design).
create table public.course_graders (
  course_id uuid references public.courses on delete cascade,
  grader_id uuid references public.profiles,
  primary key (course_id, grader_id)
);

create table public.enrollments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses on delete cascade,
  student_id uuid not null references public.profiles,
  status public.enrollment_status not null default 'requested',
  requested_at timestamptz not null default now(),
  decided_by uuid references public.profiles,
  decided_at timestamptz,
  unique (course_id, student_id)
);

create table public.sessions (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses on delete cascade,
  starts_at timestamptz not null,
  duration_min int not null default 90,
  topic text not null,
  status public.session_status not null default 'scheduled'
);
create index on public.sessions (course_id, starts_at);

create table public.course_files (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses on delete cascade,
  kind public.file_kind not null,
  title text not null,
  storage_path text,
  url text,
  size_bytes bigint,
  uploaded_by uuid references public.profiles,
  created_at timestamptz not null default now(),
  check ((kind = 'note' and storage_path is not null) or (kind = 'recording' and url is not null))
);

create table public.announcements (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses on delete cascade,
  title text not null,
  body text not null,
  author_id uuid references public.profiles,
  created_at timestamptz not null default now(),
  emailed_at timestamptz
);

create table public.assignments (
  id uuid primary key default gen_random_uuid(),
  course_id uuid not null references public.courses on delete cascade,
  title text not null,
  instructions text not null default '',
  due_at timestamptz not null,
  points numeric not null default 0,
  allowed_types text[] not null default '{}', -- empty means any type
  late_policy public.late_policy not null default 'accept',
  published_at timestamptz,
  created_at timestamptz not null default now()
);

create table public.rubric_criteria (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments on delete cascade,
  label text not null,
  max_points numeric not null check (max_points > 0),
  position int not null
);

create table public.assignment_graders (
  assignment_id uuid references public.assignments on delete cascade,
  grader_id uuid references public.profiles,
  primary key (assignment_id, grader_id)
);

create table public.submissions (
  id uuid primary key default gen_random_uuid(),
  assignment_id uuid not null references public.assignments on delete cascade,
  student_id uuid not null references public.profiles,
  current_version int not null default 0,
  submitted_at timestamptz,
  is_late boolean not null default false,
  status public.submission_status not null default 'checking',
  unique (assignment_id, student_id)
);

create table public.submission_files (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null references public.submissions on delete cascade,
  version int not null,
  storage_path text not null unique,
  file_name text not null,
  file_type text not null,
  size_bytes bigint not null,
  check_status public.check_status not null default 'pending',
  check_note text,
  zip_listing jsonb,
  deleted_at timestamptz,
  created_at timestamptz not null default now()
);
create index on public.submission_files (submission_id, version);

create table public.grades (
  id uuid primary key default gen_random_uuid(),
  submission_id uuid not null unique references public.submissions on delete cascade,
  score numeric not null,
  criterion_scores jsonb,
  feedback text not null default '',
  graded_by uuid references public.profiles,
  graded_at timestamptz not null default now(),
  status public.grade_status not null default 'draft',
  approved_by uuid references public.profiles,
  approved_at timestamptz
);

create table public.grading_holds (
  submission_id uuid primary key references public.submissions on delete cascade,
  grader_id uuid not null references public.profiles,
  held_at timestamptz not null default now()
);

create table public.email_outbox (
  id uuid primary key default gen_random_uuid(),
  to_user_id uuid references public.profiles on delete cascade,
  to_email text,
  template text not null,
  data jsonb not null default '{}',
  dedupe_key text not null unique,
  status text not null default 'queued' check (status in ('queued', 'sent', 'failed')),
  attempts int not null default 0,
  created_at timestamptz not null default now(),
  sent_at timestamptz,
  error text
);

create table public.audit_log (
  id uuid primary key default gen_random_uuid(),
  actor_id uuid references public.profiles on delete set null,
  action text not null,
  kind public.audit_kind not null,
  summary text not null,
  detail text not null default '',
  at timestamptz not null default now()
);
create index on public.audit_log (at desc);

-- Portal policies the admin can change (not in the original 18-table design).
create table public.app_settings (
  id int primary key default 1 check (id = 1),
  retention_days int not null default 90,
  max_upload_mb int not null default 20,
  require_approval boolean not null default true
);
insert into public.app_settings default values;

-- ---------------------------------------------------------------- helpers
-- security definer so policies can call them without recursing into RLS.
create function public.is_active() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and status = 'active')
$$;
create function public.is_admin() returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and status = 'active' and role = 'admin')
$$;
-- The course's instructor, or any admin.
create function public.teaches(p_course uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_active() and (public.is_admin() or exists (select 1 from public.courses where id = p_course and instructor_id = auth.uid()))
$$;
-- The course's own instructor only (closing a course).
create function public.instructs(p_course uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_active() and exists (select 1 from public.courses where id = p_course and instructor_id = auth.uid())
$$;
create function public.grades_assignment(p_assignment uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_active() and exists (select 1 from public.assignment_graders where assignment_id = p_assignment and grader_id = auth.uid())
$$;
create function public.grades_in(p_course uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_active() and (
    exists (select 1 from public.course_graders where course_id = p_course and grader_id = auth.uid())
    or exists (select 1 from public.assignment_graders g join public.assignments a on a.id = g.assignment_id where a.course_id = p_course and g.grader_id = auth.uid()))
$$;
create function public.enrolled(p_course uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_active() and exists (select 1 from public.enrollments where course_id = p_course and student_id = auth.uid() and status = 'approved')
$$;
create function public.can_see_course_content(p_course uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select public.teaches(p_course) or public.grades_in(p_course) or public.enrolled(p_course)
$$;
create function public.can_see_student(p_student uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_active() and (
    p_student = auth.uid() or public.is_admin()
    or exists (select 1 from public.enrollments e join public.courses c on c.id = e.course_id where e.student_id = p_student and c.instructor_id = auth.uid())
    or exists (select 1 from public.submissions s join public.assignment_graders g on g.assignment_id = s.assignment_id where s.student_id = p_student and g.grader_id = auth.uid()))
$$;
create function public.can_see_submission(p_submission uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select public.is_active() and exists (
    select 1 from public.submissions s join public.assignments a on a.id = s.assignment_id
    where s.id = p_submission and (s.student_id = auth.uid() or public.grades_assignment(a.id) or public.teaches(a.course_id)))
$$;

-- ---------------------------------------------------------------- row-level security
alter table public.profiles enable row level security;
alter table public.staff_invites enable row level security;
alter table public.domains enable row level security;
alter table public.courses enable row level security;
alter table public.course_graders enable row level security;
alter table public.enrollments enable row level security;
alter table public.sessions enable row level security;
alter table public.course_files enable row level security;
alter table public.announcements enable row level security;
alter table public.assignments enable row level security;
alter table public.rubric_criteria enable row level security;
alter table public.assignment_graders enable row level security;
alter table public.submissions enable row level security;
alter table public.submission_files enable row level security;
alter table public.grades enable row level security;
alter table public.grading_holds enable row level security;
alter table public.email_outbox enable row level security; -- no policies: server (service role) only
alter table public.audit_log enable row level security;
alter table public.app_settings enable row level security;

create policy read on public.profiles for select to authenticated using (public.is_active() and (role <> 'student' or public.can_see_student(id)));
create policy read on public.staff_invites for select to authenticated using (public.is_admin());
create policy read on public.domains for select to authenticated using (public.is_active());
create policy read on public.courses for select to authenticated using (
  public.is_active() and (public.is_admin() or instructor_id = auth.uid() or public.grades_in(id) or status in ('open', 'running')
    or exists (select 1 from public.enrollments e where e.course_id = courses.id and e.student_id = auth.uid())));
create policy read on public.course_graders for select to authenticated using (public.teaches(course_id) or (public.is_active() and grader_id = auth.uid()));
create policy read on public.enrollments for select to authenticated using (public.is_active() and (student_id = auth.uid() or public.teaches(course_id)));
create policy read on public.sessions for select to authenticated using (public.can_see_course_content(course_id));
create policy read on public.course_files for select to authenticated using (public.can_see_course_content(course_id));
create policy read on public.announcements for select to authenticated using (public.can_see_course_content(course_id));
create policy read on public.assignments for select to authenticated using (
  public.teaches(course_id) or public.grades_in(course_id) or (public.enrolled(course_id) and published_at is not null));
create policy read on public.rubric_criteria for select to authenticated using (
  exists (select 1 from public.assignments a where a.id = assignment_id)); -- the assignments policy applies inside
create policy read on public.assignment_graders for select to authenticated using (
  (public.is_active() and grader_id = auth.uid()) or exists (select 1 from public.assignments a where a.id = assignment_id and public.teaches(a.course_id)));
create policy read on public.submissions for select to authenticated using (public.can_see_submission(id));
create policy read on public.submission_files for select to authenticated using (
  public.can_see_submission(submission_id)
  and (check_status <> 'pending' or exists (select 1 from public.submissions s where s.id = submission_id and s.student_id = auth.uid())));
create policy read on public.grades for select to authenticated using (
  exists (select 1 from public.submissions s join public.assignments a on a.id = s.assignment_id
    where s.id = submission_id and public.is_active()
      and (public.teaches(a.course_id) or public.grades_assignment(a.id) or (s.student_id = auth.uid() and grades.status = 'approved'))));
create policy read on public.grading_holds for select to authenticated using (
  exists (select 1 from public.submissions s join public.assignments a on a.id = s.assignment_id
    where s.id = submission_id and (public.teaches(a.course_id) or public.grades_assignment(a.id))));
create policy read on public.audit_log for select to authenticated using (public.is_admin());
create policy read on public.app_settings for select to authenticated using (public.is_active());

-- Reads only. Writes happen inside the functions.
revoke all on all tables in schema public from anon, authenticated;
grant select on all tables in schema public to authenticated;
revoke select on public.email_outbox from authenticated;
grant all on all tables in schema public to service_role;

-- ---------------------------------------------------------------- new users
-- Every Google sign-in creates a student. Staff become instructors or graders
-- only through accept_invite (called by /auth/callback with the invite token).
create function private.handle_new_user() returns trigger language plpgsql security definer set search_path = '' as $$
begin
  insert into public.profiles (id, full_name)
  values (new.id, coalesce(new.raw_user_meta_data->>'full_name', new.raw_user_meta_data->>'name', split_part(new.email, '@', 1)));
  insert into private.contacts (user_id, email) values (new.id, lower(new.email));
  return new;
end $$;
create trigger on_auth_user_created after insert on auth.users for each row execute function private.handle_new_user();
