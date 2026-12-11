-- SMATech LMS: assignments/capstone extras, email log, Google Drive connection.
-- Run after 0002 in Supabase > SQL Editor.

-- Assignments ---------------------------------------------------------------
alter table assignments add column if not exists attachment_url text;
alter table assignments add column if not exists allow_resubmit boolean not null default true;
alter table assignments add column if not exists published_at timestamptz;

-- Submissions: students may update their own until graded (or if resubmission is allowed).
drop policy if exists submissions_student_update on submissions;
create policy submissions_student_update on submissions for update to authenticated
  using (
    student_id = auth.uid()
    and exists (select 1 from assignments a where a.id = assignment_id and a.published and is_enrolled(a.batch_id)
                and (submissions.graded_at is null or a.allow_resubmit))
  )
  with check (student_id = auth.uid());

-- Students can't set their own marks/feedback; late flag is computed here.
create or replace function guard_submission() returns trigger
language plpgsql security definer set search_path = public as $$
declare a assignments%rowtype;
begin
  select * into a from assignments where id = new.assignment_id;
  if auth.uid() is not null and not can_manage_batch(a.batch_id) then
    -- a (re)submission by the student clears any earlier grade and is re-checked for lateness
    new.marks = null; new.rubric_scores = null; new.feedback = null; new.graded_by = null; new.graded_at = null;
    new.submitted_at = now();
    new.is_late = a.due_at is not null and new.submitted_at > a.due_at;
  end if;
  return new;
end $$;

drop trigger if exists submissions_guard on submissions;
create trigger submissions_guard before insert or update on submissions
  for each row execute function guard_submission();

create trigger submissions_log after update on submissions
  for each row when (old.graded_at is distinct from new.graded_at) execute function log_activity();
create trigger assignments_log after insert or update or delete on assignments
  for each row execute function log_activity();
create trigger announcements_log after insert or delete on announcements
  for each row execute function log_activity();

-- Email log: one row per email sent, so reminders are never sent twice.
create table if not exists notification_log (
  id bigint generated always as identity primary key,
  kind text not null,
  entity_id text not null,
  user_id uuid references profiles(id) on delete cascade,
  email text not null,
  sent_at timestamptz not null default now(),
  unique (kind, entity_id, email)
);
alter table notification_log enable row level security;
create policy notification_log_admin on notification_log for select to authenticated using (is_admin());

-- Integrations (Google Drive tokens etc.). No policies: only the server (service role) can read it.
create table if not exists integrations (
  key text primary key,
  data jsonb not null,
  updated_at timestamptz not null default now()
);
alter table integrations enable row level security;

-- Batch Drive sub-folders (notes / recordings / assignments)
alter table batches add column if not exists drive_folders jsonb;

-- Mentor activity for the admin dashboard
create or replace view mentor_activity with (security_invoker = true) as
select
  p.id as mentor_id, p.name, p.email,
  (select count(*) from batch_mentors bm where bm.mentor_id = p.id) as batches,
  (select max(at) from activity_log l where l.actor_id = p.id) as last_active,
  (select count(*) from activity_log l where l.actor_id = p.id and l.at > now() - interval '7 days') as actions_7d
from profiles p
where p.role = 'mentor';
grant select on mentor_activity to authenticated;
