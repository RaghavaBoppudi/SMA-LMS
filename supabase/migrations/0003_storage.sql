-- SMELearn v1: private storage buckets and who may touch which object.
-- Browsers upload straight to Storage on signed upload links (which need an
-- insert policy) and download on 60-second signed links (which need select).

insert into storage.buckets (id, name, public, file_size_limit)
values
  ('submissions', 'submissions', false, 52428800),   -- 50 MB hard cap; the app setting (10/20/50) is checked first
  ('course-files', 'course-files', false, 52428800),
  ('exports', 'exports', false, null)
on conflict (id) do nothing;

-- submissions/<course>/<assignment>/<student>/v<n>/<file id>-<name>
-- A student may upload only to a path that begin_submission just reserved for them.
create policy "submissions: student uploads reserved path" on storage.objects for insert to authenticated with check (
  bucket_id = 'submissions' and exists (
    select 1 from public.submission_files f join public.submissions s on s.id = f.submission_id
    where f.storage_path = storage.objects.name and s.student_id = auth.uid() and f.check_status = 'pending'));

create policy "submissions: read if you can see the submission" on storage.objects for select to authenticated using (
  bucket_id = 'submissions' and exists (
    select 1 from public.submission_files f where f.storage_path = storage.objects.name and public.can_see_submission(f.submission_id)
      and (f.check_status <> 'pending' or (storage.foldername(storage.objects.name))[3] = auth.uid()::text)));

-- A student may delete their own files that failed checks (the server cleans up after a rejected upload).
create policy "submissions: student removes failed upload" on storage.objects for delete to authenticated using (
  bucket_id = 'submissions' and (storage.foldername(name))[3] = auth.uid()::text
  and not exists (select 1 from public.submission_files f where f.storage_path = storage.objects.name and f.check_status = 'ok'));

-- course-files/<course>/<random>-<name>
create policy "course files: staff upload" on storage.objects for insert to authenticated with check (
  bucket_id = 'course-files' and public.teaches(((storage.foldername(name))[1])::uuid));
create policy "course files: course members read" on storage.objects for select to authenticated using (
  bucket_id = 'course-files' and public.can_see_course_content(((storage.foldername(name))[1])::uuid));
create policy "course files: staff remove" on storage.objects for delete to authenticated using (
  bucket_id = 'course-files' and public.teaches(((storage.foldername(name))[1])::uuid));

-- exports: written and read by the server only (service role bypasses these policies).
