# SMELearn Production Deployment Guide

<div class="meta">SMATech · Version 2.0 · 16 December 2026 · Replaces the Production Go-Live Guide 1.0</div>

## 1. About this guide

This guide repeats, for production, everything that was set up on the temporary domain: GitHub, Cloudflare, Supabase, Google sign-in, Resend email, Vercel and Zoom. It assumes the paid plans and SMATech's actual domain. It is written so that a person who has never used these services can follow it, one screen at a time.

| Item | Detail |
|---|---|
| Who follows it | One person at a computer, with access to SMATech's mailbox and payment card |
| Time | About 4 hours of work, spread over 1 to 2 days because of DNS and reviews |
| Companion document | *SMELearn Original Domain Checklist*: tick items there as each step here is finished |
| Secrets | Never written in this document, in email, in chat or in the repository. They live in the password manager and in Vercel |

Screens change over time. If a button has moved, look for the same name nearby. Always copy values from the screen in front of you, not from the examples here.

### 1.1 Placeholders

Decide these first and write them on the record sheet in section 16. Wherever the guide shows a placeholder, type the real value without the angle brackets.

| Placeholder | Meaning | Example |
|---|---|---|
| `<domain>` | SMATech's actual domain | `smatech.com` |
| `<app-host>` | The address people will open | `learn.smatech.com` |
| `<sub>` | The part of `<app-host>` before the domain | `learn` |
| `<owner-email>` | The SMATech mailbox that owns every account | `it@smatech.com` |
| `<admin-email>` | The Google account of the first SMELearn administrator | `admin@smatech.com` |
| `<prod-ref>` | The new Supabase project's reference, shown in its Project URL | `abcdefghijklmnop` |
| `<github-org>` | SMATech's GitHub organization | `smatech` |

Use a subdomain for `<app-host>`. The main domain usually already serves a website and email, and a subdomain leaves both untouched.

### 1.2 How the pieces fit together

```mermaid
flowchart LR
  U["User's browser"] -->|"1. opens app-host"| CF["Cloudflare DNS"]
  CF --> V["Vercel Pro<br/>runs the app"]
  GH["GitHub<br/>private repository"] -->|"deploys main"| V
  U -->|"2. Continue with Google"| G["Google sign-in"]
  G -->|"3. callback"| S["Supabase Pro<br/>accounts, database, files"]
  S -->|"4. back to app-host"| V
  V --> S
  V --> R["Resend<br/>email from your domain"]
  V --> Z["Zoom<br/>attendance"]
```

### 1.3 Order of work

Follow the steps in this order. Each one needs something from an earlier one.

| Step | What | Needs | Section |
|---|---|---|---|
| 1 | Owner mailbox and accounts | Nothing | 3 |
| 2 | GitHub: SMATech's private repository | Step 1 | 4 |
| 3 | Domain and Cloudflare | Step 1 | 5 |
| 4 | Supabase Pro: new project and database | Step 1 | 6 |
| 5 | Google sign-in | Steps 3 and 4, and a privacy policy page | 7 |
| 6 | Connect Google to Supabase | Steps 4 and 5 | 8 |
| 7 | Resend email | Step 3 | 9 |
| 8 | Vercel Pro: settings, deploy, domain | Steps 2 to 7 | 10 |
| 9 | First administrator and tests | Step 8 | 11 |
| 10 | Zoom attendance | Step 8, and a paid Zoom account | 12 |
| 11 | Launch, then retire the temporary site | Steps 9 and 10 | 13 |

## 2. What to buy

Prices were checked on 16 December 2026 and are in US dollars before tax. Confirm each on the provider's pricing page before paying.

| Service | Plan | Price | Why it is needed |
|---|---|---|---|
| Vercel | Pro | $20 a month, including one developer seat and $20 of usage. Each further developer is $20 a month; view-only members are free | The free plan is for non-commercial use and allows only daily jobs |
| Supabase | Pro | $25 a month for the organization, including $10 of compute (one small project). A second project adds about $10 a month | Daily backups, and the project is never paused for inactivity |
| Resend | Free, or Pro at $20 a month | Free: 100 emails a day and 3,000 a month. Pro: 50,000 a month, no daily limit | One assignment for a 40-student course is 40 emails. Choose Pro before running two or more courses |
| Zoom | Pro or higher, on the hosting account | See zoom.us/pricing | Attendance reports are not available on the free plan |
| Cloudflare DNS | Free | $0 | Enough for this setup |
| Domain | Yearly fee | Varies by name | Only if SMATech does not already own it |
| Google sign-in | Free | $0 | |
| GitHub | Free | $0 | Private repositories are included |

