-- SMELearn: deleting accounts (admin from People, or anyone from Settings).
--
-- Deleting the auth user removes the profile, and with it the person's own
-- records: email and phone, enrollments, submissions (with their grades and
-- file rows), grader assignments and holds. Records about other people that
-- this person touched (grades they gave, approvals, posts, uploads) stay, with
-- the name removed. Stored files are removed by the server before the auth user.

-- Membership rows go with the person.
alter table public.enrollments drop constraint enrollments_student_id_fkey,
  add constraint enrollments_student_id_fkey foreign key (student_id) references public.profiles on delete cascade;
alter table public.submissions drop constraint submissions_student_id_fkey,
  add constraint submissions_student_id_fkey foreign key (student_id) references public.profiles on delete cascade;
alter table public.course_graders drop constraint course_graders_grader_id_fkey,
  add constraint course_graders_grader_id_fkey foreign key (grader_id) references public.profiles on delete cascade;
alter table public.assignment_graders drop constraint assignment_graders_grader_id_fkey,
  add constraint assignment_graders_grader_id_fkey foreign key (grader_id) references public.profiles on delete cascade;
alter table public.grading_holds drop constraint grading_holds_grader_id_fkey,
  add constraint grading_holds_grader_id_fkey foreign key (grader_id) references public.profiles on delete cascade;

-- "Done by" columns keep the record and lose the name.
alter table public.staff_invites drop constraint staff_invites_invited_by_fkey,
  add constraint staff_invites_invited_by_fkey foreign key (invited_by) references public.profiles on delete set null;
alter table public.enrollments drop constraint enrollments_decided_by_fkey,
  add constraint enrollments_decided_by_fkey foreign key (decided_by) references public.profiles on delete set null;
alter table public.course_files drop constraint course_files_uploaded_by_fkey,
  add constraint course_files_uploaded_by_fkey foreign key (uploaded_by) references public.profiles on delete set null;
alter table public.announcements drop constraint announcements_author_id_fkey,
  add constraint announcements_author_id_fkey foreign key (author_id) references public.profiles on delete set null;
alter table public.grades drop constraint grades_graded_by_fkey,
  add constraint grades_graded_by_fkey foreign key (graded_by) references public.profiles on delete set null;
alter table public.grades drop constraint grades_approved_by_fkey,
  add constraint grades_approved_by_fkey foreign key (approved_by) references public.profiles on delete set null;

-- Step 1 of a deletion: check it's allowed, log it, clear invites, and return the
-- stored files to remove. The server then removes the files and the auth user.
create function public.begin_delete_user(p_user_id uuid) returns jsonb
language plpgsql security definer set search_path = '' as $$
declare p public.profiles; v_email text; v_self boolean := p_user_id = auth.uid(); v_courses int; v_paths text[];
begin
  perform private.need(public.is_active() and (v_self or public.is_admin()));
  select * into p from public.profiles where id = p_user_id;
  perform private.need(p.id is not null, 'That account is already gone.');
  if p.role = 'admin' then
    perform private.need((select count(*) from public.profiles where role = 'admin' and status = 'active' and id <> p.id) > 0,
      'This is the only admin. Make someone else an admin first.');
  end if;
  select count(*) into v_courses from public.courses where instructor_id = p.id;
  perform private.need(v_courses = 0, case when v_self
    then 'You teach ' || v_courses || ' course' || case when v_courses > 1 then 's' else '' end || '. Ask your admin to delete or hand them over first.'
    else p.full_name || ' teaches ' || v_courses || ' course' || case when v_courses > 1 then 's' else '' end || '. Deactivate them instead, or remove those courses first.' end);
  select email into v_email from private.contacts where user_id = p.id;
  select coalesce(array_agg(f.storage_path), '{}') into v_paths
    from public.submission_files f join public.submissions s on s.id = f.submission_id where s.student_id = p.id;
  delete from public.staff_invites where lower(email) = lower(v_email);
  perform private.audit('roles', 'users.delete',
    case when v_self then p.full_name || ' deleted their account' else private.name_of(auth.uid()) || ' deleted ' || p.full_name || '’s account' end,
    initcap(p.role::text));
  return jsonb_build_object('paths', to_jsonb(v_paths), 'name', p.full_name);
end $$;
revoke execute on function public.begin_delete_user(uuid) from public, anon;
grant execute on function public.begin_delete_user(uuid) to authenticated;
