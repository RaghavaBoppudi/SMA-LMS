-- SMELearn: students can join a class only from a few minutes before it starts
-- until it ends.
--
-- The Zoom link moves out of `courses` (which every enrolled student can read)
-- into `course_zoom`, readable only by the course's instructor and admins.
-- Students get the link from join_session(), which checks the time window
-- (app_settings.join_open_min, 10 minutes by default), records the Join press
-- for attendance, and only then returns the link.

alter table public.app_settings
  add column join_open_min int not null default 10 check (join_open_min between 0 and 60);

create table public.course_zoom (
  course_id uuid primary key references public.courses on delete cascade,
  url text not null
);
alter table public.course_zoom enable row level security;
create policy read on public.course_zoom for select to authenticated using (public.teaches(course_id));
revoke all on public.course_zoom from anon, authenticated;
grant select on public.course_zoom to authenticated;
grant all on public.course_zoom to service_role;

alter table public.courses add column has_zoom boolean not null default false;
insert into public.course_zoom (course_id, url) select id, zoom_url from public.courses where zoom_url is not null;
update public.courses set has_zoom = true where zoom_url is not null;
alter table public.courses drop column zoom_url;

create or replace function public.set_zoom_url(p_course_id uuid, p_url text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need(public.teaches(p_course_id));
  perform private.need(p_url ~ '^https://([\w-]+\.)?zoom\.us/(j|my)/', 'That doesn’t look like a Zoom meeting link', 'url');
  insert into public.course_zoom (course_id, url) values (p_course_id, p_url)
  on conflict (course_id) do update set url = excluded.url;
  update public.courses set has_zoom = true where id = p_course_id;
end $$;

-- The Join session button. Staff of the course get the link at any time.
-- A student gets it only while joining is open, and the press is recorded.
create function public.join_session(p_session_id uuid) returns text
language plpgsql security definer set search_path = '' as $$
declare s public.sessions; v_url text; v_open int;
begin
  select * into s from public.sessions where id = p_session_id;
  perform private.need(s.id is not null and (public.teaches(s.course_id) or public.enrolled(s.course_id)));
  select url into v_url from public.course_zoom where course_id = s.course_id;
  perform private.need(v_url is not null, 'The Zoom link isn’t posted yet.');
  if public.teaches(s.course_id) then return v_url; end if;
  select join_open_min into v_open from public.app_settings where id = 1;
  perform private.need(s.status = 'scheduled', 'This class was cancelled.');
  perform private.need(now() >= s.starts_at - make_interval(mins => v_open), 'Joining opens ' || v_open || ' minutes before the class starts.');
  perform private.need(now() <= s.starts_at + make_interval(mins => s.duration_min), 'This class has ended.');
  insert into public.attendance (session_id, student_id, clicked_at) values (p_session_id, auth.uid(), now())
  on conflict (session_id, student_id) do update set clicked_at = coalesce(public.attendance.clicked_at, excluded.clicked_at);
  return v_url;
end $$;

create function public.set_join_window(p_min int) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform private.need(public.is_admin());
  perform private.need(p_min in (5, 10, 15, 30), 'Pick one of the listed values');
  update public.app_settings set join_open_min = p_min where id = 1;
  perform private.audit('courses', 'settings.update', private.name_of(auth.uid()) || ' changed portal settings', 'Students can join ' || p_min || ' minutes before class');
end $$;

-- Replaced by join_session, which records the press only when joining is allowed.
drop function public.record_join(uuid);

revoke execute on function public.join_session(uuid), public.set_join_window(int) from public, anon;
grant execute on function public.join_session(uuid), public.set_join_window(int) to authenticated;
