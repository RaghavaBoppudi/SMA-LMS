-- SMELearn v1: every write the app makes. Each function checks who is calling,
-- changes rows, queues emails and writes the activity log. Parameters are
-- p_<name>, matching src/lib/data/db.ts (Rpcs). Each mirrors the function of the
-- same name in src/lib/data/mock.ts.
--
-- Errors meant for people: errcode P0001, message = what to show, hint = form field.

-- ---------------------------------------------------------------- internals
create function private.fail(p_msg text, p_field text default null) returns void language plpgsql as $$
begin
  raise exception using errcode = 'P0001', message = p_msg, hint = coalesce(p_field, '');
end $$;

create function private.need(p_ok boolean, p_msg text default 'You don’t have permission to do that.', p_field text default null) returns void language plpgsql as $$
begin
  if p_ok is not true then perform private.fail(p_msg, p_field); end if;
end $$;

create function private.name_of(p_id uuid) returns text language sql stable security definer set search_path = '' as $$
  select coalesce((select full_name from public.profiles where id = p_id), 'Someone')
$$;

create function private.audit(p_kind public.audit_kind, p_action text, p_summary text, p_detail text default '') returns void
language sql security definer set search_path = '' as $$
  insert into public.audit_log (actor_id, kind, action, summary, detail) values (auth.uid(), p_kind, p_action, p_summary, coalesce(p_detail, ''))
$$;

create function private.queue_email(p_user uuid, p_email text, p_template text, p_data jsonb, p_dedupe text) returns void
language sql security definer set search_path = '' as $$
  insert into public.email_outbox (to_user_id, to_email, template, data, dedupe_key)
  values (p_user, p_email, p_template, p_data, p_dedupe) on conflict (dedupe_key) do nothing
$$;

create function private.seats_taken(p_course uuid) returns int language sql stable security definer set search_path = '' as $$
  select count(*)::int from public.enrollments where course_id = p_course and status = 'approved'
$$;

create function private.is_staff_grader(p_id uuid) returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = p_id and status = 'active' and role in ('grader', 'instructor', 'admin'))
$$;

create function private.hold_is_live(p_held_at timestamptz) returns boolean language sql immutable as $$
  select p_held_at > now() - interval '30 minutes'
$$;

