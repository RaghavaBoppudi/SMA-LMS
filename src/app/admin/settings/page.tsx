import { requireRole } from "@/lib/auth";
import { Flash, PageHeader, Shell } from "@/components/Shell";
import { driveClientConfigured, getDriveState, googleRedirectUri } from "@/lib/drive";
import { zoomConfigured } from "@/lib/zoom";
import { emailConfigured } from "@/lib/email";
import { EXPORTS } from "@/lib/export";
import { disconnectDriveAction } from "./actions";

export const metadata = { title: "Settings" };

function Status({ ok, label }: { ok: boolean; label?: string }) {
  return (
    <span className={`badge ${ok ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300" : "bg-zinc-100 text-zinc-600 dark:bg-zinc-800 dark:text-zinc-400"}`}>
      <span className={`mr-1.5 inline-block size-1.5 rounded-full ${ok ? "bg-emerald-500" : "bg-zinc-400"}`} />
      {label ?? (ok ? "Connected" : "Not connected")}
    </span>
  );
}

export default async function SettingsPage({ searchParams }: { searchParams: Promise<{ error?: string; notice?: string }> }) {
  const sp = await searchParams;
  const profile = await requireRole("admin");
  const drive = await getDriveState();
  const site = process.env.NEXT_PUBLIC_SITE_URL ?? "http://localhost:3000";

  return (
    <Shell profile={profile}>
      <Flash error={sp.error} notice={sp.notice} />
      <PageHeader title="Settings" subtitle="Connections to Google Drive, Zoom and email, and data export." />

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card space-y-3">
          <div className="flex items-center justify-between"><h2 className="font-medium">Google Drive</h2><Status ok={Boolean(drive)} /></div>
          {drive ? (
            <>
              <p className="muted">Connected as <strong>{drive.email ?? "Google account"}</strong>. Each batch gets a folder (Notes, Recordings, Assignments) inside “SMATech LMS”, shared automatically with approved students.</p>
              <div className="flex gap-2">
                <a href="/api/google/connect" className="btn-secondary">Reconnect</a>
                <form action={disconnectDriveAction}><button className="btn-danger" data-confirm="Disconnect Google Drive? Uploads and auto-sharing stop until you reconnect.">Disconnect</button></form>
              </div>
            </>
          ) : driveClientConfigured() ? (
            <>
              <p className="muted">Sign in once with the SMATech Google account that holds the notes. The portal can only touch files and folders it creates.</p>
              <a href="/api/google/connect" className="btn">Connect Google Drive</a>
            </>
          ) : (
            <p className="muted">Needs <code>GOOGLE_CLIENT_ID</code> and <code>GOOGLE_CLIENT_SECRET</code> from the SMATech Google Cloud project. Redirect URI to register: <code className="break-all">{googleRedirectUri()}</code></p>
          )}
        </section>

        <section className="card space-y-3">
          <div className="flex items-center justify-between"><h2 className="font-medium">Zoom attendance</h2><Status ok={zoomConfigured()} /></div>
          <p className="muted">
            {zoomConfigured()
              ? "Attendance fills itself after each meeting. Put each batch's recurring meeting ID in the batch settings."
              : "Needs the Server-to-Server OAuth app from SMATech's Zoom admin (ZOOM_ACCOUNT_ID, ZOOM_CLIENT_ID, ZOOM_CLIENT_SECRET, ZOOM_WEBHOOK_SECRET_TOKEN). Until then, mentors upload the participants CSV."}
          </p>
          <p className="muted">Webhook URL for Zoom (must be the public domain): <code className="break-all">{site}/api/zoom/webhook</code></p>
        </section>

        <section className="card space-y-3">
          <div className="flex items-center justify-between"><h2 className="font-medium">Email</h2><Status ok={emailConfigured()} label={emailConfigured() ? "Sending" : "Off (logged only)"} /></div>
          <p className="muted">Welcome, approvals, Zoom/time changes, new assignments, due-tomorrow, grades, announcements and low-attendance alerts. Each email is sent once per person.</p>
          {!emailConfigured() && <p className="muted">Needs <code>RESEND_API_KEY</code> and <code>EMAIL_FROM</code> (an address on the LMS domain).</p>}
        </section>

        <section className="card space-y-3">
          <h2 className="font-medium">Export</h2>
          <p className="muted">Everything in one Excel file (one sheet per table), or a single table as CSV.</p>
          <a href="/api/export?format=xlsx" className="btn">Download everything (.xlsx)</a>
          <div className="flex flex-wrap gap-2 pt-1">
            {Object.entries(EXPORTS).map(([k, v]) => (
              <a key={k} href={`/api/export?table=${k}&format=csv`} className="btn-ghost border border-zinc-200 dark:border-zinc-800">{v.label} CSV</a>
            ))}
          </div>
        </section>
      </div>
    </Shell>
  );
}