Expected total without Zoom and the domain: about **$45 a month** with Resend Free, or **$65 a month** with Resend Pro, for one developer.

## 3. Step 1: Owner mailbox and accounts

Every service must belong to SMATech, not to a developer. Changing owners later is slow, and some settings do not move.

1. Choose `<owner-email>`. A role mailbox such as `it@` is better than a person's mailbox. If SMATech uses Google Workspace, create it at **admin.google.com → Directory → Users → Add new user**. Otherwise use any SMATech mailbox and create a Google account for it at accounts.google.com, choosing **Use your existing email**.
2. Sign in to that Google account, open **myaccount.google.com → Security**, and turn on **2-Step Verification**.
3. Open a password manager shared by the people responsible, and create one entry for each service in section 2.
4. Use a separate browser profile for this work, signed in only as `<owner-email>`. This prevents creating something under a personal account by mistake.

**Done when:** you can sign in to `<owner-email>` with two-step verification.

## 4. Step 2: GitHub

### 4.1 Create the organization

1. Go to **github.com**, sign up with `<owner-email>`, and turn on two-factor authentication under **Settings → Password and authentication**.
2. Top right **+ → New organization → Free**. Name it `<github-org>`, with `<owner-email>` as the contact.

### 4.2 Move the repository

1. Sign in as the current owner of `SMA-LMS`. Open the repository → **Settings → General**, and scroll to **Danger Zone**.
2. Click **Transfer** (Transfer ownership), choose `<github-org>`, type the repository name and confirm. The person doing this must be allowed to create repositories in the organization.
3. Open the repository in its new place. Check that the code and history are there.

If SMATech prefers to keep the repository where it is, skip this part and continue with 4.3.

### 4.3 Make it private

1. Repository → **Settings → General → Danger Zone → Change repository visibility → Change to private**, and confirm.
2. Open the repository address in a private browser window. GitHub should show "Page not found".

### 4.4 Protect the main branch and invite developers

1. **Settings → Collaborators and teams → Add people.** Give developers **Write**.
2. **Settings → Rules → Rulesets → New branch ruleset.** Target the default branch, turn on **Require a pull request before merging** and **Block force pushes**, and save. GitHub may ask for a paid plan to enforce rules on private repositories; if so, agree on the rule within the team instead.

Every change that reaches `main` is deployed to the live site, so nothing should be pushed there untested.

### 4.5 Check that no secrets are in the code

1. `.env.local` and other `.env` files must not appear in the repository. Only `.env.example` belongs there, and every secret in it must be empty.
2. **Settings → Advanced Security:** turn on **Secret scanning** and **Push protection** if offered.
3. Create new keys for production in the steps below. Do not reuse any key from development or testing.

### 4.6 Change the attendance job to hourly

On the free Vercel plan the Zoom attendance job runs once a day. On Pro it should run every hour.

1. In the repository, open `vercel.json` and click the pencil icon.
2. Change the schedule of `/api/cron/attendance` from `30 19 * * *` to `15 * * * *`. The file should read:

```
{
  "crons": [
    { "path": "/api/cron/daily", "schedule": "0 12 * * *" },
    { "path": "/api/cron/attendance", "schedule": "15 * * * *" }
  ]
}
```

3. **Commit changes.** From this moment the free test project can no longer deploy new versions, because the free plan rejects hourly jobs. Its current version keeps running.

**Done when:** the repository is private, in SMATech's hands, and `vercel.json` is hourly.

## 5. Step 3: Domain and Cloudflare

### 5.1 Get the domain

- **SMATech already owns it:** find where it was bought and confirm that someone at SMATech can sign in there.
- **It must be bought:** create a Cloudflare account with `<owner-email>`, then use **Domain Registration → Register Domains**. Buy it for at least two years, with auto-renew on. It will already use Cloudflare DNS, so skip 5.2.

### 5.2 Put its DNS on Cloudflare

