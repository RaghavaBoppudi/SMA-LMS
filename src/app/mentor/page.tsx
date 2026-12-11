import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { EmptyState, PageHeader, Shell, StatCard, StatusBadge } from "@/components/Shell";
import { formatDays, formatTime } from "@/lib/timezones";
import { canJoin, describeSession, todayIST } from "@/lib/schedule";
import type { BatchWithTrack } from "@/lib/batch";

export const metadata = { title: "My batches" };

export default async function MentorHome() {
  const profile = await requireRole("mentor");
  const supabase = await createClient();
  const { data: links } = await supabase.from("batch_mentors").select("batch_id").eq("mentor_id", profile.id);
  const ids = (links ?? []).map((l) => l.batch_id as string);
  const none = ["00000000-0000-0000-0000-000000000000"];
  const inIds = ids.length ? ids : none;
  const today = todayIST();

  const [{ data: batches }, { data: enrollments }, { data: tonight }, { data: toGrade }, { data: risk }, { data: unconfirmed }] = await Promise.all([
    supabase.from("batches").select("*, tracks(name)").in("id", inIds).order("start_date", { ascending: false }).returns<BatchWithTrack[]>(),
    supabase.from("enrollments").select("batch_id, status").in("batch_id", inIds),
    supabase.from("sessions").select("id, batch_id, date, start_time_ist, duration_min, zoom_link, status").in("batch_id", inIds).eq("date", today).neq("status", "cancelled"),
    supabase.from("submissions").select("id, assignments!inner(id, title, batch_id)").in("assignments.batch_id", inIds).is("graded_at", null)
      .returns<{ id: string; assignments: { id: string; title: string; batch_id: string } }[]>(),
    supabase.from("attendance_summary").select("batch_id, student_id, percent").in("batch_id", inIds).lt("percent", 75),
    supabase.from("sessions").select("id, batch_id, date, start_time_ist").in("batch_id", inIds).lt("date", today).eq("status", "scheduled").order("date", { ascending: false }).limit(5),
  ]);
  const { data: riskNames } = risk?.length ? await supabase.from("profiles").select("id, name, email").in("id", risk.map((r) => r.student_id)) : { data: [] };
  const count = (b: string, s: string) => (enrollments ?? []).filter((e) => e.batch_id === b && e.status === s).length;
  const pendingReq = (enrollments ?? []).filter((e) => e.status === "requested").length;
  const byAssignment = new Map<string, { title: string; batch_id: string; n: number }>();
  for (const s of toGrade ?? []) {
    const cur = byAssignment.get(s.assignments.id) ?? { title: s.assignments.title, batch_id: s.assignments.batch_id, n: 0 };
    cur.n++;
    byAssignment.set(s.assignments.id, cur);
  }
  const batchOf = (id: string) => batches?.find((b) => b.id === id);

  return (
    <Shell profile={profile}>
      <PageHeader title={`Welcome back, ${profile.name?.split(" ")[0] ?? ""}`} subtitle="Tonight's sessions, work to review and students who need attention." actions={<Link href="/admin/batches/new" className="btn">New batch</Link>} />

      <div className="mb-8 grid gap-4 sm:grid-cols-4">
        <StatCard label="Active batches" value={(batches ?? []).filter((b) => b.status !== "closed").length} />
        <StatCard label="Join requests" value={pendingReq} tone={pendingReq ? "warn" : undefined} />
        <StatCard label="To grade" value={toGrade?.length ?? 0} tone={toGrade?.length ? "warn" : undefined} />
        <StatCard label="Below 75%" value={risk?.length ?? 0} tone={risk?.length ? "warn" : "good"} />
      </div>

      <div className="mb-10 grid gap-6 lg:grid-cols-3">
        <section className="card">
          <h2 className="mb-3 font-medium">Tonight</h2>
          {!tonight?.length ? <p className="muted">No sessions today.</p> : (
            <ul className="space-y-3">
              {tonight.map((s) => {
                const b = batchOf(s.batch_id)!;
                const link = s.zoom_link ?? b?.zoom_link;
                return (
                  <li key={s.id} className="rounded-xl bg-zinc-50 p-3 dark:bg-zinc-800/50">
                    <p className="font-medium">{b?.name}</p>
                    <p className="muted">{describeSession(s)}</p>
                    <div className="mt-2 flex gap-2">
                      {link && canJoin(s, b.duration_min) && <a href={link} target="_blank" rel="noopener noreferrer" className="btn py-1.5">Start Zoom</a>}
                      <Link href={`/batches/${s.batch_id}/sessions/${s.id}`} className="btn-secondary py-1.5">Attendance</Link>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
          {!!unconfirmed?.length && (
            <div className="mt-4 border-t border-zinc-100 pt-3 dark:border-zinc-800">
              <p className="mb-2 text-sm font-medium text-amber-700 dark:text-amber-400">Attendance not confirmed</p>
              <ul className="space-y-1 text-sm">
                {unconfirmed.map((s) => (
                  <li key={s.id}><Link href={`/batches/${s.batch_id}/sessions/${s.id}`} className="link">{describeSession(s)}</Link> <span className="muted">· {batchOf(s.batch_id)?.name}</span></li>
                ))}
              </ul>
            </div>
          )}
        </section>

        <section className="card">
          <h2 className="mb-3 font-medium">Submissions to review</h2>
          {byAssignment.size === 0 ? <p className="muted">Nothing waiting. 🎉</p> : (
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {[...byAssignment.entries()].map(([aid, v]) => (
                <li key={aid}>
                  <Link href={`/batches/${v.batch_id}/assignments/${aid}?filter=todo`} className="flex items-center justify-between gap-2 py-2.5 hover:text-brand-600">
                    <span className="min-w-0 truncate">{v.title}</span>
                    <span className="badge bg-amber-50 text-amber-800 ring-1 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300">{v.n}</span>
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="card">
          <h2 className="mb-3 font-medium">Students at risk</h2>
          {!risk?.length ? <p className="muted">Everyone is at 75% or above.</p> : (
            <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
              {risk.sort((a, b) => Number(a.percent) - Number(b.percent)).map((r) => {
                const p = riskNames?.find((x) => x.id === r.student_id);
                return (
                  <li key={`${r.batch_id}-${r.student_id}`}>
                    <Link href={`/batches/${r.batch_id}/attendance`} className="flex items-center justify-between gap-2 py-2.5 hover:text-brand-600">
                      <span className="min-w-0 truncate">{p?.name ?? p?.email}</span>
                      <span className="text-sm font-medium text-red-600 dark:text-red-400">{r.percent}%</span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>

      <h2 className="mb-3 text-lg font-medium">My batches</h2>
      {!batches?.length ? (
        <EmptyState title="You're not assigned to any batch yet">Ask the admin to add you, or create one for your track.</EmptyState>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {batches.map((b) => (
            <Link key={b.id} href={`/batches/${b.id}`} className="card block">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="eyebrow">{b.tracks?.name}</p>
                  <h3 className="mt-1 font-medium">{b.name}</h3>
                </div>
                <StatusBadge status={b.status} />
              </div>
              <p className="muted mt-1">{formatDays(b.days)} · {formatTime(b.start_time_ist)} IST</p>
              <p className="muted">{b.start_date} → {b.end_date}</p>
              <div className="mt-4 flex items-center gap-2 text-sm">
                <span>{count(b.id, "approved")} / {b.capacity} students</span>
                {count(b.id, "requested") > 0 && <span className="badge bg-amber-50 text-amber-800 ring-1 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300">{count(b.id, "requested")} waiting</span>}
              </div>
            </Link>
          ))}
        </div>
      )}
    </Shell>
  );
}
