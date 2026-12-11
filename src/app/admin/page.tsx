import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { PageHeader, Shell, StatCard, StatusBadge } from "@/components/Shell";
import { formatDays, formatTime } from "@/lib/timezones";
import { timeAgo } from "@/components/Announcements";
import type { BatchWithTrack } from "@/lib/batch";

export const metadata = { title: "Admin" };

export default async function AdminHome() {
  const profile = await requireRole("admin");
  const supabase = await createClient();
  const [{ data: batches }, { data: enrollments }, { data: users }, { data: mentors }, { data: pending }, { data: risk }] = await Promise.all([
    supabase.from("batches").select("*, tracks(name)").order("start_date", { ascending: false }).returns<BatchWithTrack[]>(),
    supabase.from("enrollments").select("batch_id, status"),
    supabase.from("profiles").select("role, status"),
    supabase.from("mentor_activity").select("*").order("last_active", { ascending: false, nullsFirst: false }),
    supabase.from("enrollments").select("id, batch_id, created_at, batches(name), profiles!enrollments_student_id_fkey(name, email)").eq("status", "requested").order("created_at").limit(8)
      .returns<{ id: string; batch_id: string; created_at: string; batches: { name: string }; profiles: { name: string | null; email: string } }[]>(),
    supabase.from("attendance_summary").select("student_id").lt("percent", 75),
  ]);
  const count = (b: string, s: string) => (enrollments ?? []).filter((e) => e.batch_id === b && e.status === s).length;
  const pendingCount = (enrollments ?? []).filter((e) => e.status === "requested").length;
  const students = (users ?? []).filter((u) => u.role === "student" && u.status === "active").length;

  return (
    <Shell profile={profile}>
      <PageHeader
        title="Admin"
        subtitle="Batches, enrollments and mentor activity at a glance."
        actions={<><a href="/api/export?format=xlsx" className="btn-secondary">Export to Excel</a><Link href="/admin/batches/new" className="btn">New batch</Link></>}
      />

      <div className="mb-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Running / open batches" value={(batches ?? []).filter((b) => b.status === "running" || b.status === "open").length} hint={`${batches?.length ?? 0} in total`} />
        <StatCard label="Pending requests" value={pendingCount} tone={pendingCount ? "warn" : undefined} />
        <StatCard label="Active students" value={students} />
        <StatCard label="Below 75% attendance" value={risk?.length ?? 0} tone={risk?.length ? "warn" : "good"} />
      </div>

      <div className="mb-8 grid gap-6 lg:grid-cols-2">
        <section className="card">
          <h2 className="mb-3 font-medium">Waiting for approval</h2>
          {!pending?.length ? <p className="muted">No pending requests.</p> : (
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {pending.map((p) => (
                <li key={p.id}>
                  <Link href={`/batches/${p.batch_id}`} className="flex items-center justify-between gap-3 py-2.5 hover:text-brand-600">
                    <span className="min-w-0 truncate">{p.profiles?.name ?? p.profiles?.email} <span className="muted">→ {p.batches?.name}</span></span>
                    <span className="muted text-xs whitespace-nowrap">{timeAgo(p.created_at)}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>
        <section className="card overflow-x-auto">
          <h2 className="mb-3 font-medium">Mentor activity</h2>
          {!mentors?.length ? <p className="muted">No mentors yet. <Link href="/admin/users" className="link">Invite one</Link>.</p> : (
            <table className="table">
              <thead><tr><th>Mentor</th><th>Batches</th><th>Actions (7d)</th><th>Last active</th></tr></thead>
              <tbody>
                {mentors.map((m) => (
                  <tr key={m.mentor_id}>
                    <td>{m.name ?? m.email}</td>
                    <td>{m.batches}</td>
                    <td>{m.actions_7d}</td>
                    <td className="muted">{m.last_active ? timeAgo(m.last_active) : "never"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </section>
      </div>

      <section className="card overflow-x-auto">
        <div className="mb-3 flex items-center justify-between"><h2 className="font-medium">Batches</h2></div>
        <table className="table">
          <thead>
            <tr><th>Batch</th><th>Track</th><th>Schedule</th><th>Dates</th><th>Students</th><th>Requests</th><th>Status</th></tr>
          </thead>
          <tbody>
            {(batches ?? []).map((b) => (
              <tr key={b.id}>
                <td><Link href={`/batches/${b.id}`} className="link">{b.name}</Link></td>
                <td>{b.tracks?.name}</td>
                <td className="whitespace-nowrap">{formatDays(b.days)} {formatTime(b.start_time_ist)}</td>
                <td className="whitespace-nowrap">{b.start_date} → {b.end_date}</td>
                <td>{count(b.id, "approved")} / {b.capacity}</td>
                <td>{count(b.id, "requested") ? <span className="badge bg-amber-50 text-amber-800 ring-1 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300">{count(b.id, "requested")}</span> : ""}</td>
                <td><StatusBadge status={b.status} /></td>
              </tr>
            ))}
            {!batches?.length && <tr><td colSpan={7} className="muted">No batches yet.</td></tr>}
          </tbody>
        </table>
      </section>
    </Shell>
  );
}
