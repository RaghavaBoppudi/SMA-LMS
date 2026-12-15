# SMELearn Production Go-Live Guide

<div class="meta">SMATech · Version 1.0 · 14 December 2026</div>

## Document control

| Item | Detail |
|---|---|
| Purpose | Step-by-step instructions for moving SMELearn from a developer's computer (`http://localhost:3100`) to production on SMATech's own domain |
| Audience | The person carrying out the go-live, and the SMATech account owner who approves purchases |
| Companion documents | SMELearn Architecture Design 2.0; SMELearn Backend Build Plan 2.0 |
| Conventions | Values in angle brackets are placeholders, for example `<domain>`. Secret values are never written in this document. |

### Placeholders used throughout

| Placeholder | Meaning | Example |
|---|---|---|
| `<domain>` | The domain SMATech owns | `smatech.com` |
| `<app-host>` | The address students will use | `learn.smatech.com` |
| `<prod-ref>` | The production Supabase project's reference id | `abcdefghijklmnop` |
| `<smatech-admin-email>` | The SMATech account that owns every service | `it@smatech.com` |
| `<first-admin-email>` | The Google account of the first SMELearn administrator | `admin@smatech.com` |
| `<repo>` | The GitHub repository holding the code | `smatech/smelearn` |

## 1. What changes at go-live

Today the application runs on a developer's computer and talks to a Supabase project created during development. In production every service belongs to SMATech, the application runs on Vercel at `https://<app-host>`, and email is sent from SMATech's domain.

```mermaid
flowchart LR
  subgraph Today["Today (development)"]
    L1["Browser"] --> L2["next dev on localhost:3100"]
    L2 --> L3["Development Supabase project"]
    L2 -.-> L4["Resend: not configured<br/>(emails wait in outbox)"]
  end
  subgraph Prod["Production"]
    P1["Browser"] --> P2["https://&lt;app-host&gt;<br/>Vercel Pro"]
    P2 --> P3["Supabase Pro<br/>smelearn-prod"]
    P2 --> P4["Resend<br/>mail from &lt;domain&gt;"]
    P1 -. "Google sign-in" .-> P5["Google OAuth<br/>SMATech Cloud project"]
    P5 -.-> P3
    P6["Vercel Cron, daily"] --> P2
  end
  Today ==> Prod
```

### Production architecture

```mermaid
flowchart TB
  U["Student / Grader / Instructor / Admin<br/>browser"]
  DNS["DNS at registrar<br/>&lt;app-host&gt; → Vercel"]
  subgraph V["Vercel Pro (SMATech team)"]
    APP["SMELearn Next.js app<br/>pages + Server Actions"]
    CRON["Cron: /api/cron/daily"]
  end
  subgraph S["Supabase Pro (SMATech organization)"]
    AUTH["Auth<br/>Google provider"]
    DB["Postgres<br/>RLS + guarded functions"]
    ST["Storage<br/>submissions · course-files · exports"]
  end
  G["Google Cloud<br/>OAuth client"]
  R["Resend<br/>verified &lt;domain&gt;"]
  U --> DNS --> APP
  U -- "file bytes on signed link" --> ST
  U -- "Continue with Google" --> G --> AUTH
  APP --> DB
  APP --> ST
  APP --> AUTH
  APP --> R
  CRON --> APP
  R -- "invites, grades, reminders" --> U
```

## 2. The overall order

The steps depend on each other. Follow them in this order.

```mermaid
flowchart TD
  A["Step 1<br/>Create the SMATech owner account<br/>and decide the address"] --> B["Step 2<br/>Buy or choose the domain"]
  B --> C["Step 3<br/>Supabase Pro: create production project,<br/>apply database"]
  B --> D["Step 4<br/>Vercel Pro: create team,<br/>import repository"]
  C --> E["Step 5<br/>Google Cloud: new project,<br/>consent screen, OAuth client"]
  E --> F["Step 6<br/>Supabase: enable Google,<br/>set Site URL and redirects"]
  B --> G["Step 7<br/>Resend: verify domain,<br/>create API key"]
  D --> H["Step 8<br/>Vercel: environment variables,<br/>custom domain, deploy"]
  F --> H
  G --> H
  H --> I["Step 9<br/>First admin, domains,<br/>smoke test"]
  I --> J["Step 10<br/>Publish Google consent screen"]
  J --> K["Step 11<br/>Launch and monitor"]
  I --> Z["Step 10A (optional)<br/>Zoom app for attendance"]
```