Skip this if the domain is already on Cloudflare. If SMATech prefers its current DNS provider, stay there and add the same records in that provider's DNS screen.

1. Sign in at **dash.cloudflare.com** with `<owner-email>` and turn on two-factor authentication under **My Profile → Authentication**.
2. **Add a domain**, type `<domain>`, and choose the **Free** plan.
3. Cloudflare scans and lists the existing records. **Compare them with the current provider, line by line.** Every website (A, AAAA, CNAME) and email (MX, TXT) record must be in the list. Add any that are missing. A missing MX record stops SMATech's email.
4. Cloudflare shows two nameservers. At the registrar, open the domain's **Nameservers** setting and replace the old ones with these two.
5. Wait for the email saying the domain is **Active**. This can take from minutes to a day.
6. Check that SMATech's website opens and that its email still arrives.

### 5.3 Records that will be added

Do not add these yet. Each is added in the step shown, with the exact value the service displays.

| For | Step | Type | Name | Proxy |
|---|---|---|---|---|
| The portal address | 8 (section 10.5) | CNAME | `<sub>` | **DNS only** (grey cloud) |
| Email sending | 7 (section 9.2) | The records Resend lists: usually TXT, MX or CNAME | Usually `send…` and `resend._domainkey…` | **DNS only** |
| Email policy | 7 (section 9.2) | TXT | `_dmarc…` | Not applicable |
| Domain ownership for Google | 5 (section 7.2) | TXT | `@` | Not applicable |

Three rules for every record:

1. In **Name**, enter only the part before the domain: `learn`, not `learn.smatech.com`.
2. If an orange cloud appears, click it so it turns grey. With the orange cloud, Vercel may not be able to confirm the domain or create its HTTPS certificate.
3. Do not change or delete existing records. In particular, leave the domain's own MX records and its existing SPF record (`v=spf1 …`) alone.

**Done when:** the domain is Active in Cloudflare, and the existing website and email still work.

## 6. Step 4: Supabase Pro

Production uses a **new** Supabase project, so that test people, courses and grades are left behind. Appendix A covers upgrading the test project instead.

### 6.1 Organization and plan

1. Go to **supabase.com**, sign up with `<owner-email>`, and turn on multi-factor authentication under **Account → Security**.
2. **New organization.** Name: `SMATech`. Plan: **Pro**. Enter the payment card.
3. **Organization settings → Billing → Cost Control:** keep the **Spend cap** on.
4. **Organization settings → Team → Invite:** add developers as **Developer**. Keep **Owner** for SMATech.

### 6.2 Create the project

1. **New project** in the SMATech organization.
2. **Name:** `smelearn-prod`.
3. **Database password:** click **Generate a password** and save it in the password manager. The app does not use it, but it is needed for recovery.
4. **Region:** the one closest to most students, for example **South Asia (Mumbai)** for India. It cannot be changed later.
5. Click **Create new project** and wait until it is ready.

### 6.3 Create the database

1. In the repository, open `supabase/setup-new-project.sql` and copy the whole file (the **Copy raw file** icon).
2. In Supabase, open **SQL Editor → New query**, paste, and click **Run**. If Supabase warns about destructive operations, continue; the project is empty.
3. Expect **Success. No rows returned**. The file runs as one transaction: if it fails, nothing is changed, so send the error to a developer rather than running parts of it.
4. Check the result:
   - **Table Editor:** tables such as `profiles`, `courses` and `assignments` exist, and `domains` has four rows.
   - **Storage:** three buckets, `submissions`, `course-files` and `exports`. None is marked **Public**.

Do not run `apply-to-existing-project.sql` here. It is for the old development project only.

### 6.4 Copy the keys

Open **Project Settings → API Keys** (the Project URL is under **Data API**). Save these in the password manager:

| Value | Looks like | Secret? |
|---|---|---|
| Project URL | `https://<prod-ref>.supabase.co` | No |
| Publishable key | `sb_publishable_…` | No |
| Secret key | `sb_secret_…` | **Yes.** It bypasses every access rule |

### 6.5 Backups

1. **Database → Backups:** confirm that daily backups are on. Pro keeps 7 days.
2. Database backups do not include uploaded files. Students' files remain in Storage, but a file that is deleted cannot be restored from a database backup.

**Done when:** the tables and three private buckets exist, and the three values are saved.

