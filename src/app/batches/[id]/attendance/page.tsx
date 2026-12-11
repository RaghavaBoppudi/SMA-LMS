import Link from "next/link";
import { createClient } from "@/lib/supabase/server";
import { Shell } from "@/components/Shell";
import { BatchHeader } from "@/components/BatchHeader";
import { approvedStudents, loadBatch } from "@/lib/batch";
import { describeSession } from "@/lib/schedule";

const LOW = 75;

type Summary = { student_id: string; sessions_counted: number; present: number; partial: number; absent: number; percent: number | null };

export default async function AttendancePage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ view?: string }> }) {
  const { id } = await params;
  const { view } = await searchParams;
  const { profile, supabase, batch, manages } = await loadBatch(id);
  const { data: summary } = await supabase.from("attendance_summary").select("*").eq("batch_id", id).returns<Summary[]>();
  const pct = (p: number | null) =>
    p === null ? <span className="muted">—</span> : <span className={p < LOW ? "font-medium text-red-600 dark:text-red-400" : ""}>{p}%</span>;

  if (!manages) {
    const me = (summary ?? []).find((s) => s.student_id === profile.id);
    const { data: mine } = await supabase
      .from("attendance")
      .select("status, minutes, sessions!inner(date, start_time_ist, batch_id, status)")
      .eq("student_id", profile.id)
      .eq("sessions.batch_id", id)
      .not("confirmed_at", "is", null)
      .returns<{ status: string; minutes: number; sessions: { date: string; start_time_ist: string } }[]>();
    return (
      <Shell profile={profile}>
        <BatchHeader batch={batch} active="attendance" />
        <div className="mb-6 card">
          <p className="muted">Your attendance</p>
          <p className="mt-1 text-3xl font-semibold">{pct(me?.percent ?? null)}</p>
          <p className="muted mt-1">{me ? `${me.present} present · ${me.partial} partial · ${me.absent} absent` : "No sessions recorded yet."}</p>
          {me?.percent !== null && me?.percent !== undefined && me.percent < LOW && (
            <p className="mt-2 text-sm text-red-600 dark:text-red-400">Below {LOW}%. Try to join every session from now on.</p>
          )}
        </div>
        <div className="card">
          <table className="table">
            <tbody>
              {(mine ?? []).sort((a, b) => b.sessions.date.localeCompare(a.sessions.date)).map((a, i) => (
                <tr key={i}><td>{describeSession(a.sessions, profile.time_zone)}</td><td className="capitalize">{a.status}</td><td className="muted">{a.minutes} min</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </Shell>
    );
  }

  const students = await approvedStudents(supabase, id);
  const rows = students
    .map((s) => ({ s, sum: (summary ?? []).find((x) => x.student_id === s.id) }))
    .sort((a, b) => (a.sum?.percent ?? 101) - (b.sum?.percent ?? 101));
  const counted = rows.filter((r) => r.sum?.percent != null);
  const avg = counted.length ? Math.round((10 * counted.reduce((t, r) => t + Number(r.sum!.percent), 0)) / counted.length) / 10 : null;
  const atRisk = counted.filter((r) => Number(r.sum!.percent) < LOW).length;

  return (
    <Shell profile={profile}>
      <BatchHeader batch={batch} active="attendance" />
      <div className="mb-6 grid gap-4 sm:grid-cols-3">
        <div className="card"><p className="muted">Batch average</p><p className="mt-1 text-2xl font-semibold">{pct(avg)}</p></div>
        <div className="card"><p className="muted">Below {LOW}%</p><p className="mt-1 text-2xl font-semibold">{atRisk}</p></div>
        <div className="card"><p className="muted">Students</p><p className="mt-1 text-2xl font-semibold">{students.length}</p></div>
      </div>
      <div className="mb-3 flex gap-1 rounded-xl bg-zinc-100 p-1 text-sm w-fit dark:bg-zinc-800">
        {[["summary", "Summary"], ["grid", "By session"]].map(([k, l]) => (
          <Link key={k} href={k === "summary" ? `/batches/${id}/attendance` : `?view=${k}`}
            className={`rounded-lg px-3 py-1 ${(view ?? "summary") === k ? "bg-white font-medium shadow-sm dark:bg-zinc-900" : "text-zinc-500"}`}>{l}</Link>
        ))}
      </div>
      {view === "grid" ? <AttendanceGrid batchId={id} students={rows.map((r) => r.s)} /> : (
      <div className="card overflow-x-auto">
        <table className="table">
          <thead><tr><th>Student</th><th>Attendance</th><th>Present</th><th>Partial</th><th>Absent</th><th>Sessions</th></tr></thead>
          <tbody>
            {rows.map(({ s, sum }) => (
              <tr key={s.id}>
                <td><Link href={`/batches/${id}/students/${s.id}`} className="link">{s.name ?? s.email}</Link>{sum?.percent != null && Number(sum.percent) < LOW && <span className="ml-2 badge bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300">at risk</span>}</td>
                <td>{pct(sum?.percent ?? null)}</td>
                <td>{sum?.present ?? 0}</td>
                <td>{sum?.partial ?? 0}</td>
                <td>{sum?.absent ?? 0}</td>
                <td>{sum?.sessions_counted ?? 0}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <p className="muted mt-3">Only confirmed sessions count. Present = 1, partial = ½, excused sessions are left out.</p>
      </div>
      )}
    </Shell>
  );
}

const CELL: Record<string, { t: string; c: string }> = {
  present: { t: "P", c: "bg-emerald-500 text-white" },
  partial: { t: "½", c: "bg-amber-400 text-amber-950" },
  absent: { t: "A", c: "bg-red-500 text-white" },
  excused: { t: "E", c: "bg-zinc-300 text-zinc-700 dark:bg-zinc-700 dark:text-zinc-200" },
};

async function AttendanceGrid({ batchId, students }: { batchId: string; students: { id: string; name: string | null; email: string }[] }) {
  const supabase = await createClient();
  const { data: sessions } = await supabase.from("sessions").select("id, date, topic").eq("batch_id", batchId).eq("status", "held").order("date");
  const ids = (sessions ?? []).map((s) => s.id as string);
  const { data: att } = ids.length
    ? await supabase.from("attendance").select("session_id, student_id, status, minutes, confirmed_at").in("session_id", ids).not("confirmed_at", "is", null)
    : { data: [] as { session_id: string; student_id: string; status: string; minutes: number }[] };
  const key = (s: string, st: string) => `${s}:${st}`;
  const by = new Map((att ?? []).map((a) => [key(a.session_id, a.student_id), a]));
  const sorted = [...students].sort((a, b) => (a.name ?? a.email).localeCompare(b.name ?? b.email));
  if (!sessions?.length) return <div className="card"><p className="muted">No sessions marked as held yet. Confirm attendance on a session to see it here.</p></div>;
  return (
    <div className="card overflow-x-auto">
      <table className="text-sm">
        <thead>
          <tr>
            <th className="sticky left-0 z-10 bg-white pr-4 text-left font-medium dark:bg-zinc-900">Student</th>
            {sessions.map((s) => (
              <th key={s.id} className="px-0.5 pb-2 align-bottom font-normal text-zinc-500" title={s.topic ?? undefined}>
                <Link href={`/batches/${batchId}/sessions/${s.id}`} className="block whitespace-nowrap text-xs hover:underline [writing-mode:vertical-rl] rotate-180">
                  {new Date(`${s.date}T00:00:00`).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}
                </Link>
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {sorted.map((st) => (
            <tr key={st.id}>
              <td className="sticky left-0 z-10 max-w-48 truncate bg-white py-0.5 pr-4 dark:bg-zinc-900">
                <Link href={`/batches/${batchId}/students/${st.id}`} className="hover:underline">{st.name ?? st.email}</Link>
              </td>
              {sessions.map((s) => {
                const a = by.get(key(s.id, st.id));
                const cell = a ? CELL[a.status] : undefined;
                return (
                  <td key={s.id} className="px-0.5 py-0.5">
                    <span title={a ? `${a.status}, ${a.minutes} min` : "Not recorded"}
                      className={`flex size-7 items-center justify-center rounded-md text-xs font-semibold ${cell?.c ?? "bg-zinc-100 text-zinc-400 dark:bg-zinc-800"}`}>
                      {cell?.t ?? "·"}
                    </span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
      <p className="muted mt-3 flex flex-wrap gap-3 text-xs">
        {Object.entries(CELL).map(([k, v]) => <span key={k} className="flex items-center gap-1"><span className={`inline-flex size-4 items-center justify-center rounded text-[10px] font-semibold ${v.c}`}>{v.t}</span>{k}</span>)}
        <span>· not recorded</span>
      </p>
    </div>
  );
}