| Step | Owner | Needs | Typical time |
|---|---|---|---|
| 1. Owner account and address | SMATech | Nothing | 15 minutes |
| 2. Domain | SMATech | Step 1 | 30 minutes, plus DNS propagation |
| 3. Supabase Pro | Developer with SMATech approval | Step 1 | 45 minutes |
| 4. Vercel Pro | Developer with SMATech approval | Step 1, code merged to `main` | 30 minutes |
| 5. Google Cloud OAuth | SMATech or developer | Steps 2 and 3 | 30 minutes |
| 6. Supabase Auth settings | Developer | Steps 3 and 5 | 10 minutes |
| 7. Resend | Developer | Step 2 | 30 minutes, plus DNS verification |
| 8. Vercel deploy | Developer | Steps 4, 6 and 7 | 30 minutes |
| 9. First admin and smoke test | Developer and first admin | Step 8 | 30 minutes |
| 10. Publish consent screen | SMATech | Step 9 | 5 minutes |
| 10A. Zoom attendance (optional) | SMATech Zoom owner and developer | Step 8, a paid Zoom account | 30 minutes |
| 11. Launch | Everyone | Step 10 | Ongoing |

## 3. Step 1: SMATech owner account and address

Every paid service must belong to SMATech, not to a developer. Moving a Supabase project, Vercel team or Google Cloud project between owners later is difficult, and Google sign-in settings do not move with them.

1. Choose one SMATech mailbox that will own every account, `<smatech-admin-email>`. A shared role mailbox (for example `it@` or `admin@`) is better than a person's mailbox, because it survives staff changes.
2. Turn on two-step verification for that mailbox.
3. Choose the address for the portal, `<app-host>`. A subdomain of an existing SMATech domain is recommended, for example `learn.<domain>`, because it needs no new domain purchase and keeps SMATech's brand.
4. Choose the sender address for email, for example `SMELearn <noreply@<domain>>`.
5. Record these four decisions in SMATech's password manager or operations notes.

## 4. Step 2: Domain and DNS

### 4.1 If SMATech already owns a domain