-- ---------------------------------------------------------------- profile
create function public.complete_onboarding(p_full_name text, p_phone text, p_time_zone text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need(public.is_active());
  perform private.need(length(trim(p_full_name)) >= 2, 'Enter your full name', 'name');
  update public.profiles set full_name = trim(p_full_name), time_zone = p_time_zone, onboarded_at = coalesce(onboarded_at, now()) where id = auth.uid();
  update private.contacts set phone = nullif(trim(coalesce(p_phone, '')), '') where user_id = auth.uid();
end $$;

create function public.update_profile(p_full_name text default null, p_time_zone text default null, p_prefs jsonb default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need(public.is_active());
  update public.profiles set
    full_name = coalesce(nullif(trim(p_full_name), ''), full_name),
    time_zone = coalesce(p_time_zone, time_zone),
    prefs = prefs || coalesce(p_prefs, '{}')
  where id = auth.uid();
end $$;

create function public.my_contact() returns table (user_id uuid, email text, phone text)
language sql stable security definer set search_path = '' as $$
  select user_id, email, phone from private.contacts where user_id = auth.uid()
$$;

-- Admins see staff emails only; student emails never leave the database.
create function public.admin_staff_contacts() returns table (user_id uuid, email text, phone text)
language sql stable security definer set search_path = '' as $$
  select c.user_id, c.email, c.phone from private.contacts c join public.profiles p on p.id = c.user_id
  where public.is_admin() and p.role <> 'student'
$$;

-- ---------------------------------------------------------------- enrollment
create function public.request_enrollment(p_course_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.courses;
begin
  perform private.need(exists (select 1 from public.profiles where id = auth.uid() and status = 'active' and role = 'student'), 'Only students can request a seat.');
  select * into c from public.courses where id = p_course_id for update;
  perform private.need(c.status = 'open', 'This course isn’t open for enrollment.');
  perform private.need(not exists (
    select 1 from public.enrollments e join public.courses x on x.id = e.course_id
    where e.student_id = auth.uid() and e.course_id <> p_course_id and e.status in ('requested', 'approved') and x.domain_id = c.domain_id and x.status <> 'closed'),
    'You’re already taking a course in this subject.');
  perform private.need(private.seats_taken(c.id) < c.seats, 'This course is full.');
  insert into public.enrollments (course_id, student_id) values (c.id, auth.uid())
  on conflict (course_id, student_id) do update set status = 'requested', requested_at = now(), decided_at = null, decided_by = null;
  perform private.audit('enrollments', 'enrollments.request', private.name_of(auth.uid()) || ' asked to join ' || c.name);
end $$;

create function public.withdraw_request(p_course_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  update public.enrollments set status = 'withdrawn' where course_id = p_course_id and student_id = auth.uid() and status = 'requested';
  perform private.need(found, 'There’s no request to withdraw.');
end $$;

create function public.decide_enrollment(p_enrollment_ids uuid[], p_approve boolean) returns int
language plpgsql security definer set search_path = '' as $$
declare v_course uuid; n int; c public.courses; r record;
begin
  select min(course_id::text)::uuid, count(*) into v_course, n
    from public.enrollments where id = any(p_enrollment_ids) and status = 'requested';
  perform private.need(n > 0, 'Those requests were already handled.');
  perform private.need((select count(distinct course_id) from public.enrollments where id = any(p_enrollment_ids)) = 1 and public.teaches(v_course));
  select * into c from public.courses where id = v_course for update;
  if p_approve then
    perform private.need(private.seats_taken(c.id) + n <= c.seats, 'Only ' || (c.seats - private.seats_taken(c.id)) || ' seats are left.');
  end if;
  for r in update public.enrollments set status = case when p_approve then 'approved' else 'rejected' end::public.enrollment_status, decided_by = auth.uid(), decided_at = now()
           where id = any(p_enrollment_ids) and status = 'requested' returning id, student_id, status loop
    perform private.queue_email(r.student_id, null, case when p_approve then 'enrollment-approved' else 'enrollment-rejected' end,
      jsonb_build_object('course', c.name, 'course_id', c.id), 'enrollment:' || r.id || ':' || r.status);
  end loop;
  perform private.audit('enrollments', case when p_approve then 'enrollments.approve' else 'enrollments.reject' end,
    private.name_of(auth.uid()) || case when p_approve then ' approved ' else ' declined ' end || n || ' student' || case when n > 1 then 's' else '' end, c.name);
  return n;
end $$;

create function public.remove_student(p_course_id uuid, p_student_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need(public.teaches(p_course_id));
  update public.enrollments set status = 'removed', decided_by = auth.uid(), decided_at = now()
  where course_id = p_course_id and student_id = p_student_id and status = 'approved';
  perform private.need(found, 'That student isn’t enrolled.');
  perform private.audit('enrollments', 'enrollments.remove', private.name_of(auth.uid()) || ' removed ' || private.name_of(p_student_id),
    (select name from public.courses where id = p_course_id));
end $$;

create function public.seat_counts(p_course_ids uuid[]) returns table (course_id uuid, taken int)
language sql stable security definer set search_path = '' as $$
  -- Only for courses the caller can see (the courses policy is applied by selecting through it).
  select c.id, private.seats_taken(c.id) from public.courses c
  where c.id = any(p_course_ids) and public.is_active() and (
    public.is_admin() or c.instructor_id = auth.uid() or public.grades_in(c.id) or c.status in ('open', 'running')
    or exists (select 1 from public.enrollments e where e.course_id = c.id and e.student_id = auth.uid()))
$$;

-- ---------------------------------------------------------------- courses
create function public.upsert_course(p_name text, p_domain_id uuid, p_starts_on date, p_ends_on date, p_seats int, p_schedule_text text,
  p_description text, p_status public.course_status, p_id uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform private.need(exists (select 1 from public.profiles where id = auth.uid() and status = 'active' and role in ('instructor', 'admin')), 'Only instructors can create courses.');
  perform private.need(length(trim(p_name)) > 0, 'Name the course', 'name');
  perform private.need(p_seats between 1 and 500, 'Enter a number from 1 to 500', 'seats');
  perform private.need(p_ends_on > p_starts_on, 'Must be after the start date', 'ends_on');
  perform private.need(p_status in ('draft', 'open'));
  if exists (select 1 from public.courses where lower(name) = lower(trim(p_name)) and id is distinct from p_id) then
    perform private.fail('A course with this name already exists', 'name');
  end if;
  if p_id is not null then
    perform private.need(public.teaches(p_id));
    update public.courses set name = trim(p_name), domain_id = p_domain_id, starts_on = p_starts_on, ends_on = p_ends_on, seats = p_seats,
      schedule_text = p_schedule_text, description = p_description, status = case when status in ('draft', 'open') then p_status else status end
    where id = p_id;
    return p_id;
  end if;
  insert into public.courses (name, domain_id, instructor_id, starts_on, ends_on, seats, schedule_text, description, status)
  values (trim(p_name), p_domain_id, auth.uid(), p_starts_on, p_ends_on, p_seats, p_schedule_text, p_description, p_status) returning id into v_id;
  perform private.audit('courses', 'courses.create', private.name_of(auth.uid()) || ' created ' || trim(p_name));
  return v_id;
end $$;

create function public.set_zoom_url(p_course_id uuid, p_url text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need(public.teaches(p_course_id));
  perform private.need(p_url ~ '^https://([\w-]+\.)?zoom\.us/(j|my)/', 'That doesn’t look like a Zoom meeting link', 'url');
  update public.courses set zoom_url = p_url where id = p_course_id;
end $$;

create function public.close_course(p_course_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare c public.courses;
begin
  perform private.need(public.instructs(p_course_id), 'Only the course’s instructor can close it.');
  select * into c from public.courses where id = p_course_id;
  perform private.need(c.status <> 'closed', 'This course is already closed.');
  update public.courses set status = 'closed', closed_at = now(),
    files_expire_on = current_date + (select retention_days from public.app_settings where id = 1)
  where id = p_course_id;
  perform private.audit('courses', 'courses.close', private.name_of(auth.uid()) || ' closed ' || c.name);
end $$;

create function public.upsert_session(p_course_id uuid, p_starts_at timestamptz, p_topic text, p_id uuid default null, p_duration_min int default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform private.need(public.teaches(p_course_id));
  perform private.need(length(trim(p_topic)) > 0, 'Give the session a topic', 'topic');
  if p_id is not null then
    update public.sessions set starts_at = p_starts_at, topic = trim(p_topic), duration_min = coalesce(p_duration_min, duration_min)
    where id = p_id and course_id = p_course_id returning id into v_id;
    perform private.need(v_id is not null);
    return v_id;
  end if;
  insert into public.sessions (course_id, starts_at, topic, duration_min) values (p_course_id, p_starts_at, trim(p_topic), coalesce(p_duration_min, 90)) returning id into v_id;
  return v_id;
end $$;

create function public.set_session_status(p_id uuid, p_status public.session_status) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need(public.teaches((select course_id from public.sessions where id = p_id)));
  update public.sessions set status = p_status where id = p_id;
end $$;

create function public.add_course_file(p_course_id uuid, p_kind public.file_kind, p_title text, p_url text default null,
  p_storage_path text default null, p_size_bytes bigint default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform private.need(public.teaches(p_course_id));
  if p_kind = 'recording' then perform private.need(p_url ~ '^https://', 'Paste a Google Drive or YouTube link', 'url'); end if;
  if p_kind = 'note' then perform private.need(p_storage_path like p_course_id::text || '/%'); end if;
  insert into public.course_files (course_id, kind, title, url, storage_path, size_bytes, uploaded_by)
  values (p_course_id, p_kind, p_title, p_url, p_storage_path, p_size_bytes, auth.uid()) returning id into v_id;
  return v_id;
end $$;

create function public.remove_course_file(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need(public.teaches((select course_id from public.course_files where id = p_id)));
  delete from public.course_files where id = p_id;
end $$;

create function public.post_announcement(p_course_id uuid, p_title text, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; r record;
begin
  perform private.need(public.teaches(p_course_id));
  perform private.need(length(trim(p_title)) > 0 and length(trim(p_body)) > 0, 'Add a title and a message');
  insert into public.announcements (course_id, title, body, author_id) values (p_course_id, trim(p_title), trim(p_body), auth.uid()) returning id into v_id;
  for r in select student_id from public.enrollments where course_id = p_course_id and status = 'approved' loop
    perform private.queue_email(r.student_id, null, 'announcement', jsonb_build_object('title', trim(p_title), 'course_id', p_course_id), 'announcement:' || v_id || ':' || r.student_id);
  end loop;
  return v_id;
end $$;

create function public.delete_announcement(p_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need(public.teaches((select course_id from public.announcements where id = p_id)));
  delete from public.announcements where id = p_id;
end $$;

create function public.message_student(p_course_id uuid, p_student_id uuid, p_body text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need(public.teaches(p_course_id));
  perform private.need(exists (select 1 from public.enrollments where course_id = p_course_id and student_id = p_student_id));
  perform private.need(length(trim(p_body)) > 0, 'Write a message', 'body');
  perform private.queue_email(p_student_id, null, 'instructor-message',
    jsonb_build_object('from', private.name_of(auth.uid()), 'body', p_body, 'course', (select name from public.courses where id = p_course_id)),
    'msg:' || gen_random_uuid());
end $$;

-- ---------------------------------------------------------------- graders & assignments
-- Instructors add existing graders only. New staff are invited by an admin.
create function public.add_course_grader(p_course_id uuid, p_email text) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.profiles;
begin
  perform private.need(public.teaches(p_course_id));
  perform private.need(lower(trim(p_email)) ~ '^\S+@\S+\.\S+$', 'Enter an email like name@gmail.com', 'email');
  select pr.* into p from private.contacts c join public.profiles pr on pr.id = c.user_id where lower(c.email) = lower(trim(p_email));
  if p.id is null then perform private.fail('No grader has that email yet. Ask an admin to invite them from People first.', 'email'); end if;
  perform private.need(private.is_staff_grader(p.id), case when p.role = 'student' then 'This person is a student. An admin can make them a grader first.' else 'This account is deactivated.' end, 'email');
  if exists (select 1 from public.course_graders where course_id = p_course_id and grader_id = p.id) then
    perform private.fail('Already a grader on this course', 'email');
  end if;
  insert into public.course_graders values (p_course_id, p.id);
  perform private.audit('roles', 'graders.add', private.name_of(auth.uid()) || ' added ' || p.full_name || ' as a grader', (select name from public.courses where id = p_course_id));
  return jsonb_build_object('name', p.full_name, 'invited', false);
end $$;

create function public.remove_course_grader(p_course_id uuid, p_grader_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need(public.teaches(p_course_id));
  delete from public.course_graders where course_id = p_course_id and grader_id = p_grader_id;
  delete from public.assignment_graders g using public.assignments a where a.id = g.assignment_id and a.course_id = p_course_id and g.grader_id = p_grader_id;
end $$;

create function public.upsert_assignment(p_course_id uuid, p_title text, p_instructions text, p_due_at timestamptz, p_allowed_types text[],
  p_late_policy public.late_policy, p_graders uuid[], p_rubric jsonb, p_publish boolean, p_id uuid default null) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid; v_points numeric; r record; i int := 0;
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
    update public.assignments set title = trim(p_title), instructions = p_instructions, due_at = p_due_at, points = v_points, allowed_types = p_allowed_types,
      late_policy = p_late_policy, published_at = coalesce(published_at, case when p_publish then now() end)
    where id = p_id and course_id = p_course_id returning id into v_id;
    perform private.need(v_id is not null);
    delete from public.rubric_criteria where assignment_id = v_id;
  else
    insert into public.assignments (course_id, title, instructions, due_at, points, allowed_types, late_policy, published_at)
    values (p_course_id, trim(p_title), p_instructions, p_due_at, v_points, p_allowed_types, p_late_policy, case when p_publish then now() end)
    returning id into v_id;
  end if;
  for r in select e from jsonb_array_elements(p_rubric) e loop
    insert into public.rubric_criteria (assignment_id, label, max_points, position) values (v_id, trim(r.e->>'label'), (r.e->>'max_points')::numeric, i);
    i := i + 1;
  end loop;
  delete from public.assignment_graders where assignment_id = v_id;
  insert into public.assignment_graders select v_id, gid from unnest(coalesce(p_graders, '{}')) gid;
  if p_publish then
    perform private.audit('courses', 'assignments.publish', private.name_of(auth.uid()) || ' published ' || trim(p_title), (select name from public.courses where id = p_course_id));
    if p_id is null then
      perform private.queue_email(e.student_id, null, 'assignment-published', jsonb_build_object('title', trim(p_title), 'assignment_id', v_id, 'due_at', p_due_at),
        'assignment:' || v_id || ':' || e.student_id)
      from public.enrollments e where e.course_id = p_course_id and e.status = 'approved';
    end if;
  end if;
  return v_id;
end $$;

create function public.set_assignment_graders(p_assignment_id uuid, p_graders uuid[]) returns void
language plpgsql security definer set search_path = '' as $$
declare a public.assignments;
begin
  select * into a from public.assignments where id = p_assignment_id;
  perform private.need(public.teaches(a.course_id));
  perform private.need(not exists (select 1 from unnest(coalesce(p_graders, '{}')) gid
    where not exists (select 1 from public.course_graders where course_id = a.course_id and grader_id = gid)), 'Pick graders who are on this course.');
  delete from public.assignment_graders where assignment_id = a.id;
  insert into public.assignment_graders select a.id, gid from unnest(coalesce(p_graders, '{}')) gid;
  perform private.audit('roles', 'graders.change', private.name_of(auth.uid()) || ' changed graders', a.title);
end $$;

-- ---------------------------------------------------------------- submissions
-- Step 1: check the files and hand back storage paths. The browser uploads to
-- signed links, then the server inspects the bytes and calls finish_submission.
create function public.begin_submission(p_assignment_id uuid, p_files jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare a public.assignments; s public.submissions; v_version int; v_max bigint; f jsonb; v_ext text; v_id uuid; v_path text; v_out jsonb := '[]';
begin
  select * into a from public.assignments where id = p_assignment_id;
  perform private.need(a.published_at is not null and public.enrolled(a.course_id), 'You’re not enrolled in this course.');
  perform private.need((select status from public.courses where id = a.course_id) <> 'closed', 'This course is closed.');
  perform private.need(not (now() > a.due_at and a.late_policy = 'block'), 'Submissions are closed for this assignment.');
  perform private.need(jsonb_array_length(p_files) between 1 and 10, 'Add between 1 and 10 files.');
  select max_upload_mb::bigint * 1048576 into v_max from public.app_settings where id = 1;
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

-- Step 2: record the server's checks. All files must pass, or the earlier version stays.
create function public.finish_submission(p_submission_id uuid, p_version int, p_checks jsonb) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.submissions; ch jsonb; a public.assignments;
begin
  select * into s from public.submissions where id = p_submission_id for update;
  perform private.need(s.student_id = auth.uid());
  for ch in select * from jsonb_array_elements(p_checks) loop
    update public.submission_files set check_status = case when (ch->>'ok')::boolean then 'ok' else 'rejected' end::public.check_status,
      check_note = ch->>'note', zip_listing = nullif(ch->'zip_listing', 'null'::jsonb)
    where id = (ch->>'file_id')::uuid and submission_id = s.id and version = p_version;
  end loop;
  if not exists (select 1 from public.submission_files where submission_id = s.id and version = p_version)
     or exists (select 1 from public.submission_files where submission_id = s.id and version = p_version and check_status <> 'ok') then
    delete from public.submission_files where submission_id = s.id and version = p_version and check_status <> 'rejected';
    if s.current_version = 0 then update public.submissions set status = 'rejected' where id = s.id; end if;
    return jsonb_build_object('ok', false);
  end if;
  select * into a from public.assignments where id = s.assignment_id;
  update public.submissions set current_version = p_version, submitted_at = now(), is_late = now() > a.due_at, status = 'submitted' where id = s.id;
  -- A resubmission reopens grading: drop a draft; an approved grade stays until it's regraded.
  delete from public.grades where submission_id = s.id and status = 'draft';
  return jsonb_build_object('ok', true);
end $$;

-- ---------------------------------------------------------------- grading
create function public.claim_submission(p_submission_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare s public.submissions; a public.assignments; h public.grading_holds;
begin
  select * into s from public.submissions where id = p_submission_id;
  select * into a from public.assignments where id = s.assignment_id;
  perform private.need(public.grades_assignment(a.id) or public.teaches(a.course_id));
  select * into h from public.grading_holds where submission_id = s.id for update;
  if h.grader_id is not null and h.grader_id <> auth.uid() and private.hold_is_live(h.held_at) then
    return jsonb_build_object('ok', false, 'held_by', private.name_of(h.grader_id));
  end if;
  if public.teaches(a.course_id) and not public.grades_assignment(a.id) then
    return jsonb_build_object('ok', true, 'held_by', null); -- instructors look without taking a hold
  end if;
  delete from public.grading_holds where grader_id = auth.uid() or submission_id = s.id;
  insert into public.grading_holds (submission_id, grader_id) values (s.id, auth.uid());
  return jsonb_build_object('ok', true, 'held_by', null);
end $$;

create function public.release_hold(p_submission_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  delete from public.grading_holds h using public.submissions s, public.assignments a
  where h.submission_id = p_submission_id and s.id = h.submission_id and a.id = s.assignment_id
    and (h.grader_id = auth.uid() or public.teaches(a.course_id));
end $$;

create function public.save_grade(p_submission_id uuid, p_criterion_scores jsonb, p_feedback text) returns void
language plpgsql security definer set search_path = '' as $$
declare s public.submissions; a public.assignments; h public.grading_holds; r record; v_score numeric := 0; v_val numeric; v_before numeric; v_who text;
begin
  select * into s from public.submissions where id = p_submission_id;
  perform private.need(s.status = 'submitted', 'This submission isn’t ready to grade.');
  select * into a from public.assignments where id = s.assignment_id;
  perform private.need(public.grades_assignment(a.id) or public.teaches(a.course_id));
  select * into h from public.grading_holds where submission_id = s.id;
  perform private.need(not (h.grader_id is not null and h.grader_id <> auth.uid() and private.hold_is_live(h.held_at) and not public.teaches(a.course_id)),
    private.name_of(h.grader_id) || ' is grading this right now.');
  for r in select * from public.rubric_criteria where assignment_id = a.id loop
    v_val := (p_criterion_scores->>r.id::text)::numeric;
    perform private.need(v_val is not null and v_val >= 0 and v_val <= r.max_points, r.label || ': enter 0 to ' || r.max_points);
    v_score := v_score + v_val;
  end loop;
  perform private.need(v_score <= a.points, 'The total is over the assignment’s points.');
  select score into v_before from public.grades where submission_id = s.id;
  insert into public.grades (submission_id, score, criterion_scores, feedback, graded_by)
  values (s.id, v_score, p_criterion_scores, coalesce(p_feedback, ''), auth.uid())
  on conflict (submission_id) do update set score = excluded.score, criterion_scores = excluded.criterion_scores, feedback = excluded.feedback,
    graded_by = excluded.graded_by, graded_at = now(), status = 'draft', approved_by = null, approved_at = null;
  delete from public.grading_holds where submission_id = s.id;
  v_who := private.name_of(s.student_id);
  perform private.audit('grades', 'grades.save',
    case when v_before is not null and v_before <> v_score then private.name_of(auth.uid()) || ' changed ' || v_who || '’s grade ' || v_before || ' → ' || v_score
         else private.name_of(auth.uid()) || ' graded ' || v_who end, a.title || ' · draft');
end $$;

create function public.approve_grades(p_submission_ids uuid[]) returns int
language plpgsql security definer set search_path = '' as $$
declare r record; n int := 0; v_titles text[] := '{}';
begin
  perform private.need(not exists (select 1 from public.submissions s join public.assignments a on a.id = s.assignment_id
    where s.id = any(p_submission_ids) and not public.teaches(a.course_id)), 'Only the course’s instructor can release grades.');
  for r in update public.grades g set status = 'approved', approved_by = auth.uid(), approved_at = now()
           from public.submissions s, public.assignments a
           where g.submission_id = any(p_submission_ids) and g.status = 'draft' and s.id = g.submission_id and a.id = s.assignment_id
           returning g.submission_id, s.student_id, a.title, a.id as assignment_id, g.approved_at loop
    perform private.queue_email(r.student_id, null, 'grade-released', jsonb_build_object('assignment', r.title, 'assignment_id', r.assignment_id),
      'grade-released:' || r.submission_id || ':' || r.approved_at);
    if not r.title = any(v_titles) then v_titles := v_titles || r.title; end if;
    n := n + 1;
  end loop;
  perform private.need(n > 0, 'There were no draft grades to approve.');
  perform private.audit('grades', 'grades.approve', private.name_of(auth.uid()) || ' approved ' || n || ' grade' || case when n > 1 then 's' else '' end, array_to_string(v_titles, ', '));
  return n;
end $$;

-- ---------------------------------------------------------------- admin: staff invites, roles, settings
create function public.create_invite(p_email text, p_role public.role, p_token_hash text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_email text := lower(trim(p_email)); v_role public.role; v_id uuid;
begin
  perform private.need(public.is_admin());
  perform private.need(v_email ~ '^\S+@\S+\.\S+$', 'Enter an email like name@gmail.com', 'email');
  perform private.need(p_role in ('instructor', 'grader'));
  select p.role into v_role from private.contacts c join public.profiles p on p.id = c.user_id where lower(c.email) = v_email;
  if found then
    perform private.fail(case when v_role = 'student' then 'This is a student. Open them in People to make them a grader.' else 'This person already has an account' end, 'email');
  end if;
  if exists (select 1 from public.staff_invites where email = v_email and used_at is null and revoked_at is null and expires_at > now()) then
    perform private.fail('Already invited. Open them in People to resend the link.', 'email');
  end if;
  insert into public.staff_invites (email, role, token_hash, invited_by) values (v_email, p_role, p_token_hash, auth.uid()) returning id into v_id;
  perform private.audit('roles', 'invites.create', private.name_of(auth.uid()) || ' invited ' || v_email || ' as ' || p_role);
  return v_id;
end $$;

-- A new link replaces the old one. The raw token never touches the database:
-- the server action emails the link itself (src/lib/email.ts).
create function public.resend_invite(p_invite_id uuid, p_token_hash text) returns void
language plpgsql security definer set search_path = '' as $$
declare old public.staff_invites; v_id uuid;
begin
  perform private.need(public.is_admin());
  select * into old from public.staff_invites where id = p_invite_id;
  perform private.need(old.id is not null and old.used_at is null, 'That invite was already used.');
  update public.staff_invites set revoked_at = now() where id = old.id;
  insert into public.staff_invites (email, role, token_hash, invited_by) values (old.email, old.role, p_token_hash, auth.uid()) returning id into v_id;
end $$;

create function public.revoke_invite(p_invite_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need(public.is_admin());
  update public.staff_invites set revoked_at = now() where id = p_invite_id and used_at is null;
end $$;

-- Anyone holding the link may look it up (the invite page is shown before sign-in).
create function public.invite_lookup(p_token_hash text) returns jsonb
language sql stable security definer set search_path = '' as $$
  select jsonb_build_object('email', i.email, 'role', i.role, 'inviter', private.name_of(i.invited_by), 'expires_at', i.expires_at,
    'state', case when i.used_at is not null then 'used' when i.revoked_at is not null then 'revoked' when i.expires_at < now() then 'expired' else 'ok' end)
  from public.staff_invites i where i.token_hash = p_token_hash
$$;

-- Called by /auth/callback with the service role, right after Google sign-in.
create function public.accept_invite(p_token_hash text, p_user_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare i public.staff_invites; v_email text;
begin
  select * into i from public.staff_invites where token_hash = p_token_hash for update;
  if i.id is null or i.used_at is not null or i.revoked_at is not null or i.expires_at < now() then
    return jsonb_build_object('ok', false, 'reason', 'This invite no longer works. Ask your SMELearn admin for a new one.');
  end if;
  select lower(email) into v_email from auth.users where id = p_user_id;
  if v_email is distinct from lower(i.email) then
    return jsonb_build_object('ok', false, 'reason', 'This invite was sent to ' || left(i.email, 1) || '•••@' || split_part(i.email, '@', 2) || '. Sign in with that Google account.');
  end if;
  update public.profiles set role = i.role, status = 'active' where id = p_user_id;
  update public.staff_invites set used_at = now() where id = i.id;
  insert into public.audit_log (actor_id, kind, action, summary) values (p_user_id, 'roles', 'invites.accept', private.name_of(p_user_id) || ' accepted the invite as ' || i.role);
  return jsonb_build_object('ok', true);
end $$;

create function public.set_role(p_user_id uuid, p_role public.role) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.profiles;
begin
  perform private.need(public.is_admin());
  select * into p from public.profiles where id = p_user_id for update;
  perform private.need(p.id is not null);
  if p.role = 'admin' and p_role <> 'admin' then
    perform private.need((select count(*) from public.profiles where role = 'admin' and status = 'active') > 1, 'You can’t demote the last admin.');
  end if;
  perform private.need(not (p.role = 'student' and p_role in ('instructor', 'admin')), 'Instructors and admins join by invite. A student can be made a grader.');
  update public.profiles set role = p_role where id = p_user_id;
  perform private.audit('roles', 'roles.set', private.name_of(auth.uid()) || ' changed ' || p.full_name || ' from ' || p.role || ' to ' || p_role);
end $$;

create function public.set_status(p_user_id uuid, p_status public.user_status) returns void
language plpgsql security definer set search_path = '' as $$
declare p public.profiles;
begin
  perform private.need(public.is_admin());
  select * into p from public.profiles where id = p_user_id for update;
  perform private.need(p.id is not null);
  if p_status = 'deactivated' and p.role = 'admin' then
    perform private.need((select count(*) from public.profiles where role = 'admin' and status = 'active') > 1, 'You can’t deactivate the last admin.');
  end if;
  update public.profiles set status = p_status where id = p_user_id;
  if p_status = 'deactivated' then delete from auth.sessions where user_id = p_user_id; end if; -- signed out everywhere
  perform private.audit('roles', case when p_status = 'active' then 'users.reactivate' else 'users.deactivate' end,
    private.name_of(auth.uid()) || case when p_status = 'active' then ' reactivated ' else ' deactivated ' end || p.full_name);
end $$;

create function public.update_settings(p_retention_days int default null, p_max_upload_mb int default null, p_require_approval boolean default null) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need(public.is_admin());
  perform private.need(p_retention_days is null or p_retention_days in (30, 60, 90, 180));
  perform private.need(p_max_upload_mb is null or p_max_upload_mb in (10, 20, 50));
  update public.app_settings set retention_days = coalesce(p_retention_days, retention_days), max_upload_mb = coalesce(p_max_upload_mb, max_upload_mb),
    require_approval = coalesce(p_require_approval, require_approval) where id = 1;
  perform private.audit('courses', 'settings.update', private.name_of(auth.uid()) || ' changed portal settings',
    case when p_retention_days is not null then 'Upload retention ' || p_retention_days || ' days'
         when p_max_upload_mb is not null then 'Max file size ' || p_max_upload_mb || ' MB'
         else 'Grade approval ' || case when p_require_approval then 'on' else 'off' end end);
end $$;

create function public.outbox_stuck_count() returns int
language plpgsql stable security definer set search_path = '' as $$
begin
  perform private.need(public.is_admin());
  return (select count(*) from public.email_outbox where status <> 'sent' and created_at < now() - interval '1 hour');
end $$;

-- ---------------------------------------------------------------- email outbox (server only)
-- The cron route claims a batch, sends with Resend, then marks each one.
create function public.outbox_claim(p_limit int default 50) returns table (id uuid, to_email text, to_name text, template text, data jsonb)
language sql security definer set search_path = '' as $$
  update public.email_outbox o set attempts = attempts + 1
  from (select x.id from public.email_outbox x where x.status = 'queued' and x.attempts < 5 order by x.created_at limit p_limit for update skip locked) q
  where o.id = q.id
  returning o.id, coalesce(o.to_email, (select c.email from private.contacts c where c.user_id = o.to_user_id)),
    (select p.full_name from public.profiles p where p.id = o.to_user_id), o.template, o.data
$$;

create function public.outbox_mark(p_id uuid, p_ok boolean, p_error text default null) returns void
language sql security definer set search_path = '' as $$
  update public.email_outbox set status = case when p_ok then 'sent' when attempts >= 5 then 'failed' else 'queued' end,
    sent_at = case when p_ok then now() end, error = p_error where id = p_id
$$;

-- ---------------------------------------------------------------- who may call what
revoke execute on all functions in schema public from public, anon;
grant execute on all functions in schema public to authenticated;
grant execute on function public.invite_lookup(text) to anon;
revoke execute on function public.accept_invite(text, uuid), public.outbox_claim(int), public.outbox_mark(uuid, boolean, text) from authenticated;
grant execute on function public.accept_invite(text, uuid), public.outbox_claim(int), public.outbox_mark(uuid, boolean, text) to service_role;
-- private.* helpers run only inside the functions above (as their owner).
revoke execute on all functions in schema private from public;
revoke all on all tables in schema private from public;
alter default privileges in schema public revoke execute on functions from public, anon;