## 7. Step 5: Google sign-in

Google sign-in is free. A new Google Cloud project is created for production, owned by SMATech.

### 7.1 What must exist first

Google requires a public home page and a privacy policy before an app can be opened to everyone. Both must be readable without signing in, and should be on `<domain>`.

| Page | Suggested address | Content |
|---|---|---|
| Home page | `https://<domain>` | SMATech's website, with a sentence about the SMELearn course portal and a link to the privacy policy |
| Privacy policy | `https://<domain>/privacy` | What SMELearn stores (name, email, phone if given, coursework, grades, attendance), why, for how long, who can see it, and how to ask for deletion. SMATech should approve the wording |

SMELearn does not include a privacy policy page today. Publish one on SMATech's website, or ask for a public page to be added to the app, before 7.3.

### 7.2 Create the project and confirm the domain

1. Go to **console.cloud.google.com**, signed in as `<owner-email>`, and accept the terms.
2. Top bar → project picker → **New project**. Name: `SMELearn`. Choose SMATech's organization if one is offered. Create it, then select it in the picker.
3. In a new tab, open **search.google.com/search-console → Add property → Domain**, type `<domain>`, and copy the TXT value shown.
4. In Cloudflare, **DNS → Records → Add record**: type **TXT**, name `@`, and the copied value. Save, then click **Verify** in Search Console.

### 7.3 Branding and audience

1. In Google Cloud, search for **Google Auth Platform** and open it. Click **Get started** if shown.
2. **App information:** app name `SMELearn`; user support email `<owner-email>`.
3. **Audience:** **External**. Students use personal Gmail accounts.
4. **Contact information:** `<owner-email>`. Accept the policy and click **Create**.
5. Open **Branding** and fill in:
   - **Application home page:** `https://<domain>`
   - **Application privacy policy link:** `https://<domain>/privacy`
   - **Authorized domains:** `<domain>`. Also add `<prod-ref>.supabase.co` if Google has not added it after 7.4.
   - **Developer contact:** `<owner-email>`
   - **Logo:** optional. It triggers a brand review by Google, so leave it out at first and add it later.
6. Click **Save**.
7. Open **Data Access → Add or remove scopes** and select only `openid`, `…/auth/userinfo.email` and `…/auth/userinfo.profile`. Save. These are basic scopes and need no security review.

### 7.4 Create the sign-in client

1. **Clients → Create client.** Application type: **Web application**. Name: `SMELearn production`.
2. **Authorized JavaScript origins → Add URI:** `https://<app-host>`
3. **Authorized redirect URIs → Add URI:** `https://<prod-ref>.supabase.co/auth/v1/callback`
4. Click **Create**. Copy the **Client ID** and **Client secret** into the password manager at once; the secret may not be shown again.

The redirect goes to Supabase, not to `<app-host>`. This is the most common mistake in the whole setup.

### 7.5 Open it to everyone

1. **Audience → Publishing status → Publish app → Confirm.** The status changes to **In production**.
2. If the button is grey, the message below it names the page to finish, normally **Branding**.
3. If Google asks for brand verification, start it under **Verification Center**. Meanwhile, or if publishing must wait, add people by email under **Audience → Test users** (at most 100).

**Done when:** the client ID and secret are saved, and the status is **In production**.

## 8. Step 6: Connect Google to Supabase

1. In `smelearn-prod`, open **Authentication → Sign In / Providers → Google**. Turn it on, paste the Client ID and Client secret, and **Save**.
2. On the same Google panel, confirm the **Callback URL** is the one entered in 7.4.
3. Open **Authentication → URL Configuration**:
   - **Site URL:** `https://<app-host>`, then **Save changes**. The default is `http://localhost:3000`; if it is left, sign-in ends on an error page at localhost.
   - **Redirect URLs → Add URL:** `https://<app-host>/auth/callback`
4. Do not add localhost to the production project.
5. The **Email** provider stays on until the automated test in 11.3 has run, and is then turned off.

**Done when:** Google is enabled, and both addresses show `<app-host>`.

## 9. Step 7: Resend email

SMELearn sends invitations, approvals, new assignments and grades through Resend. Until a domain is verified, Resend delivers only to the Resend account owner's own address, so a test sent to yourself does not prove that others receive email.

