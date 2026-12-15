-- SMELearn: instructors edit, reschedule and delete assignments.
--
-- Editing used to recreate the rubric every time, which would detach scores
-- already given (grades point at rubric lines). Now an unchanged rubric is left
-- alone, and it can't change once anything is graded. Moving the due date later
-- clears "late" on work that is now on time; moving it earlier never marks work
-- late that was handed in on time.

create function private.due_changed(p_assignment_id uuid, p_due_at timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.submissions set is_late = false
  where assignment_id = p_assignment_id and is_late and submitted_at <= p_due_at;
  -- an email not sent yet goes out with the new date
  update public.email_outbox set data = jsonb_set(data, '{due_at}', to_jsonb(p_due_at))
  where status = 'queued' and template = 'assignment-published' and data->>'assignment_id' = p_assignment_id::text;
end $$;
revoke execute on function private.due_changed(uuid, timestamptz) from public, anon, authenticated;

create or replace function public.upsert_assignment(p_course_id uuid, p_title text, p_instructions text, p_due_at timestamptz, p_allowed_types text[],
  p_late_policy public.late_policy, p_graders uuid[], p_rubric jsonb, p_publish boolean, p_id uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_points numeric; r record; i int := 0; v_same boolean := false;
begin
  perform private.need(public.teaches(p_course_id));
  perform private.need(length(trim(p_title)) > 0, 'Give it a title', 'title');
  perform private.need(p_due_at is not null, 'Pick a due date', 'due');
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
      late_policy = p_late_policy, published_at = coalesce(published_at, case when p_publish then now() end)
    where id = p_id returning id into v_id;
    perform private.due_changed(v_id, p_due_at);
    if not v_same then delete from public.rubric_criteria where assignment_id = v_id; end if;
  else
    insert into public.assignments (course_id, title, instructions, due_at, points, allowed_types, late_policy, published_at)
    values (p_course_id, trim(p_title), p_instructions, p_due_at, v_points, p_allowed_types, p_late_policy, case when p_publish then now() end)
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

create function public.reschedule_assignment(p_id uuid, p_due_at timestamptz) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.assignments; c public.courses;
begin
  select * into a from public.assignments where id = p_id for update;
  perform private.need(a.id is not null and public.teaches(a.course_id));
  select * into c from public.courses where id = a.course_id;
  perform private.need(c.status <> 'closed', 'This course is closed.');
  perform private.need(p_due_at is not null and p_due_at > now(), 'Pick a date and time in the future', 'due');
  update public.assignments set due_at = p_due_at where id = p_id;
  perform private.due_changed(p_id, p_due_at);
  perform private.audit('courses', 'assignments.reschedule', private.name_of(auth.uid()) || ' changed the due date of ' || a.title, c.name);
end $$;

-- Deletes the assignment with its submissions, grades and feedback. Returns the
-- stored files, which the server then removes from Storage.
create function public.delete_assignment(p_id uuid) returns text[]
language plpgsql security definer set search_path = '' as $$
declare a public.assignments; c public.courses; v_paths text[]; v_subs int;
begin
  select * into a from public.assignments where id = p_id for update;
  perform private.need(a.id is not null and public.teaches(a.course_id));
  select * into c from public.courses where id = a.course_id;
  perform private.need(c.status <> 'closed', 'This course is closed.');
  select coalesce(array_agg(f.storage_path), '{}') into v_paths
  from public.submission_files f join public.submissions s on s.id = f.submission_id where s.assignment_id = p_id and f.deleted_at is null;
  select count(*) into v_subs from public.submissions where assignment_id = p_id and current_version > 0;
  delete from public.email_outbox where status = 'queued' and data->>'assignment_id' = p_id::text;
  delete from public.assignments where id = p_id;
  perform private.audit('courses', 'assignments.delete', private.name_of(auth.uid()) || ' deleted ' || a.title,
    c.name || ' · ' || v_subs || ' submission' || case when v_subs = 1 then '' else 's' end);
  return v_paths;
end $$;

revoke execute on function public.reschedule_assignment(uuid, timestamptz), public.delete_assignment(uuid) from public, anon;
grant execute on function public.reschedule_assignment(uuid, timestamptz), public.delete_assignment(uuid) to authenticated;
