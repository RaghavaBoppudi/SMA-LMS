# SMATech LMS

Next.js 16 + Supabase. Specs and plan are in the parent folder.

## Run locally

Node 22 is pinned in `.nvmrc`; all packages live in this folder's `node_modules`.

```bash
source ~/.nvm/nvm.sh && nvm use
npm install
cp .env.example .env.local   # then fill in the Supabase values
npm run dev                  # http://localhost:3000
```

Add these two lines to `~/.zshrc` if you want `node`/`npm` in every new terminal:

```bash
export NVM_DIR="$HOME/.nvm"
[ -s "$NVM_DIR/nvm.sh" ] && . "$NVM_DIR/nvm.sh"
```

Python tooling (nightly Excel backup, later) goes in `.venv`: `source .venv/bin/activate`.

## One-time Supabase setup (you do this)

1. Create a free project at supabase.com (region: Mumbai `ap-south-1` is closest).
2. **SQL Editor** → paste and run `supabase/migrations/0001_init.sql`.
3. **Project Settings → API**: copy the URL, `anon` key and `service_role` key into `.env.local`.
4. **Authentication → URL Configuration**: Site URL `http://localhost:3000`; add redirect URL `http://localhost:3000/auth/callback` (and the production domain later).
5. **Authentication → Providers → Google** (optional for weekend 1; magic link works without it): needs a Google OAuth client with redirect URI `https://<project>.supabase.co/auth/v1/callback`.
6. Sign in once at http://localhost:3000, finish the signup form, then make yourself admin in the SQL Editor:

   ```sql
   update profiles set role = 'admin' where email = 'you@example.com';
   ```

   After that, invite mentors and other admins from **Users** in the app.

Note: Supabase's built-in email sender is rate-limited (a few emails an hour). Fine for testing; we switch magic links to Resend before go-live.

## What's built (weekend 1)

| Area | Where |
|---|---|
| Full data model + row-level security (all spec tables, incl. sessions/attendance/materials/assignments for later weekends) | `supabase/migrations/0001_init.sql` |
| Login: Google or email magic link; deactivated users are signed out | `src/app/login`, `src/app/auth` |
| Student signup: name, phone, US time zone, GitHub profile + public repo check | `src/app/signup`, `src/lib/github.ts` |
| Tracks (multi-track ready) and which mentors may create batches per track | `src/app/admin/tracks` |
| Batch creation (admin, or mentor for their track), status Draft/Open/Running/Closed | `src/app/admin/batches/new` |
| Student catalogue of open batches, request to join, withdraw | `src/app/student` |
| Approve/reject/remove (single or bulk), capacity enforced, roster with emails and repos, Zoom link field | `src/app/batches/[id]` |
| Users: search, change role, deactivate, invite mentor/admin by email | `src/app/admin/users` |
| Activity log of enrollments, batches, tracks, invites, role changes | DB triggers |

Security rules live in the database, not just the pages: a student can't see another batch's row (including its Zoom link) even by URL or direct API call; students can't approve themselves, change their own role, or join a full or closed batch.

## Next (weekend 2)

Drive folder per batch + auto-share on approval, uploads; session calendar and per-day Zoom changes; Zoom attendance webhook with CSV fallback. Emails (Resend) on weekend 3.