### 9.1 Account and plan

1. Go to **resend.com** and sign up with `<owner-email>`.
2. **Settings → Billing:** choose **Pro** if a day may exceed 100 emails. Otherwise start on Free and upgrade later; nothing else changes.

### 9.2 Verify the sending domain

1. **Domains → Add Domain.** Enter `<app-host>`. Sending from the subdomain keeps it separate from SMATech's normal email. Choose the region closest to the users.
2. Resend lists the DNS records. Either click **Sign in to Cloudflare**, if offered, to have them added automatically, or add each one by hand in **Cloudflare → DNS → Records → Add record**:
   - Use the copy icons for **Type**, **Name** and **Content**. Do not retype, shorten or add quotes.
   - For an **MX** record, also copy the **Priority**.
   - Set any cloud to grey (**DNS only**).
3. Add the policy record: type **TXT**, name `_dmarc.<sub>`, content `v=DMARC1; p=none; rua=mailto:<owner-email>`.
4. In Resend, click **Verify DNS Records**. Wait until the domain shows **Verified**. It usually takes minutes, and can take up to 72 hours.

### 9.3 Create the key

1. **API Keys → Create API Key.** Name: `smelearn-prod`. Permission: **Sending access**. Domain: `<app-host>`.
2. Copy the key into the password manager. Resend shows it once.

**Done when:** the domain is **Verified**, and the key is saved.

## 10. Step 8: Vercel Pro

### 10.1 Team and plan

1. Go to **vercel.com**, choose **Continue with GitHub**, and use SMATech's GitHub account.
2. Top left → team menu → **Create Team**. Name: `SMATech`. Plan: **Pro**. Enter the payment card.
3. **Settings → Billing → Spend Management:** set a monthly amount, for example $50, and turn on notifications.
4. **Settings → Members:** invite the developers. With a private repository, each person whose commits are deployed needs a paid developer seat. People who only look can be free viewers. Turn **Automatically add private repository committers as Developers** off, so that no seat is bought without approval.
5. Turn on two-factor authentication in the account settings.

### 10.2 Prepare the settings

Generate a new scheduled-job secret in Terminal:

```
openssl rand -hex 32
```

In a plain text editor, fill in the block below. Do not save it in the project folder, and delete it when 10.3 is finished.

```
NEXT_PUBLIC_SUPABASE_URL=https://<prod-ref>.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=<publishable key>
SUPABASE_SERVICE_ROLE_KEY=<secret key>
NEXT_PUBLIC_SITE_URL=https://<app-host>
RESEND_API_KEY=<Resend key>
EMAIL_FROM=SMELearn <noreply@<app-host>>
CRON_SECRET=<the generated value>
```

| Setting | What it does | If it is wrong |
|---|---|---|
| `NEXT_PUBLIC_SUPABASE_URL` | Which database to use | The site shows demonstration data, or the wrong data |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Public key for the browser | Sign-in fails |
| `SUPABASE_SERVICE_ROLE_KEY` | Server-only key for invitations and email | Invitations and email fail |
| `NEXT_PUBLIC_SITE_URL` | The address used in email links. No slash at the end | Email links open localhost |
| `RESEND_API_KEY` | Sends email | Email waits unsent |
| `EMAIL_FROM` | The sender. Must be on the verified domain | Resend refuses the email |
| `CRON_SECRET` | Lets only Vercel start the scheduled jobs | Jobs answer 401 |

Never add `SMELEARN_DATA` in production. It switches the site to demonstration data. The three `ZOOM_` settings are added in step 10.

### 10.3 Import and deploy

1. Confirm the team menu shows **SMATech · Pro**. **Add New → Project** (or **Import Project → Import**).
2. Find the repository and click **Import**. If it is missing, click **Adjust GitHub App Permissions** and allow it.
3. **Project name:** `smelearn`. **Application preset:** Next.js. **Root directory:** `./`. Leave the build settings alone.
4. Open **Environment Variables**. Click in the first **Key** box and paste the whole block. Check that **7** rows appear.
5. Set **Environments** to **Production** only. Previews of unfinished work must not reach the production database.
6. Click **Create Project**. If **Optional Integrations** suggests Supabase, do not add it; the settings already connect the existing project.
7. Click **Deploy** and wait for **Deployed to Production**.
8. Click **Visit**. The SMELearn sign-in page should appear, without a "Demo data" bar. Do not sign in at the `.vercel.app` address.
9. Delete the text block from 10.2.

