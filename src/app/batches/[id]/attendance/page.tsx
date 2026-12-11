import { Shell } from "@/components/Shell";
import { BatchHeader } from "@/components/BatchHeader";
import { approvedStudents, loadBatch } from "@/lib/batch";
import { describeSession } from "@/lib/schedule";

const LOW = 75;

type Summary = { student_id: string; sessions_counted: number; present: number; partial: number; absent: number; percent: number | null };

export default async function AttendancePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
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
      <div className="card overflow-x-auto">
        <table className="table">
          <thead><tr><th>Student</th><th>Attendance</th><th>Present</th><th>Partial</th><th>Absent</th><th>Sessions</th></tr></thead>
          <tbody>
            {rows.map(({ s, sum }) => (
              <tr key={s.id}>
                <td>{s.name ?? s.email}{sum?.percent != null && Number(sum.percent) < LOW && <span className="ml-2 badge bg-red-100 text-red-800 dark:bg-red-950 dark:text-red-300">at risk</span>}</td>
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
    </Shell>
  );
}
