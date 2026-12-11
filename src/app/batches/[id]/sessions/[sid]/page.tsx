import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { Flash, Shell, StatusBadge } from "@/components/Shell";
import { BatchHeader } from "@/components/BatchHeader";
import { approvedStudents, loadBatch } from "@/lib/batch";
import { describeSession } from "@/lib/schedule";
import { zoomConfigured } from "@/lib/zoom";
import { confirmAttendance, fetchFromZoom, importZoomCsv, matchParticipantAction } from "@/app/batches/session-actions";

export default async function SessionAttendancePage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string; sid: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { id, sid } = await params;
  const sp = await searchParams;
  const { profile, supabase, batch, manages } = await loadBatch(id);
  if (!manages) redirect(`/batches/${id}/attendance`);

  const { data: session } = await supabase.from("sessions").select("*").eq("id", sid).eq("batch_id", id).maybeSingle();
  if (!session) notFound();
  const [students, { data: att }, { data: parts }] = await Promise.all([
    approvedStudents(supabase, id),
    supabase.from("attendance").select("*").eq("session_id", sid),
    supabase.from("zoom_participants").select("*").eq("session_id", sid).order("name"),
  ]);
  const unmatched = (parts ?? []).filter((p) => !p.matched_student_id);
  const confirmed = (att ?? []).length > 0 && (att ?? []).every((a) => a.confirmed_at);
  const total = session.duration_min ?? batch.duration_min;

  return (
    <Shell profile={profile}>
      <Flash error={sp.error} notice={sp.notice} />
      <BatchHeader batch={batch} active="sessions" />
      <div className="mb-4 flex flex-wrap items-center gap-3">
        <Link href={`/batches/${id}/sessions`} className="muted hover:underline">← Sessions</Link>
        <h2 className="text-lg font-medium">{describeSession(session)}</h2>
        <StatusBadge status={session.status} />
        {confirmed ? (
          <span className="badge bg-green-100 text-green-800 dark:bg-green-950 dark:text-green-300">Confirmed</span>
        ) : (att ?? []).length ? (
          <span className="badge bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">Proposed, needs confirming</span>
        ) : null}
      </div>

      <div className="mb-6 grid gap-4 md:grid-cols-2">
        <form action={importZoomCsv} className="card space-y-3">
          <h3 className="font-medium">Upload Zoom participants CSV</h3>
          <p className="muted">Zoom web portal → Reports → Usage → this meeting → Participants → Export.</p>
          <input type="hidden" name="batch_id" value={id} />
          <input type="hidden" name="session_id" value={sid} />
          <input type="file" name="file" accept=".csv,text/csv" className="block text-sm" required />
          <button className="btn-secondary">Read CSV</button>
        </form>
        <div className="card space-y-3">
          <h3 className="font-medium">Automatic from Zoom</h3>
          {zoomConfigured() ? (
            <>
              <p className="muted">
                {session.zoom_meeting_uuid ? "Zoom reported this meeting. Fetch again if the list looks incomplete." : "Fills in by itself a few minutes after the meeting ends."}
              </p>
              {session.zoom_meeting_uuid && (
                <form action={fetchFromZoom}>
                  <input type="hidden" name="batch_id" value={id} />
                  <input type="hidden" name="session_id" value={sid} />
                  <button className="btn-secondary">Fetch from Zoom</button>
                </form>
              )}
            </>
          ) : (
            <p className="muted">Not connected yet. It switches on once SMATech&apos;s Zoom app keys are added. Use the CSV or mark by hand meanwhile.</p>
          )}
        </div>
      </div>

      {unmatched.length > 0 && (
        <div className="card mb-6 border-amber-300 dark:border-amber-800">
          <h3 className="mb-2 font-medium">Couldn&apos;t match {unmatched.length} Zoom name(s)</h3>
          <table className="table">
            <tbody>
              {unmatched.map((p) => (
                <tr key={p.id}>
                  <td>{p.name}{p.email && <span className="muted"> · {p.email}</span>}</td>
                  <td>{p.minutes} min</td>
                  <td>
                    <form action={matchParticipantAction} className="flex gap-2">
                      <input type="hidden" name="batch_id" value={id} />
                      <input type="hidden" name="session_id" value={sid} />
                      <input type="hidden" name="participant_id" value={p.id} />
                      <select name="student_id" className="input py-1" required defaultValue="">
                        <option value="" disabled>Who is this?</option>
                        {students.map((s) => <option key={s.id} value={s.id}>{s.name ?? s.email}</option>)}
                      </select>
                      <button className="btn-secondary py-1">Match</button>
                    </form>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <p className="muted mt-2">Names that aren&apos;t students (mentor, guests) can be left alone.</p>
        </div>
      )}

      {/* key forces fresh inputs after a CSV import or a match (defaultValue doesn't update in place) */}
      <form
        key={(att ?? []).map((a) => `${a.student_id}:${a.status}:${a.minutes}:${a.confirmed_at ?? ""}`).join("|")}
        action={confirmAttendance}
        className="card overflow-x-auto"
      >
        <input type="hidden" name="batch_id" value={id} />
        <input type="hidden" name="session_id" value={sid} />
        <h3 className="mb-3 font-medium">Students ({students.length})</h3>
        {students.length === 0 ? (
          <p className="muted">No approved students in this batch.</p>
        ) : (
          <table className="table">
            <thead><tr><th>Student</th><th>Minutes (of {total})</th><th>Status</th><th>Source</th></tr></thead>
            <tbody>
              {students.map((s) => {
                const a = (att ?? []).find((x) => x.student_id === s.id);
                return (
                  <tr key={s.id}>
                    <td>
                      <input type="hidden" name="student_ids" value={s.id} />
                      {s.name ?? s.email}
                    </td>
                    <td><input type="number" min={0} name={`minutes_${s.id}`} defaultValue={a?.minutes ?? 0} className="input w-24 py-1" /></td>
                    <td>
                      <select name={`status_${s.id}`} defaultValue={a?.status ?? "absent"} className="input w-32 py-1">
                        <option value="present">Present</option>
                        <option value="partial">Partial</option>
                        <option value="absent">Absent</option>
                        <option value="excused">Excused</option>
                      </select>
                    </td>
                    <td className="muted">{a ? `${a.source}${a.confirmed_at ? " ✓" : ""}` : "—"}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        )}
        {students.length > 0 && <button className="btn mt-4">{confirmed ? "Save changes" : "Confirm attendance"}</button>}
      </form>
    </Shell>
  );
}