### 10.4 Project settings to check

1. **Settings → Functions → Function Region:** choose the region closest to the Supabase region, for example **Mumbai (bom1)**. This makes pages faster.
2. **Settings → General → Data Preferences:** turn off **Improve models with this project's data**.
3. **Settings → Build and Deployment → Node.js Version:** 22.x.

### 10.5 Connect the domain

1. In the project's main menu (not inside Settings), open **Domains → Add Existing**. Enter `<app-host>`, choose **Production**, and add it. Do not click **Buy** or **Upgrade**.
2. The domain shows **Invalid Configuration**. This is normal until the DNS record exists. Click that label to open **DNS Records**. Ignore the **Vercel DNS** tab.
3. In **Cloudflare → DNS → Records → Add record**:

| Field | Enter |
|---|---|
| Type | `CNAME` |
| Name | `<sub>` |
| Target | The value Vercel shows, ending in `.vercel-dns-….com`. Use the copy icon |
| Proxy status | Off, grey cloud (**DNS only**) |
| TTL | Auto |

4. Save. Back in Vercel, click the refresh icon until it shows **Valid Configuration**.
5. Open `https://<app-host>`. If the browser reports a security or connection error, wait: the HTTPS certificate can take some minutes after the domain is valid.

### 10.6 Redeploy after any change of settings

A changed or added environment variable has no effect until the next deployment. Open **Deployments**, click **⋯** on the newest one, choose **Redeploy**, and wait for **Ready**.

### 10.7 Scheduled jobs

1. **Settings → Cron Jobs:** two jobs are listed, `/api/cron/daily` (12:00 UTC) and `/api/cron/attendance` (every hour at minute 15).
2. Click **Run** on each, then open **Logs**. Both should answer **200**. A **401** means `CRON_SECRET` is missing or the site was not redeployed.

**Done when:** `https://<app-host>` shows the sign-in page, and both jobs answer 200.

## 11. Step 9: First administrator and tests

### 11.1 First administrator

1. Open `https://<app-host>` in a private window and sign in with Google as `<admin-email>`. Complete the short form. The account starts as a student.
2. In the repository, open `supabase/set-first-admin.sql` and copy it into **Supabase → SQL Editor**. Replace `<smatech-admin-email>` with `<admin-email>`, keeping the quotes, and click **Run**.
3. The result must list that person with the role `admin`. If it is empty, the address does not match the one used to sign in.
4. Reload the portal. The administrator menu appears.

### 11.2 Portal settings

Open **Settings** as the administrator:

1. The **Email** row says "Sending through Resend".
2. Under **Policies**, set how early students can join a class (10 minutes was used in testing) and the attendance percentage that counts as present (50% was used in testing).

### 11.3 Automated test (developer)

1. On a developer's computer, keep a copy of `.env.local`, then put the production Supabase URL and both keys in `.env.local`.
2. Run `npm run test:live`. Every check must pass. It creates accounts named `smelearn.test.…@example.com` and deletes them at the end.
3. Restore the original `.env.local`, so that daily development never touches production.
4. In Supabase, open **Authentication → Sign In / Providers → Email** and turn it **off**. Only Google sign-in remains.

### 11.4 Test with real people

Use separate Google accounts. `name+test@gmail.com` is the same Google account as `name@gmail.com` and does not work as a second person.

| # | Test | Expect | Result |
|---|---|---|---|
| 1 | Administrator invites an instructor whose address has nothing to do with the Resend account | Email arrives from `noreply@<app-host>`, not in spam; its button opens `<app-host>` | |
| 2 | Instructor signs in from the invitation and creates a course | Instructor view opens; the classes are listed | |
| 3 | Administrator invites a grader; the instructor adds the grader to the course | Grader sees the course | |
| 4 | A student signs in and requests a seat; the instructor approves | Student receives the approval email | |
| 5 | Instructor publishes an assignment; the student submits a file | Student receives the email; the file opens for the grader | |
| 6 | Grader grades; the instructor approves | Student receives the email and sees the grade | |
| 7 | Student tries to open another student's work | Refused | |
| 8 | Administrator exports a report and opens the Activity log | Both show the actions above | |

