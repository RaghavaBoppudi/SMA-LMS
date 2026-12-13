# SMELearn: connect to Supabase

The app runs on built-in demo data until Supabase is set up. These are the
one-time steps for a Supabase project. Everything else (backend logic, security
rules, storage, emails) is in this repo.

## Layout

- `src/app` pages, plus API routes in `src/app/api` and `src/app/auth`
- `src/lib/actions.ts` every write (Server Actions), each calling one Postgres function
- `src/lib/queries.ts` every read, through row-level security
- `supabase/migrations` the database: tables, security rules, functions, storage buckets
- `supabase/tests` runs the migrations in a local Postgres and walks every flow (`npm run test:db`)

## 1. Database (Supabase > SQL Editor)

**The project that already has the old LMS tables** (`tmxmpsraliirjxlxfegx`):
paste `supabase/apply-to-existing-project.sql` into SQL Editor and run it once.
It removes the old LMS tables (batches, tracks, attendance and their data),
creates the SMELearn tables, keeps everyone who has signed in, makes the old
admin an admin again and deletes the old `demo.*@example.com` accounts. It runs
in one transaction, so if anything fails nothing changes.

**A new, empty project:** run `supabase/migrations/0001_schema.sql`,
`0002_functions.sql` and `0003_storage.sql` in that order.

Then add the subjects courses belong to:

```sql
insert into public.domains (name) values ('AI/ML'), ('SQL'), ('Data Engineering'), ('Python');
```

## 2. Google sign-in

1. Google Cloud console > APIs & Services > Credentials > Create OAuth client ID > Web application.
   - Authorized redirect URI: `https://tmxmpsraliirjxlxfegx.supabase.co/auth/v1/callback`
2. Supabase > Authentication > Sign In / Providers > Google: turn on, paste the client ID and secret.
3. Supabase > Authentication > URL Configuration:
   - Site URL: `http://localhost:3100` (change to the live URL later)
   - Redirect URLs: add `http://localhost:3100/auth/callback` (and later `https://<live-domain>/auth/callback`)

## 3. First admin

Sign in once with Google, then in SQL Editor:

```sql
update public.profiles set role = 'admin'
where id = (select user_id from private.contacts where email = 'you@gmail.com');
```

From then on, invite instructors and graders from **People > Invite** in the app.
Students sign up themselves with Google and request a seat.

## 4. Env

Copy `.env.example` to `.env.local` and fill in the Supabase URL and keys
(Supabase > Project Settings > API keys). Remove `SMELEARN_DATA=mock` once
step 1 is done. Emails need `RESEND_API_KEY` from resend.com; until then they
wait in the `email_outbox` table, and invite links are shown in the app to copy.

## 5. Check it

```bash
npm run test:db     # migrations + every flow against a local Postgres
npm run dev         # http://localhost:3100
```

Sample files for the upload test are in `test-files/` (see its README).