1. Sign in to the registrar or DNS provider that manages `<domain>` (for example GoDaddy, Namecheap, Cloudflare or Google Domains' successor, Squarespace).
2. Confirm that `<smatech-admin-email>` can sign in and edit DNS records. If the domain is held in a person's account, add `<smatech-admin-email>` as an account member or move the domain.
3. Skip to 4.3.

### 4.2 If a new domain is needed

1. Choose a registrar. Cloudflare Registrar and Namecheap sell at close to cost and include free DNS; any reputable registrar works.
2. Create the registrar account with `<smatech-admin-email>`.
3. Search for the name, buy it for at least two years, and turn on **auto-renew** and **WHOIS privacy**.
4. Turn on **registrar lock** (transfer lock).
5. Wait until the registrar shows the domain as active.

### 4.3 DNS records needed

Records are added in later steps, when each service shows its exact values. Always copy the values shown on screen; the examples below show the shape only.

| Purpose | Added in | Type | Name | Value (example shape) |
|---|---|---|---|---|
| Portal address | Step 8 | CNAME | `learn` | The target Vercel shows, for example `cname.vercel-dns.com` |
| Portal address on a bare domain (only if `<app-host>` is `<domain>` itself) | Step 8 | A | `@` | The IP address Vercel shows |
| Email sending (SPF) | Step 7 | TXT | `send` (as Resend shows) | `v=spf1 include:amazonses.com ~all` (as Resend shows) |
| Email bounce handling | Step 7 | MX | `send` (as Resend shows) | The feedback host Resend shows, priority 10 |
| Email signing (DKIM) | Step 7 | TXT | `resend._domainkey` | The long public key Resend shows |
| Email policy (DMARC) | Step 7 | TXT | `_dmarc` | `v=DMARC1; p=none; rua=mailto:<smatech-admin-email>` |
| Google domain ownership (optional) | Step 5 | TXT | `@` | `google-site-verification=...` |

Notes:

- Some DNS providers add the domain to the name automatically. Enter `learn`, not `learn.<domain>`, unless the provider asks for the full name.
- If Cloudflare manages DNS, set the Vercel record to **DNS only** (grey cloud), not proxied.
- If SMATech already sends email from `<domain>` (for example Google Workspace), do not change the existing root SPF or MX records; Resend's records use the `send` subdomain and do not conflict.
- DNS changes usually apply within minutes but can take up to 48 hours.

## 5. Step 3: Supabase Pro and the production database

### 5.1 Create the organization and upgrade

1. Go to supabase.com and sign up or sign in with `<smatech-admin-email>`, preferably with "Continue with GitHub" or email plus two-step verification.
2. Create an organization named **SMATech**.
3. Open **Organization settings → Billing**, choose **Pro**, and enter SMATech's payment method. Check the current price on the Supabase pricing page before confirming.
4. Leave the **spend cap** on.
5. Open **Organization settings → Team** and invite the developers with the **Developer** role. Keep **Owner** for SMATech.

### 5.2 Create the production project

1. **New project** in the SMATech organization.
2. Name: `smelearn-prod`.
3. Database password: generate a strong one and store it in SMATech's password manager. It is not used by the application.
4. Region: the region closest to most users (for example US East for North American students, or Mumbai for students in India). This cannot be changed later.
5. Wait for the project to finish setting up.
6. Optional but recommended: create a second project `smelearn-staging` the same way, for testing changes before they reach production.

### 5.3 Apply the database

All database setup is in one file, `supabase/setup-new-project.sql`, generated from the numbered migrations. It runs in one transaction, so if anything fails nothing changes.

| Run order | File | When | What it does |
|---|---|---|---|
| 1 | `supabase/setup-new-project.sql` | Now, on the empty project | Migrations 0001 to 0010 (tables, row-level security, helper and guarded functions, sign-up trigger, storage buckets and policies, account-deletion rules, the "new" counts on course sections, the weekly class schedule, attendance), then the four course domains |
| 2 | `supabase/set-first-admin.sql` | Step 9, after the first administrator signs in once | Makes `<smatech-admin-email>` an administrator and shows the result |

1. Open **SQL Editor** in `smelearn-prod` and click **New query**.
2. Open `supabase/setup-new-project.sql` from the repository, copy all of it, paste it and click **Run**. Wait for "Success. No rows returned".
3. Open **Storage** and confirm three private buckets exist: `submissions`, `course-files` and `exports`.
4. Open **Table Editor** and confirm the 20 public tables exist, starting with `profiles`, `courses` and `enrollments`, and that `domains` has four rows.
5. Do the same on `smelearn-staging`, if it exists.

Do not run `apply-to-existing-project.sql` on a new project. It is only for the development project that held the earlier LMS schema. Future schema changes arrive as new numbered files in `supabase/migrations` and are run in order on staging, then production.

### 5.4 Collect the keys

1. Open **Project Settings → API Keys** (or **Data API**).
2. Note these three values for Step 8. Store the secret key only in SMATech's password manager and in Vercel:
   - Project URL: `https://<prod-ref>.supabase.co`
   - Publishable (anon) key
   - Secret (service role) key

### 5.5 Production settings

1. **Authentication → Sign In / Providers → Email:** turn **off** "Enable Email provider". SMELearn signs in with Google only; leaving email sign-up on would let anyone create an account through the API.
2. **Database → Backups:** confirm daily backups are listed (included with Pro).
3. **Project Settings → General:** confirm the project is not paused and has no pause schedule.

## 6. Step 4: Vercel Pro and the repository

### 6.1 Code ready on `main`

1. The SMELearn code is on the branch `smelearn-v1`. With the repository maintainers' agreement, open a pull request into `main`, review it and merge it.
2. Optional: move the repository into a GitHub organization owned by SMATech, so that SMATech controls access to the code.

### 6.2 Create the team

1. Go to vercel.com and sign up with `<smatech-admin-email>` (or with the GitHub account of the SMATech organization).
2. Create a team named **SMATech** and choose the **Pro** plan. Check the current per-member price on the Vercel pricing page before confirming.
3. **Settings → Billing → Spend Management:** set a monthly limit and turn on the alert email to `<smatech-admin-email>`.
4. **Settings → Members:** invite the developers.

### 6.3 Import the project

1. **Add New → Project → Import Git Repository**, and authorize the Vercel GitHub app for `<repo>`.
2. Framework preset: **Next.js** (detected automatically).
3. Root directory: the repository root (the folder that contains `package.json`).
4. Build command and output: leave the defaults.
5. **Settings → General → Node.js Version:** 22.x, matching `.nvmrc`.
6. Do not deploy yet if Vercel offers to; environment variables are added in Step 8. If it deploys automatically, the first build will fail or run without data; that is expected.

## 7. Step 5: Google Cloud project and OAuth client

All Google settings belong to SMATech. Credentials created during development under a personal account are not reused.

### 7.1 Create the project

1. Go to console.cloud.google.com and sign in with `<smatech-admin-email>`.
2. Accept the terms if asked.
3. Top bar → project picker → **New project**. Name: `SMELearn`. Organization: SMATech's, if it has Google Workspace; otherwise "No organization".
4. Select the new project in the picker.

### 7.2 Configure the consent screen (Google Auth Platform)

1. Menu → **APIs & Services → OAuth consent screen** (shown as **Google Auth Platform**). Click **Get started**.
2. **App information:** App name `SMELearn`; User support email `<smatech-admin-email>`.
3. **Audience:** **External** (students use personal Gmail accounts).
4. **Contact information:** `<smatech-admin-email>`.
5. Agree to the user data policy and click **Create**.
6. **Branding:** add the SMATech logo (optional; a logo may require brand verification), application home page `https://<app-host>`, privacy policy `https://<app-host>/privacy` or SMATech's existing privacy page, terms of service link if available.
7. **Branding → Authorized domains:** add `<domain>` and `supabase.co`.
8. **Data access:** add the scopes `openid`, `.../auth/userinfo.email` and `.../auth/userinfo.profile`. These are non-sensitive, so Google does not require a security review.
9. **Audience → Test users:** add `<smatech-admin-email>`, `<first-admin-email>` and the developers, for testing before publishing in Step 10.

### 7.3 Create the OAuth client

1. **Clients → Create client** (or **APIs & Services → Credentials → Create credentials → OAuth client ID**).
2. Application type: **Web application**. Name: `SMELearn production`.
3. **Authorized JavaScript origins:** `https://<app-host>`
4. **Authorized redirect URIs:** `https://<prod-ref>.supabase.co/auth/v1/callback`
5. Click **Create**. Copy the **Client ID** and **Client secret** into SMATech's password manager. Do not paste them into email, chat or documents.
6. If a staging project exists, create a second client `SMELearn staging` with that project's callback address.

## 8. Step 6: Supabase sign-in settings for production

1. In `smelearn-prod`, **Authentication → Sign In / Providers → Google:** turn on, paste the Client ID and Client secret from Step 5, and save.
2. **Authentication → URL Configuration:**
   - **Site URL:** `https://<app-host>`
   - **Redirect URLs:** add `https://<app-host>/auth/callback`
   - Optional, for Vercel preview builds connected to staging only: `https://*-<vercel-team-slug>.vercel.app/auth/callback`
3. Do not add `http://localhost:3100` to the production project. Local development uses the development or staging project.
4. Optional: Supabase **Custom Domain** (paid add-on) lets Google's sign-in screen show `auth.<domain>` instead of `<prod-ref>.supabase.co`. If enabled, update the Google redirect URI in Step 5 to the custom address.

## 9. Step 7: Resend for email

### 9.1 Account and domain

1. Go to resend.com and sign up with `<smatech-admin-email>`. Choose a plan that covers expected volume (a grade release for a 40-student course is 40 emails; announcements are not emailed); check the current limits on Resend's pricing page.
2. **Domains → Add domain:** enter `<domain>` (or a sending subdomain such as `mail.<domain>`, if preferred). Choose the region closest to the Supabase region.
3. Resend shows the DNS records (SPF as TXT, an MX record for bounces, and DKIM as TXT). Add each one at the DNS provider exactly as shown (section 4.3).
4. Add a DMARC record if `<domain>` has none: TXT `_dmarc` with `v=DMARC1; p=none; rua=mailto:<smatech-admin-email>`.
5. Return to Resend and click **Verify DNS records**. Wait until every record shows **Verified**.

Until the domain is verified, Resend delivers only to the Resend account owner's own address. Invitations to anyone else will fail, and SMELearn will show the invitation link to copy instead.

### 9.2 API key and sender

1. **API Keys → Create API key.** Name: `smelearn-prod`. Permission: **Sending access**. Domain: `<domain>`.
2. Copy the key once into SMATech's password manager.
3. The sender for Step 8 is `EMAIL_FROM="SMELearn <noreply@<domain>>"`. The address must be on the verified domain. A reply-to is not used.

## 10. Step 8: Deploy to Vercel on the live domain

### 10.1 Environment variables

In Vercel, **Project → Settings → Environment Variables.** Add each variable for the **Production** environment. Mark secrets as **Sensitive**.

| Variable | Production value | Sensitive |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | `https://<prod-ref>.supabase.co` | No |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Publishable key from Step 3 | No |
| `SUPABASE_SERVICE_ROLE_KEY` | Secret key from Step 3 | Yes |
| `NEXT_PUBLIC_SITE_URL` | `https://<app-host>` (no trailing slash) | No |
| `RESEND_API_KEY` | Key from Step 7 | Yes |
| `EMAIL_FROM` | `SMELearn <noreply@<domain>>` | No |
| `CRON_SECRET` | A new random string of at least 32 characters (for example from `openssl rand -hex 32`) | Yes |
| `ZOOM_ACCOUNT_ID` | From the Zoom app (section 12A) | Yes |
| `ZOOM_CLIENT_ID` | From the Zoom app (section 12A) | Yes |
| `ZOOM_CLIENT_SECRET` | From the Zoom app (section 12A) | Yes |

Do **not** set `SMELEARN_DATA` in production. If it is set to `mock`, the site runs on demonstration data.

For **Preview** builds, use the staging project's values, or leave preview variables empty so previews run in demonstration mode.

### 10.2 Deploy

1. **Deployments → Redeploy** the latest `main` build (or push a commit to `main`).
2. Wait for **Ready**. Open the `*.vercel.app` address and confirm the sign-in page loads without the "Demo data" notice.

### 10.3 Attach the domain

1. **Project → Settings → Domains → Add:** `<app-host>`.
2. Vercel shows the DNS record to create. Add it at the DNS provider (section 4.3).
3. Wait until Vercel shows **Valid Configuration**. Vercel issues the HTTPS certificate automatically.
4. If both `<domain>` and `www.<domain>` should reach the portal, add them too and choose one to redirect to `<app-host>`.

### 10.4 Scheduled job

1. `vercel.json` already defines two jobs: `/api/cron/daily` at `0 12 * * *` (12:00 UTC) and `/api/cron/attendance` (Zoom attendance). While the app is tested on Vercel Hobby, the attendance job runs daily at `30 19 * * *` (about 1:00 AM IST), because Hobby refuses to deploy hourly jobs. On Vercel Pro, change it to `15 * * * *` (every hour).
2. Vercel sends `CRON_SECRET` automatically as `Authorization: Bearer <CRON_SECRET>`.
3. **Project → Settings → Cron Jobs:** confirm the job is listed and enabled. Use **Run** once to test; the response should be `{"ok":true,...}`.

### 10.5 Update the remaining redirect addresses

Now that the live address works:

1. Google Cloud OAuth client: confirm **Authorized JavaScript origins** is `https://<app-host>` and the redirect URI is the Supabase callback (Step 5).
2. Supabase URL Configuration: confirm **Site URL** `https://<app-host>` and redirect `https://<app-host>/auth/callback` (Step 6).

## 11. Step 9: First administrator and smoke test

### 11.1 First administrator

1. Open `https://<app-host>` and sign in with Google as `<first-admin-email>` (a test user from Step 5 until the consent screen is published).
2. Complete the onboarding form.
3. In Supabase **SQL Editor** for `smelearn-prod`, open `supabase/set-first-admin.sql`, replace `<smatech-admin-email>` with `<first-admin-email>`, and run it. The final query should list that person with the role `admin`.

4. Reload the portal. The administrator overview appears.

### 11.2 Smoke test

1. **Automated:** from a developer computer, with a temporary `.env.local` holding the production values, run `npm run test:live`. All checks must pass. The test creates accounts under `smelearn.test.*@example.com` and deletes them and their data afterwards. Restore the developer's own `.env.local` afterwards.
2. **Manual, one real Google account per role:**
   1. Administrator: **People → Invite** an instructor and a grader. Both receive an email from `noreply@<domain>` in the inbox, not spam.
   2. Instructor: accept the invitation, create a course in a domain, add the grader to the course, create and publish an assignment.
   3. Student: sign in, request a seat; instructor approves; student receives the approval email.
   4. Student: upload `test-files/good/linear_regression.ipynb`; try `test-files/bad/setup.exe` and confirm it is refused.
   5. Grader: open the submission, grade it; instructor approves; student receives the grade email and sees the grade.
   6. Administrator: export a report from **Reports**; check **Activity log**.
   7. Delete the test student from **People** and confirm the account disappears.
3. Check **Settings** as administrator: the Email row says "Sending through Resend".

## 12. Step 10: Publish the Google consent screen

While the consent screen is in **Testing**, only listed test users can sign in, and their sign-in expires after seven days.

1. Google Cloud → **Google Auth Platform → Audience**.
2. Click **Publish app** and confirm.
3. Status changes to **In production**. Because SMELearn requests only name and email, Google does not require verification. If a logo was added in Branding, Google may ask for brand verification; until it is approved, the logo is not shown, but sign-in works.
4. Test with a Google account that is not on the test-user list.

## 12A. Step 10A: Zoom attendance (optional at launch)

Attendance is read from Zoom after each class: who joined the course's meeting, for how long, matched to students by the email they signed in to Zoom with. Until this step is done, instructors can still mark attendance by hand and see who pressed **Join session**.

### 12A.1 Zoom account

1. Use one SMATech Zoom account for all classes, on a paid plan (Pro or higher). Reports are not available on the free plan.
2. Each instructor hosts from a user on that account. Each course uses one recurring meeting, and its link is the course's **Zoom link** in the portal (Sessions tab). The link must contain the meeting number, such as `https://us06web.zoom.us/j/88120044171?pwd=...`; a personal link name (`zoom.us/my/name`) does not work for attendance.
3. The account owner or an admin performs the next step, because it reads account-wide meeting reports.

### 12A.2 Create the Server-to-Server OAuth app

1. Sign in to **marketplace.zoom.us** as the SMATech Zoom account owner or admin.
2. **Develop → Build App → Server-to-Server OAuth App → Create.** Name it `SMELearn attendance`.
3. **App Credentials:** copy **Account ID**, **Client ID** and **Client Secret**. Keep them in the password manager; never paste them into chat, email or the repository.
4. **Information:** fill in the short description, company name (SMATech) and developer contact `<smatech-admin-email>`.
5. **Scopes → Add Scopes**, and add:
   - `meeting:read:list_past_instances:admin` (the dates a recurring meeting was held)
   - `meeting:read:list_past_participants:admin` (who joined each one)
   - `report:read:list_meeting_participants:admin` (join and leave times and durations), if Zoom offers it for the account. If it is not listed, skip it: the portal falls back to the past-participants list.
6. **Activation → Activate your app.** The app is private to the SMATech account; it is not published to the Marketplace.

### 12A.3 Add the keys to the portal

1. **Vercel → Project → Settings → Environment Variables (Production):** add `ZOOM_ACCOUNT_ID`, `ZOOM_CLIENT_ID` and `ZOOM_CLIENT_SECRET` as **Sensitive**.
2. Redeploy. **Settings** in the portal (as admin) now shows Zoom as **Connected**.
3. For local testing, the same three lines go in `.env.local` (never committed).

### 12A.4 Make matching reliable

Zoom tells the portal each participant's email only when they joined signed in to Zoom. In the meeting's settings on zoom.us, for each course meeting:

1. Turn on **Require authentication to join: Sign in to Zoom**. Students then always join signed in.
2. Or turn on **Registration** (Required). Students register with their portal email.
3. Tell students to sign in to Zoom with the same Google account they use for the portal. The Join session sheet already says this.

Anyone Zoom cannot match by email is matched by full name when exactly one student has that name; everyone else appears under **In Zoom but not matched** for the instructor.

### 12A.5 How attendance works once connected

1. On its schedule (hourly on Vercel Pro, daily on Hobby), `/api/cron/attendance` reads classes that ended 30 minutes to three days ago and have not been synced.
2. For each class it finds the meeting occurrence that started closest to the class time, reads its participants (all pages, retrying politely if Zoom rate-limits), combines repeated joins and second devices, and saves minutes and present or absent for every enrolled student.
3. **Present** means in the meeting for at least the share of the class set in **Settings → Policies → Count a student present after** (50% by default).
4. Instructors open **Sessions → Attendance by class → a class** to see each student, press **Sync from Zoom** to run it at once, and mark anyone present or absent. A mark made by hand is never changed by a later sync.
5. Students see **Your attendance** on the course's Sessions tab.

### 12A.6 Check it

1. Hold a short test class on a course meeting with one student account signed in to Zoom.
2. 30 minutes after the end, open the class under **Attendance by class** and press **Sync from Zoom**.
3. The student shows **Present** with their minutes. Anyone else appears under **In Zoom but not matched**.

## 13. Step 11: Launch and monitor

1. Announce `https://<app-host>` to staff first, then to students.
2. For the first week, check daily:
   - Vercel **Logs** for errors.
   - Supabase **Logs** for authentication or database errors.
   - The administrator overview for stuck emails.
   - Resend **Emails** for bounces or spam complaints.
3. After launch, retire the development Supabase project, or keep it as the development database. Never point production at it.

## 14. Sign-in and invitation flow in production

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as SMELearn (Vercel)
  participant G as Google
  participant S as Supabase Auth + DB
  participant R as Resend
  Note over A,R: Admin invites a grader
  A->>S: create_invite (stores token hash)
  A->>R: send email with https://<app-host>/invite/<token>
  R-->>B: invitation email
  B->>A: open invite link
  A->>S: invite_lookup(hash) → role, expiry
  B->>A: Continue with Google (token saved in cookie)
  A->>G: redirect via Supabase
  G->>S: https://<prod-ref>.supabase.co/auth/v1/callback
  S->>A: redirect to https://<app-host>/auth/callback?code=…
  A->>S: exchange code → session
  A->>S: accept_invite (email must match)
  A-->>B: signed in as grader
```

## 15. Values to replace: from localhost to production

The code reads every environment-specific value from environment variables. No source file needs editing for go-live; only configuration changes.

### 15.1 Environment variables

| Order | Variable | Read in | Local value (type) | Production value | Where it comes from |
|---|---|---|---|---|---|
| 1 | `NEXT_PUBLIC_SUPABASE_URL` | `src/lib/supabase/*.ts`, `src/lib/data/index.ts`, `src/proxy.ts` | Development project URL | `https://<prod-ref>.supabase.co` | Supabase → Project Settings → API |
| 2 | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | `src/lib/supabase/*.ts` | Development publishable key | Production publishable key | Same page |
| 3 | `SUPABASE_SERVICE_ROLE_KEY` | `src/lib/supabase/admin.ts`, `src/lib/email.ts` | Development secret key | Production secret key | Same page; Vercel only |
| 4 | `NEXT_PUBLIC_SITE_URL` | `src/lib/email.ts` (links in emails and invitations) | `http://localhost:3100` | `https://<app-host>` | The chosen address |
| 5 | `RESEND_API_KEY` | `src/lib/email.ts`, `src/app/(app)/settings/page.tsx` | Empty | Production Resend key | Resend → API Keys |
| 6 | `EMAIL_FROM` | `src/lib/email.ts` | `SMELearn <onboarding@resend.dev>` (Resend's test sender) | `SMELearn <noreply@<domain>>` | Verified Resend domain |
| 7 | `CRON_SECRET` | `src/app/api/cron/daily/route.ts` | Empty or any string | New random 32+ character string | Generated |
| 8 | `ZOOM_ACCOUNT_ID`, `ZOOM_CLIENT_ID`, `ZOOM_CLIENT_SECRET` | `src/lib/zoom.ts` | Empty (attendance is marked by hand), or the SMATech Zoom app's values | The SMATech Zoom app's values | Zoom App Marketplace (section 12A); Vercel only |
| 9 | `SMELEARN_DATA` | `src/lib/data/index.ts`, `src/proxy.ts` | Unset, or `mock` for demonstration | Must be unset | Not applicable |

### 15.2 Settings outside the code

| Order | Where | Setting | Local / development | Production |
|---|---|---|---|---|
| 1 | Supabase project | Which project | Development project | `smelearn-prod` in SMATech's organization |
| 2 | Supabase → Auth → URL Configuration | Site URL | `http://localhost:3100` | `https://<app-host>` |
| 3 | Supabase → Auth → URL Configuration | Redirect URLs | `http://localhost:3100/auth/callback` | `https://<app-host>/auth/callback` |
| 4 | Supabase → Auth → Providers → Google | Client ID and secret | Development OAuth client | SMATech production OAuth client |
| 5 | Supabase → Auth → Providers → Email | Enabled | On | Off |
| 6 | Google Cloud | Owner account and project | Developer's account | `<smatech-admin-email>`, project `SMELearn` |
| 7 | Google OAuth client | Authorized JavaScript origins | `http://localhost:3100` | `https://<app-host>` |
| 8 | Google OAuth client | Authorized redirect URI | `https://<dev-ref>.supabase.co/auth/v1/callback` | `https://<prod-ref>.supabase.co/auth/v1/callback` |
| 9 | Google consent screen | Publishing status | Testing | In production |
| 10 | Resend | Sending domain | None (test sender) | `<domain>`, verified |
| 11 | DNS | Records | None | Vercel CNAME; Resend SPF, MX, DKIM; DMARC |
| 12 | Vercel | Domain | None | `<app-host>` |
| 13 | Database | First administrator | Developer's Gmail | `<first-admin-email>` |
| 14 | Database | Domains | Seeded | Seeded by `setup-new-project.sql` (Step 3) |

### 15.3 Items that stay the same

- `package.json` scripts. The `dev` script's port 3100 applies only to local development.
- The sign-in redirect: the application builds it from the address in the browser (`location.origin`), so it follows the live domain automatically.
- Email address examples in the interface (`name@gmail.com`) are placeholders for users and need no change.

### 15.4 SMATech ownership checklist

| Service | Owner login | Developers' access |
|---|---|---|
| Domain registrar and DNS | `<smatech-admin-email>` | DNS editor, if needed |
| GitHub repository | SMATech organization (recommended) | Write |
| Supabase organization | `<smatech-admin-email>` (Owner) | Developer |
| Vercel team | `<smatech-admin-email>` (Owner) | Member |
| Google Cloud project | `<smatech-admin-email>` (Owner) | Editor, if needed |
| Resend account | `<smatech-admin-email>` | Member, if needed |
| SMELearn administrator | `<first-admin-email>` | Other administrators added from People |

## 16. End-to-end migration plan: localhost to the live domain

```mermaid
gantt
  dateFormat YYYY-MM-DD
  title Go-live schedule (example dates)
  section Accounts
  Owner mailbox, domain decision        :a1, 2026-12-15, 1d
  Domain purchase / DNS access          :a2, after a1, 1d
  Supabase Pro, Vercel Pro               :a3, after a1, 1d
  section Configure
  Production database                    :b1, after a3, 1d
  Google OAuth client                    :b2, after a2, 1d
  Resend domain verification             :b3, after a2, 2d
  section Deploy
  Merge to main, Vercel env, domain      :c1, after b1, 1d
  First admin and smoke test             :c2, after c1, 1d
  Publish consent screen                 :c3, after c2, 1d
  section Launch
  Staff, then students                   :d1, after c3, 2d
```

| Phase | Actions | Done when |
|---|---|---|
| A. Prepare | Steps 1 and 2. Collect approvals for purchases. Merge `smelearn-v1` into `main`. | SMATech owns the domain and the code is on `main` |
| B. Provision | Steps 3 and 4. Create `smelearn-prod` (and optionally `smelearn-staging`), apply migrations 0001 to 0010, seed domains; create the Vercel team and import the repository. | Tables and buckets exist; Vercel project exists |
| C. Connect | Steps 5, 6 and 7. Google OAuth client and consent screen; Supabase Google provider and URLs; Resend domain and key. | Resend domain verified; Google provider saved |
| D. Deploy | Step 8. Set environment variables, deploy, attach `<app-host>`, test the cron job. | `https://<app-host>` shows the sign-in page over HTTPS |
| E. Verify | Step 9. First administrator, `npm run test:live` against production, manual role walkthrough. | All checks pass; emails arrive in the inbox |
| F. Open | Step 10 and 11. Publish consent screen; invite staff; open enrollment to students. | A non-test Google account can sign in |

**Data to carry over.** The development project holds only test data, so nothing is migrated. Real staff are invited fresh from **People** in production, and students sign up themselves.

**Rollback.** If a problem appears after launch:

1. Application fault: in Vercel **Deployments**, choose the previous good deployment and **Promote to Production**. This takes effect in seconds.
2. Database fault: restore the daily backup from Supabase **Database → Backups**, then redeploy.
3. Sign-in fault: check, in order, the Supabase Site URL and redirect URLs, the Google redirect URI, and the consent screen status.
4. Email fault: check Resend domain status and the API key; emails wait in `email_outbox` and are sent by the next action or the daily job once fixed.

## 17. Troubleshooting

| Symptom | Likely cause | Fix |
|---|---|---|
| Google shows "redirect_uri_mismatch" | The redirect URI in Google does not match the Supabase callback | Set `https://<prod-ref>.supabase.co/auth/v1/callback` exactly, with no trailing slash |
| After Google, the browser goes to localhost | Supabase Site URL still points at localhost | Set Site URL and redirect URL to `https://<app-host>` (Step 6) |
| "Access blocked: app has not completed verification" or only some users can sign in | Consent screen still in Testing | Publish the app (Step 10) |
| Invitation links point at localhost | `NEXT_PUBLIC_SITE_URL` not set in Vercel | Set it to `https://<app-host>` and redeploy |
| "Invite saved, but the email didn't send" | Resend key missing, domain unverified or sender not on the domain | Check Step 7 and `EMAIL_FROM` |
| Emails land in spam | SPF, DKIM or DMARC missing | Verify all Resend records; add DMARC |
| Site shows "Demo data" | `SMELEARN_DATA=mock` set or Supabase URL missing | Remove the variable; set the Supabase values; redeploy |
| Cron job returns 401 | `CRON_SECRET` missing in Vercel | Add it and redeploy |
| "Zoom isn’t connected yet" on Sync from Zoom | Zoom variables missing | Add the three `ZOOM_` variables (section 12A) and redeploy |
| "Zoom refused the app’s keys" | Wrong account ID, client ID or secret, or the app is not activated | Copy the values again from the Zoom app's App Credentials page; activate the app |
| Sync says "Zoom has no record of this class yet" | Zoom's report is not ready, the class was held on another meeting, or the course link points at a different meeting | Wait 30 minutes; check the course's Zoom link is the meeting that was used |
| Students show absent although they attended | They joined signed out or with another email, or as a guest | Check "In Zoom but not matched" and mark them present; ask students to sign in to Zoom with their portal email; turn on registration or authentication (section 12A.4) |
| Error 4711 or "does not contain scopes" | A scope is missing | Add the scopes in section 12A.2, then re-activate the app |
| Domain shows "Invalid Configuration" in Vercel | DNS record missing, wrong, or proxied by Cloudflare | Copy the record Vercel shows; set Cloudflare to DNS only; wait for propagation |
| Uploads fail with a storage error | Migrations 0003 not applied | Run `0003_storage.sql` and confirm the buckets exist |
