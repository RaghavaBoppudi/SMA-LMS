# SMATech LMS

Next.js 16 + Supabase (Postgres, auth, row-level security). Google Drive, Zoom and the nightly Git backup are built in but stay as placeholders until their keys are added. The app runs fine without them.

## Run it on your machine

You need **Node 22** (pinned in `.nvmrc`). Everything else installs into this folder.

```bash
# 1. Node 22 (skip if `node -v` already prints v22.x)
#    Install nvm from https://github.com/nvm-sh/nvm, then:
nvm install && nvm use

# 2. Packages (into ./node_modules, nothing global)
npm install

# 3. Settings
cp .env.example .env.local
#    then fill in the three Supabase values (see "Which database?" below)

# 4. Start
npm run dev          # http://localhost:3000
```

`.env.local` holds the keys and is ignored by git. **Never commit it, and never paste its contents into chat or an issue.** Send it privately, for example through a password manager.

## Which database?

**Option A: the shared SMATech Supabase project (you see exactly the same data).**
Get these three values privately from the project owner and put them in `.env.local`. There's nothing else to set up.

| Variable | What it is |
|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Publishable (anon) key. Safe in the browser; row-level security limits it |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret key. **Full admin access to the whole database.** Only give it to people you trust with all student data |

**Option B: your own free Supabase project (a private sandbox).**

1. Create a project at supabase.com (region Mumbai `ap-south-1`).
2. **SQL Editor**: run these in order: `supabase/migrations/0001_init.sql`, `0002_sessions_attendance_materials.sql`, `0003_assignments_notifications_drive.sql`.
3. **Project Settings → API**: copy the URL, the publishable (anon) key and the secret (service role) key into `.env.local`.
4. **Authentication → URL Configuration**: Site URL `http://localhost:3000`. Add the redirect URLs `http://localhost:3000/auth/callback` and `http://localhost:3000/auth/confirm`.
5. **Authentication → Email Templates**: paste `supabase/email-templates/magic-link.html` into both *Magic Link* and *Confirm signup*. This adds a 6-digit code to the email.
6. Load demo data: `npm run demo:seed`.

## Signing in locally

Supabase's built-in email is rate-limited to a few emails an hour. For local testing, print a one-time sign-in link instead (it sends no email):

```bash
node --env-file=.env.local scripts/dev-login.mjs demo.mentor@example.com
```

Open the printed link in your browser. These demo accounts exist after `npm run demo:seed`:

| Email | Role |
|---|---|
| `demo.admin@example.com` | Admin |
| `demo.mentor@example.com` | Mentor of both demo batches |
| `demo.aarav@example.com`, `demo.rohan@example.com`, … | Students |

`npm run demo:clear` removes all demo data: batches named "DEMO …" and the `demo.*@example.com` users. On the shared project, check with the owner before seeding or clearing.

To make a real account an admin, sign in once and finish the profile form. Then run this in the SQL Editor: `update profiles set role = 'admin' where email = 'you@example.com';`

## Commands

| Command | What it does |
|---|---|
| `npm run dev` | Dev server on port 3000 |
| `npm run build` / `npm start` | Production build / run it |
| `npm run typecheck` | TypeScript check |
| `npm run demo:seed` / `npm run demo:clear` | Load / remove demo data |
| `npm run backup` | Export every table to Excel and CSV in `backup-out/` |

## Optional integrations (placeholders for now)

These all read from `.env.local`. If you leave them empty, the app shows "not connected" or writes to the server log instead of acting.

- **Google Drive** (`GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`): a folder per batch, uploads and auto-sharing. Connect it from Admin → Settings.
- **Zoom** (`ZOOM_*`): automatic attendance. Without it, mentors upload the Zoom participants CSV.
- **Email** (`RESEND_API_KEY`, `EMAIL_FROM`): without these, emails are only printed in the server log.
- **Nightly backup** (`.github/workflows/nightly-backup.yml`): needs the repository secrets `SUPABASE_URL`, `SUPABASE_SERVICE_ROLE_KEY`, `BACKUP_REPO` and `BACKUP_REPO_TOKEN`.

## Where things are

| Area | Path |
|---|---|
| Database schema, security rules, triggers | `supabase/migrations/` |
| Pages (App Router) | `src/app/` (`admin`, `mentor`, `student`, `batches/[id]/…`, `profile`, `announcements`) |
| Server actions | `src/app/batches/*actions.ts` |
| Shared UI | `src/components/` |
| Helpers (auth, schedule and time zones, attendance, email, Drive, Zoom, export) | `src/lib/` |
| Scripts (dev-login, demo data, backup) | `scripts/` |

Security lives in the database (row-level security), not only in the pages. A student can't read another batch, its Zoom link or other students' data, even with a direct API call.
