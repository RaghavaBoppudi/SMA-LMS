-- Course domains (subjects). Add more later with another insert.
insert into public.domains (name) values ('AI/ML'), ('SQL'), ('Data Engineering'), ('Python')
on conflict (name) do nothing;