Then run the complete test plan in the *SMELearn Temporary Domain Test Guide*, section 9. Afterwards, delete the test people from **People** and have a developer remove the test course in the **SQL Editor**; the portal can close a course but not delete one.

**Done when:** every row passes.

## 12. Step 10: Zoom attendance

Attendance is read from Zoom after each class. Until this is set up, instructors mark attendance by hand.

### 12.1 Account

1. Use one SMATech Zoom account on a paid plan for all classes. Each instructor hosts from a user on that account.
2. Give each course one recurring meeting. Its link must contain the meeting number, such as `https://us06web.zoom.us/j/88120044171?pwd=…`. A personal link (`zoom.us/my/name`) cannot be matched.

### 12.2 Create the app

1. Sign in to **marketplace.zoom.us** as the Zoom account's owner or administrator.
2. **Develop → Build App → Server-to-Server OAuth App → Create.** Name: `SMELearn production`.
3. **App Credentials:** save the **Account ID**, **Client ID** and **Client Secret** in the password manager.
4. **Information:** fill in the description, company and contact `<owner-email>`.
5. **Scopes → Add Scopes:**
   - `meeting:read:list_past_instances:admin`
   - `meeting:read:list_past_participants:admin`
   - `report:read:list_meeting_participants:admin`, if it is listed
6. **Activation → Activate your app.**

### 12.3 Add the keys to Vercel

1. **Environment Variables → Add**, for **Production**: `ZOOM_ACCOUNT_ID`, `ZOOM_CLIENT_ID` and `ZOOM_CLIENT_SECRET`.
2. **Redeploy** (10.6). In the portal, **Settings** now shows Zoom as **Connected**.

### 12.4 Make matching reliable

For each course meeting on zoom.us, turn on **Require authentication to join**. Tell students to sign in to Zoom with the same email they use in the portal. Anyone who cannot be matched is listed under **In Zoom but not matched**, where the instructor can mark them.

### 12.5 Check it

1. Hold a short class with one student. Students can join from 10 minutes before the start.
2. Thirty minutes after it ends, open **Sessions → Attendance by class**, choose the class, and press **Sync from Zoom**.
3. The student shows **Present** with their minutes. A mark made by hand is never changed by a later sync.

**Done when:** a real class shows correct attendance.

## 13. Step 11: Launch

### 13.1 Before opening

1. Every line of the *SMELearn Original Domain Checklist* is ticked, including the flag at the top.
2. Test people and test courses are removed from production (11.4).
3. Staff are invited from **People**. They cannot sign up by themselves.
4. Real courses are created, with Zoom links.

### 13.2 Open

1. Send staff the address `https://<app-host>` first. One or two days later, send it to students.
2. For the first week, check each day: Vercel **Logs** for errors, Resend **Emails** for bounces, Supabase **Logs**, and the administrator overview for emails that did not send.

### 13.3 Retire the temporary site

After a week without problems:

1. **Test Vercel project:** remove the temporary domain under **Domains**, then delete the project under **Settings**.
2. **Cloudflare, temporary domain:** delete only the records added for SMELearn (the CNAME for the portal and the Resend records). Leave every other record.
3. **Resend, test account:** delete the test API key and the temporary domain.
4. **Google, test project:** delete the test sign-in client.
5. **Supabase, test project:** keep it for development, or delete it. Never point production at it.
6. **Zoom, test app:** deactivate it.

## 14. Running it afterwards

### 14.1 Releasing a change

1. Develop and test on a separate branch, then open a pull request and merge it into `main`.
2. If the change includes a new numbered file in `supabase/migrations`, run that file in the production **SQL Editor** **before** merging.
3. Vercel deploys `main` automatically. Check the site when it shows **Ready**.

### 14.2 Undoing a problem

| Problem | Action |
|---|---|
| A release broke the site | Vercel → **Deployments** → the last good one → **⋯ → Instant Rollback** (or **Promote to Production**) |
| Data was damaged | Supabase → **Database → Backups → Restore**. Everything since that backup is lost, so ask a developer first |
| A key was exposed | Create a new key at the provider, replace it in Vercel, redeploy, then delete the old key. Deleting the text where it appeared is not enough |

### 14.3 Regular tasks

