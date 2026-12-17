-- SMELearn: students change or delete their own submission until the due date,
-- and the instructor (not the admin) sets the largest upload per assignment.
--
-- 1. withdraw_submission: a student deletes their submission and its files.
--    Only their own, only before the due date, only while the course is open
--    and nothing has been graded. Returns the stored files for the server to
--    remove from Storage. Students still have no direct write access to any
--    table (0001 grants select only), and the Storage policy from 0003 still
--    refuses a student deleting a checked file, so this function is the one way
--    a submission can be deleted by a student. Each one is in the activity log.
-- 2. begin_submission: replacing files is refused once the due date has passed
--    (a first, late submission is still allowed where late work is accepted).
--    The size limit comes from the assignment, falling back to the portal
--    default in app_settings.
-- 3. assignments.max_upload_mb and a matching parameter on upsert_assignment.

alter table public.assignments add column max_upload_mb int check (max_upload_mb in (10, 20, 50));
comment on column public.assignments.max_upload_mb is 'Largest file per upload, set by the instructor. Null uses app_settings.max_upload_mb.';

create or replace function public.begin_submission(p_assignment_id uuid, p_files jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.assignments; s public.submissions; v_version int; v_max bigint; f jsonb; v_ext text; v_id uuid; v_path text; v_out jsonb := '[]';
begin
  select * into a from public.assignments where id = p_assignment_id;
  perform private.need(a.published_at is not null and public.enrolled(a.course_id), 'You’re not enrolled in this course.');
  perform private.need((select status from public.courses where id = a.course_id) <> 'closed', 'This course is closed.');
  perform private.need(not (now() > a.due_at and a.late_policy = 'block'), 'Submissions are closed for this assignment.');
  perform private.need(not (now() > a.due_at and exists (
    select 1 from public.submissions x where x.assignment_id = a.id and x.student_id = auth.uid() and x.current_version > 0)),
    'The due date has passed, so your submission can’t be changed.');
  perform private.need(jsonb_array_length(p_files) between 1 and 10, 'Add between 1 and 10 files.');
  select coalesce(a.max_upload_mb, max_upload_mb)::bigint * 1048576 into v_max from public.app_settings where id = 1;
  for f in select * from jsonb_array_elements(p_files) loop
    v_ext := lower(regexp_replace(f->>'name', '^.*\.', ''));
    perform private.need(cardinality(a.allowed_types) = 0 or v_ext = any(a.allowed_types),
      (f->>'name') || ': this assignment takes ' || array_to_string(array(select '.' || t from unnest(a.allowed_types) t), ', '));
    perform private.need(v_ext <> all (array['exe','msi','bat','cmd','com','scr','dll','app','dmg','pkg','apk','jar','vbs','ps1']), (f->>'name') || ': programs can’t be uploaded');
    perform private.need((f->>'size')::bigint > 0, (f->>'name') || ' is empty');
    perform private.need((f->>'size')::bigint <= v_max, (f->>'name') || ' is over ' || (v_max / 1048576) || ' MB');
  end loop;
  insert into public.submissions (assignment_id, student_id) values (a.id, auth.uid()) on conflict (assignment_id, student_id) do nothing;
  select * into s from public.submissions where assignment_id = a.id and student_id = auth.uid() for update;
  select greatest(s.current_version, coalesce(max(version), 0)) + 1 into v_version from public.submission_files where submission_id = s.id;
  for f in select * from jsonb_array_elements(p_files) loop
    v_id := gen_random_uuid();
    v_path := a.course_id || '/' || a.id || '/' || auth.uid() || '/v' || v_version || '/' || v_id || '-' || right(regexp_replace(f->>'name', '[^\w.\-]+', '_', 'g'), 120);
    insert into public.submission_files (id, submission_id, version, storage_path, file_name, file_type, size_bytes)
    values (v_id, s.id, v_version, v_path, f->>'name', lower(regexp_replace(f->>'name', '^.*\.', '')), (f->>'size')::bigint);
    v_out := v_out || jsonb_build_object('id', v_id, 'storage_path', v_path, 'name', f->>'name');
  end loop;
  return jsonb_build_object('submission_id', s.id, 'version', v_version, 'files', v_out);
end $$;

-- Deletes the caller's submission for an assignment, with every version of its
-- files. Returns the storage paths; the server removes them from Storage.
create function public.withdraw_submission(p_assignment_id uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare a public.assignments; s public.submissions; v_paths text[];
begin
  perform private.need(public.is_active());
  select * into a from public.assignments where id = p_assignment_id;
  perform private.need(a.id is not null and public.enrolled(a.course_id), 'You’re not enrolled in this course.');
  perform private.need((select status from public.courses where id = a.course_id) <> 'closed', 'This course is closed.');
  select * into s from public.submissions where assignment_id = a.id and student_id = auth.uid() for update;
  perform private.need(s.id is not null and s.current_version > 0, 'There’s nothing to delete.');
  perform private.need(now() <= a.due_at, 'The due date has passed, so your submission can’t be deleted.');
  perform private.need(not exists (select 1 from public.grades where submission_id = s.id), 'It’s already being graded, so it can’t be deleted.');
  select coalesce(array_agg(storage_path), '{}') into v_paths from public.submission_files where submission_id = s.id and deleted_at is null;
  delete from public.submissions where id = s.id; -- files, holds and grades go with it (on delete cascade)
  perform private.audit('courses', 'submissions.withdraw', private.name_of(auth.uid()) || ' deleted their submission for ' || a.title,
    (select name from public.courses where id = a.course_id) || ' · ' || cardinality(v_paths) || ' file' || case when cardinality(v_paths) = 1 then '' else 's' end);
  return v_paths;
end $$;

-- upsert_assignment gains the per-assignment upload limit. The old signature is
-- dropped so the API has one function by this name, not two overloads.
drop function public.upsert_assignment(uuid, text, text, timestamptz, text[], public.late_policy, uuid[], jsonb, boolean, uuid);
create function public.upsert_assignment(p_course_id uuid, p_title text, p_instructions text, p_due_at timestamptz, p_allowed_types text[],
  p_late_policy public.late_policy, p_graders uuid[], p_rubric jsonb, p_publish boolean, p_id uuid default null, p_max_upload_mb int default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_points numeric; r record; i int := 0; v_same boolean := false;
begin
  perform private.need(public.teaches(p_course_id));
  perform private.need(length(trim(p_title)) > 0, 'Give it a title', 'title');
  perform private.need(p_due_at is not null, 'Pick a due date', 'due');
  perform private.need(p_max_upload_mb is null or p_max_upload_mb in (10, 20, 50), 'Pick 10, 20 or 50 MB', 'max_mb');
  perform private.need(jsonb_array_length(p_rubric) > 0 and not exists (
    select 1 from jsonb_array_elements(p_rubric) e where length(trim(e->>'label')) = 0 or (e->>'max_points')::numeric <= 0),
    'Each rubric line needs a name and points', 'rubric');
  perform private.need(not exists (
    select 1 from unnest(coalesce(p_graders, '{}')) gid
    where not exists (select 1 from public.course_graders where course_id = p_course_id and grader_id = gid) or not private.is_staff_grader(gid)),
    'Pick graders who are on this course.');
  select sum((e->>'max_points')::numeric) into v_points from jsonb_array_elements(p_rubric) e;
  if p_id is not null then
    perform private.need((select status from public.courses where id = p_course_id) <> 'closed', 'This course is closed.');
    perform 1 from public.assignments where id = p_id and course_id = p_course_id for update;
    perform private.need(found);
    v_same := (select array_agg(trim(e->>'label') || '|' || (e->>'max_points')::numeric::float8 order by o) from jsonb_array_elements(p_rubric) with ordinality x(e, o))
      is not distinct from (select array_agg(label || '|' || max_points::float8 order by position) from public.rubric_criteria where assignment_id = p_id);
    perform private.need(v_same or not exists (
      select 1 from public.grades g join public.submissions s on s.id = g.submission_id where s.assignment_id = p_id),
      'The rubric can’t change once work has been graded.', 'rubric');
    update public.assignments set title = trim(p_title), instructions = p_instructions, due_at = p_due_at, points = v_points, allowed_types = p_allowed_types,
      late_policy = p_late_policy, max_upload_mb = p_max_upload_mb, published_at = coalesce(published_at, case when p_publish then now() end)
    where id = p_id returning id into v_id;
    perform private.due_changed(v_id, p_due_at);
    if not v_same then delete from public.rubric_criteria where assignment_id = v_id; end if;
  else
    insert into public.assignments (course_id, title, instructions, due_at, points, allowed_types, late_policy, max_upload_mb, published_at)
    values (p_course_id, trim(p_title), p_instructions, p_due_at, v_points, p_allowed_types, p_late_policy, p_max_upload_mb, case when p_publish then now() end)
    returning id into v_id;
  end if;
  if not v_same then
    for r in select e from jsonb_array_elements(p_rubric) e loop
      insert into public.rubric_criteria (assignment_id, label, max_points, position) values (v_id, trim(r.e->>'label'), (r.e->>'max_points')::numeric, i);
      i := i + 1;
    end loop;
  end if;
  delete from public.assignment_graders where assignment_id = v_id;
  insert into public.assignment_graders select v_id, gid from unnest(coalesce(p_graders, '{}')) gid;
  if p_id is not null then
    perform private.audit('courses', 'assignments.update', private.name_of(auth.uid()) || ' edited ' || trim(p_title), (select name from public.courses where id = p_course_id));
  elsif p_publish then
    perform private.audit('courses', 'assignments.publish', private.name_of(auth.uid()) || ' published ' || trim(p_title), (select name from public.courses where id = p_course_id));
    perform private.queue_email(e.student_id, null, 'assignment-published', jsonb_build_object('title', trim(p_title), 'assignment_id', v_id, 'due_at', p_due_at),
      'assignment:' || v_id || ':' || e.student_id)
    from public.enrollments e where e.course_id = p_course_id and e.status = 'approved';
  end if;
  return v_id;
end $$;

revoke execute on function public.withdraw_submission(uuid), public.begin_submission(uuid, jsonb),
  public.upsert_assignment(uuid, text, text, timestamptz, text[], public.late_policy, uuid[], jsonb, boolean, uuid, int) from public, anon;
grant execute on function public.withdraw_submission(uuid), public.begin_submission(uuid, jsonb),
  public.upsert_assignment(uuid, text, text, timestamptz, text[], public.late_policy, uuid[], jsonb, boolean, uuid, int) to authenticated;
