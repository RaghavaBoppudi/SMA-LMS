import Link from "next/link";
import { notFound } from "next/navigation";
import { Shell, StatCard, StatusBadge } from "@/components/Shell";
import { BatchHeader } from "@/components/BatchHeader";
import { loadBatch } from "@/lib/batch";
import { describeSession } from "@/lib/schedule";
import { fmtDue } from "@/lib/rubric";
import { batchStudentStats, LOW_ATTENDANCE, pctClass } from "@/lib/stats";
import type { Profile } from "@/lib/types";

type Sess = { id: string; date: string; start_time_ist: string; topic: string | null; status: string };
type Att = { session_id: string; status: string; minutes: number; confirmed_at: string | null };
type Asg = { id: string; title: string; due_at: string | null; max_marks: number; is_capstone: boolean };
type Sub = { assignment_id: string; submitted_at: string; is_late: boolean; marks: number | null; repo_url: string };

export default async function StudentDetailPage({ params }: { params: Promise<{ id: string; sid: string }> }) {
  const { id, sid } = await params;
  const { profile, supabase, batch, manages } = await loadBatch(id);
  if (!manages) notFound();

  const [{ data: enrollment }, { data: student }, { data: sessions }, { data: assignments }] = await Promise.all([
    supabase.from("enrollments").select("status, created_at, decided_at").eq("batch_id", id).eq("student_id", sid).maybeSingle(),
    supabase.from("profiles").select("*").eq("id", sid).maybeSingle<Profile>(),
    supabase.from("sessions").select("id, date, start_time_ist, topic, status").eq("batch_id", id).eq("status", "held").order("date", { ascending: false }).returns<Sess[]>(),
    supabase.from("assignments").select("id, title, due_at, max_marks, is_capstone").eq("batch_id", id).eq("published", true).order("due_at", { ascending: true, nullsFirst: false }).returns<Asg[]>(),
  ]);
  if (!student || !enrollment) notFound();

  const [{ data: att }, { data: subs }, { stats }] = await Promise.all([
    supabase.from("attendance").select("session_id, status, minutes, confirmed_at").eq("student_id", sid).in("session_id", (sessions ?? []).map((s) => s.id)).returns<Att[]>(),
    supabase.from("submissions").select("assignment_id, submitted_at, is_late, marks, repo_url").eq("student_id", sid).in("assignment_id", (assignments ?? []).map((a) => a.id)).returns<Sub[]>(),
    batchStudentStats(supabase, id),
  ]);
  const st = stats.get(sid);
  const attBy = new Map((att ?? []).map((a) => [a.session_id, a]));
  const subBy = new Map((subs ?? []).map((s) => [s.assignment_id, s]));
  const initials = (student.name ?? student.email).split(/\s+/).map((w) => w[0]).slice(0, 2).join("").toUpperCase();

  return (
    <Shell profile={profile}>
      <BatchHeader batch={batch} active="overview" />
      <Link href={`/batches/${id}`} className="link text-sm">← Back to roster</Link>

      <div className="card mt-3 mb-6 flex flex-wrap items-center gap-4">
        <div className="flex size-14 items-center justify-center rounded-full bg-brand-600 text-lg font-semibold text-white">{initials}</div>
        <div className="min-w-0 flex-1">
          <div className="flex items-center gap-2">
            <h2 className="text-xl font-semibold">{student.name ?? student.email}</h2>
            <StatusBadge status={enrollment.status} />
          </div>
          <p className="muted text-sm">
            {student.email}{student.phone ? ` · ${student.phone}` : ""}{student.time_zone ? ` · ${student.time_zone.replace("_", " ")}` : ""}
          </p>
          <p className="muted text-sm">Joined the batch {new Date(enrollment.decided_at ?? enrollment.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short", year: "numeric" })}</p>
        </div>
        <div className="flex gap-2">
          {student.github_profile && <a href={student.github_profile} target="_blank" rel="noopener noreferrer" className="btn-secondary">GitHub ↗</a>}
          {student.repo_url && <a href={student.repo_url} target="_blank" rel="noopener noreferrer" className="btn-secondary">Course repo ↗</a>}
        </div>
      </div>

      <div className="mb-6 grid gap-4 sm:grid-cols-4">
        <StatCard label="Attendance" value={<span className={pctClass(st?.percent ?? null)}>{st?.percent != null ? `${st.percent}%` : "—"}</span>}
          hint={st ? `${st.present} present · ${st.partial} partial · ${st.absent} absent` : undefined}
          tone={st?.percent != null && st.percent < LOW_ATTENDANCE ? "warn" : undefined} />
        <StatCard label="Submitted" value={`${st?.submitted ?? 0} / ${assignments?.length ?? 0}`} hint={st?.late ? `${st.late} late` : "None late"} />
        <StatCard label="Graded" value={st?.graded ?? 0} />
        <StatCard label="Average score" value={st?.avgPct != null ? `${st.avgPct}%` : "—"} />
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        <section className="card overflow-x-auto">
          <h2 className="mb-3 font-medium">Assignments</h2>
          {assignments?.length ? (
            <table className="table">
              <thead><tr><th>Assignment</th><th>Submitted</th><th>Score</th></tr></thead>
              <tbody>
                {assignments.map((a) => {
                  const s = subBy.get(a.id);
                  const overdue = !s && a.due_at && new Date(a.due_at) < new Date();
                  return (
                    <tr key={a.id}>
                      <td>
                        <Link href={`/batches/${id}/assignments/${a.id}`} className="link">{a.title}</Link>
                        {a.is_capstone && <span className="ml-2 badge bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300">capstone</span>}
                        <p className="muted text-xs">{a.due_at ? `Due ${fmtDue(a.due_at)}` : "No due date"}</p>
                      </td>
                      <td>
                        {s ? (
                          <>
                            <a href={s.repo_url} target="_blank" rel="noopener noreferrer" className="link">{new Date(s.submitted_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</a>
                            {s.is_late && <span className="ml-1 badge bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">late</span>}
                          </>
                        ) : overdue ? <span className="text-red-600 dark:text-red-400">Missing</span> : <span className="text-zinc-400">Not yet</span>}
                      </td>
                      <td>{s?.marks != null ? `${s.marks} / ${a.max_marks}` : s ? <span className="muted">To grade</span> : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : <p className="muted">No published assignments yet.</p>}
        </section>

        <section className="card overflow-x-auto">
          <h2 className="mb-3 font-medium">Attendance by session</h2>
          {sessions?.length ? (
            <table className="table">
              <thead><tr><th>Session</th><th>Status</th><th>Minutes</th></tr></thead>
              <tbody>
                {sessions.map((s) => {
                  const a = attBy.get(s.id);
                  return (
                    <tr key={s.id}>
                      <td>{describeSession(s)}{s.topic && <p className="muted text-xs">{s.topic}</p>}</td>
                      <td>{a?.confirmed_at ? <StatusBadge status={a.status} /> : <span className="muted">Not confirmed</span>}</td>
                      <td className="muted">{a ? a.minutes : "—"}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : <p className="muted">No sessions held yet.</p>}
        </section>
      </div>
    </Shell>
  );
}