| When | Task |
|---|---|
| Monthly | Check the Vercel, Supabase and Resend bills and usage |
| Every 3 months | Review who has access to each service; remove people who left |
| Yearly | Renew the domain; replace the Resend, Zoom and `CRON_SECRET` keys |

## 15. Troubleshooting

| What you see | Cause | Fix |
|---|---|---|
| After Google, the page is `localhost:3000` and cannot be reached | Supabase Site URL was not changed | Section 8, item 3 |
| `redirect_uri_mismatch` from Google | The redirect URI is not the Supabase callback | Section 7.4, item 3. No slash at the end |
| "Access blocked", or only some people can sign in | Google app is still in Testing | Section 7.5 |
| **Publish app** is grey | Branding is incomplete | Section 7.3, item 5 |
| Vercel says **Invalid Configuration** | The CNAME is missing, mistyped or orange-clouded | Section 10.5 |
| The domain is valid but the browser shows a security error | The certificate is still being created | Wait some minutes, then refresh the domain in Vercel. Confirm the cloud is grey |
| You receive email but others do not | The sending domain is not verified | Section 9.2 |
| "Invite saved, but the email didn't send" | Resend key missing, or `EMAIL_FROM` is on another domain | Sections 9.2 and 10.2. The invitation link can be copied meanwhile |
| Email links open localhost | `NEXT_PUBLIC_SITE_URL` missing, or not redeployed | Sections 10.2 and 10.6, then invite again |
| Email goes to spam | DMARC missing, or a new domain with little history | Section 9.2, item 3. Ask recipients to mark it as not spam |
| A "Demo data" bar appears | Supabase settings missing, or `SMELEARN_DATA` is set | Section 10.2, then redeploy |
| A new setting has no effect | Not redeployed | Section 10.6 |
| Deployment fails and mentions cron jobs | The project is on the free plan | Confirm it is in the Pro team |
| Deployment is blocked for a person's commit | That person has no developer seat in the team | Section 10.1, item 4 |
| A job answers 401 | `CRON_SECRET` missing, or not redeployed | Section 10.7 |
| "Zoom refused the app's keys" | A key is wrong, or the app is not activated | Section 12.2 |
| Zoom error 4711, or "does not contain scopes" | A scope is missing | Section 12.2, item 5, then activate again |
| "Zoom has no record of this class yet" | Report not ready, or a different meeting was used | Wait 30 minutes; check the course's Zoom link |
| Uploads fail with a storage error | The buckets are missing | Section 6.3 |

## 16. Record sheet

Fill this in as you go. Write only where each secret is stored, never the secret.

| Item | Value |
|---|---|
| `<domain>` | |
| `<app-host>` | |
| `<owner-email>` | |
| `<admin-email>` | |
| GitHub organization and repository | |
| Cloudflare account | |
| Supabase organization and project reference | |
| Supabase region | |
| Google Cloud project | |
| Google publishing status and date | |
| Resend domain, region and plan | |
| Vercel team and project | |
| Zoom account owner | |
| Password manager location | |
| Date of launch | |

## Appendix A: Upgrading the test project instead of creating a new one

This keeps all existing data and needs fewer steps, but test people, courses and grades must then be removed by hand, and the project stays in the region and account where it was created. Choose it only if the test data has become real data.

1. Transfer the project to the SMATech organization: **Project Settings → General → Transfer project**. Then confirm that the organization is on **Pro**.
2. Skip 6.2 and 6.3. Confirm that every file in `supabase/migrations` has been run.
3. Under **Project Settings → API Keys**, create a new secret key for production and delete the old one after the switch.
4. Continue from section 7. `<prod-ref>` is the existing reference.
5. Before launch, remove the test people from **People** and have a developer remove the test courses in the **SQL Editor**.

## Appendix B: Where each address appears

When `<app-host>` changes, these are the only places to update:

| Service | Setting |
|---|---|
| Vercel | **Domains**; `NEXT_PUBLIC_SITE_URL`; `EMAIL_FROM` if the email domain changes; then redeploy |
| Cloudflare | CNAME for the portal; Resend records |
| Supabase | Site URL; Redirect URLs |
| Google | Authorized JavaScript origins; Branding links and authorized domains |
| Resend | Verified domain |

The Google redirect URI changes only when the Supabase project changes. No source code contains the address.
