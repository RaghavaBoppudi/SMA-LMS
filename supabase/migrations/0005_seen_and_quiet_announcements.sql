-- SMELearn: "new" counts on course sections, and announcements without email.
--
-- section_seen remembers when each person last opened a course section, so the
-- app can show a red count of what's new since then (new assignments, course
-- content, announcements, released grades). Instructors' counts (join requests,
-- grades to approve) come from the work itself and need no table.
--
-- Announcements now show only inside the portal; posting one no longer emails
-- students.

create table public.section_seen (
  user_id uuid not null references public.profiles on delete cascade,
  course_id uuid not null references public.courses on delete cascade,
  section text not null check (section in ('assignments', 'files', 'announcements', 'grades')),
  seen_at timestamptz not null default now(),
  primary key (user_id, course_id, section)
);
alter table public.section_seen enable row level security;
create policy "section_seen: own" on public.section_seen for select to authenticated using (user_id = auth.uid());
revoke all on public.section_seen from anon, authenticated;
grant select on public.section_seen to authenticated;
grant all on public.section_seen to service_role;

create function public.mark_seen(p_course_id uuid, p_sections text[]) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need(public.can_see_course_content(p_course_id));
  insert into public.section_seen (user_id, course_id, section, seen_at)
  select auth.uid(), p_course_id, s, now() from unnest(p_sections) s
  where s in ('assignments', 'files', 'announcements', 'grades')
  on conflict (user_id, course_id, section) do update set seen_at = excluded.seen_at;
end $$;
revoke execute on function public.mark_seen(uuid, text[]) from public, anon;
grant execute on function public.mark_seen(uuid, text[]) to authenticated;

create or replace function public.post_announcement(p_course_id uuid, p_title text, p_body text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare v_id uuid;
begin
  perform private.need(public.teaches(p_course_id));
  perform private.need(length(trim(p_title)) > 0 and length(trim(p_body)) > 0, 'Add a title and a message');
  insert into public.announcements (course_id, title, body, author_id) values (p_course_id, trim(p_title), trim(p_body), auth.uid()) returning id into v_id;
  return v_id;
end $$;

-- Announcement emails still waiting are dropped.
delete from public.email_outbox where template = 'announcement' and status = 'queued';
