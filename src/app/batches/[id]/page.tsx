import { Flash, Shell } from "@/components/Shell";
import { BatchHeader } from "@/components/BatchHeader";
import { NextSession, type SessionRow } from "@/components/NextSession";
import { createClient } from "@/lib/supabase/server";
import { decideEnrollments, setBatchMentor, updateBatch } from "@/app/batches/actions";
import { loadBatch, type BatchWithTrack } from "@/lib/batch";
import type { Batch, Profile } from "@/lib/types";
import Link from "next/link";
import { TableFilter } from "@/components/TableFilter";
import { batchStudentStats, pctClass, type StudentStats } from "@/lib/stats";
import { describeSession, todayIST } from "@/lib/schedule";
import { fmtDue } from "@/lib/rubric";

type Enrollment = {
  id: string; status: string; created_at: string;
  profiles: Pick<Profile, "id" | "name" | "email" | "phone" | "github_profile" | "repo_url" | "time_zone"> | null;
};

export default async function BatchPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const { profile, supabase, batch, manages, mentorIds } = await loadBatch(id);
  const { data: sessions } = await supabase
    .from("sessions")
    .select("id, date, start_time_ist, duration_min, zoom_link, topic, status")
    .eq("batch_id", id)
    .order("date")
    .returns<SessionRow[]>();

  return (
    <Shell profile={profile}>
      <Flash error={sp.error} notice={sp.notice} />
      <BatchHeader batch={batch} active="overview" />
      <div className="mb-6 grid gap-4 sm:grid-cols-2">
        <NextSession batch={batch} sessions={sessions ?? []} timeZone={profile.time_zone} />
        {batch.description && (
          <div className="card">
            <h2 className="font-medium">About this batch</h2>
            <p className="muted mt-2 whitespace-pre-line">{batch.description}</p>
          </div>
        )}
      </div>
      {manages && (
        <div className="mb-4 flex justify-end">
          <a href={`/api/export?format=xlsx&batch=${batch.id}`} className="btn-secondary">Export batch to Excel</a>
        </div>
      )}
      {manages ? (
        <ManagerView batch={batch} isAdmin={profile.role === "admin"} mentorIds={mentorIds} />
      ) : (
        <StudentView batchId={batch.id} sessions={sessions ?? []} studentId={profile.id} timeZone={profile.time_zone} />
      )}
    </Shell>
  );
}

async function ManagerView({ batch, isAdmin, mentorIds }: { batch: BatchWithTrack | Batch; isAdmin: boolean; mentorIds: string[] }) {
  const supabase = await createClient();
  const [{ data: enrollments }, { data: mentors }] = await Promise.all([
    supabase
      .from("enrollments")
      .select("id, status, created_at, profiles!enrollments_student_id_fkey(id, name, email, phone, github_profile, repo_url, time_zone)")
      .eq("batch_id", batch.id)
      .order("created_at")
      .returns<Enrollment[]>(),
    supabase.from("profiles").select("id, name, email, role").in("role", ["mentor", "admin"]).eq("status", "active").order("name"),
  ]);
  const { stats, published } = await batchStudentStats(supabase, batch.id);
  const requested = (enrollments ?? []).filter((e) => e.status === "requested");
  const approved = (enrollments ?? []).filter((e) => e.status === "approved");
  const batchMentors = (mentors ?? []).filter((m) => mentorIds.includes(m.id));
  const otherMentors = (mentors ?? []).filter((m) => !mentorIds.includes(m.id));

  return (
    <div className="space-y-6">
      <section className="card overflow-x-auto">
        <h2 className="mb-3 font-medium">Requests to join ({requested.length})</h2>
        {requested.length === 0 ? (
          <p className="muted">No pending requests.</p>
        ) : (
          <form action={decideEnrollments}>
            <input type="hidden" name="batch_id" value={batch.id} />
            <StudentTable rows={requested} selectable />
            <div className="mt-3 flex gap-2">
              <button name="decision" value="approved" className="btn">Approve selected</button>
              <button name="decision" value="rejected" className="btn-secondary" data-confirm="Reject the selected students? They will be emailed.">Reject selected</button>
            </div>
          </form>
        )}
      </section>

      <section className="card overflow-x-auto">
        <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
          <h2 className="font-medium">Roster ({approved.length} / {batch.capacity})</h2>
          {approved.length > 5 && <TableFilter target="roster" placeholder="Search students" />}
        </div>
        {approved.length === 0 ? (
          <p className="muted">No students yet.</p>
        ) : (
          <form action={decideEnrollments}>
            <input type="hidden" name="batch_id" value={batch.id} />
            <StudentTable rows={approved} selectable batchId={batch.id} stats={stats} published={published} id="roster" />
            <div className="mt-3">
              <button name="decision" value="removed" className="btn-danger" data-confirm="Remove the selected students from this batch? They lose access right away.">Remove selected</button>
            </div>
          </form>
        )}
      </section>

      <div className="grid gap-6 lg:grid-cols-3">
        <form action={updateBatch} className="card space-y-3 lg:col-span-2">
          <h2 className="font-medium">Batch settings</h2>
          <input type="hidden" name="batch_id" value={batch.id} />
          <div className="grid gap-3 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="label">Name</label>
              <input name="name" className="input" defaultValue={batch.name} required />
            </div>
            <div>
              <label className="label">Status</label>
              <select name="status" className="input" defaultValue={batch.status}>
                <option value="draft">Draft</option>
                <option value="open">Open for enrollment</option>
                <option value="running">Running</option>
                <option value="closed">Closed</option>
              </select>
            </div>
            <div>
              <label className="label">Capacity</label>
              <input name="capacity" type="number" min={1} className="input" defaultValue={batch.capacity} required />
            </div>
            <div>
              <label className="label">Start date</label>
              <input name="start_date" type="date" className="input" defaultValue={batch.start_date} required />
            </div>
            <div>
              <label className="label">End date</label>
              <input name="end_date" type="date" className="input" defaultValue={batch.end_date} required />
            </div>
            <div>
              <label className="label">Start time (IST)</label>
              <input name="start_time_ist" type="time" className="input" defaultValue={batch.start_time_ist.slice(0, 5)} required />
            </div>
            <div>
              <label className="label">Duration (minutes)</label>
              <input name="duration_min" type="number" min={15} className="input" defaultValue={batch.duration_min} required />
            </div>
            <div className="sm:col-span-2">
              <label className="label">Recurring Zoom link</label>
              <input name="zoom_link" type="url" className="input" defaultValue={batch.zoom_link ?? ""} placeholder="https://us02web.zoom.us/j/…" />
            </div>
            <div>
              <label className="label">Zoom meeting ID</label>
              <input name="zoom_meeting_id" className="input" defaultValue={batch.zoom_meeting_id ?? ""} />
            </div>
            <div className="sm:col-span-2">
              <label className="label">Description</label>
              <textarea name="description" className="input" rows={3} defaultValue={batch.description ?? ""} />
            </div>
          </div>
          <button className="btn">Save</button>
        </form>

        <div className="card h-fit space-y-3">
          <h2 className="font-medium">Mentors</h2>
          <ul className="space-y-1 text-sm">
            {batchMentors.map((m) => (
              <li key={m.id} className="flex items-center justify-between">
                <span>{m.name ?? m.email}</span>
                {isAdmin && (
                  <form action={setBatchMentor}>
                    <input type="hidden" name="batch_id" value={batch.id} />
                    <input type="hidden" name="mentor_id" value={m.id} />
                    <input type="hidden" name="op" value="remove" />
                    <button className="btn-ghost" data-confirm="Remove this mentor from the batch?">Remove</button>
                  </form>
                )}
              </li>
            ))}
            {!batchMentors.length && <li className="muted">No mentors assigned.</li>}
          </ul>
          {isAdmin && otherMentors.length > 0 && (
            <form action={setBatchMentor} className="flex gap-2">
              <input type="hidden" name="batch_id" value={batch.id} />
              <select name="mentor_id" className="input">
                {otherMentors.map((m) => <option key={m.id} value={m.id}>{m.name ?? m.email}</option>)}
              </select>
              <button className="btn-secondary">Add</button>
            </form>
          )}
        </div>
      </div>
    </div>
  );
}

function StudentTable({ rows, selectable, batchId, stats, published, id }: {
  rows: Enrollment[]; selectable?: boolean; batchId?: string; stats?: Map<string, StudentStats>; published?: number; id?: string;
}) {
  const withStats = !!stats;
  return (
    <table className="table" id={id}>
      <thead>
        <tr>
          {selectable && <th className="w-8" />}
          <th>Name</th><th>Email</th>
          {withStats ? <><th>Attendance</th><th>Submitted</th><th>Avg score</th></> : <><th>Phone</th><th>Requested</th></>}
          <th>GitHub</th><th>Time zone</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((e) => {
          const p = e.profiles;
          const st = p ? stats?.get(p.id) : undefined;
          return (
            <tr key={e.id} data-search={`${p?.name ?? ""} ${p?.email ?? ""}`.toLowerCase()}>
              {selectable && (
                <td><input type="checkbox" name="enrollment_ids" value={e.id} aria-label={`Select ${p?.name ?? ""}`} /></td>
              )}
              <td className="font-medium">
                {batchId && p ? <Link href={`/batches/${batchId}/students/${p.id}`} className="link">{p.name ?? p.email}</Link> : p?.name}
              </td>
              <td className="muted">{p?.email}</td>
              {withStats ? (
                <>
                  <td className={pctClass(st?.percent ?? null)}>{st?.percent != null ? `${st.percent}%` : "—"}</td>
                  <td>{st?.submitted ?? 0} / {published}{st?.late ? <span className="muted"> ({st.late} late)</span> : null}</td>
                  <td>{st?.avgPct != null ? `${st.avgPct}%` : <span className="text-zinc-400">—</span>}</td>
                </>
              ) : (
                <>
                  <td>{p?.phone}</td>
                  <td className="muted whitespace-nowrap">{new Date(e.created_at).toLocaleDateString("en-IN", { day: "numeric", month: "short" })}</td>
                </>
              )}
              <td className="space-x-2 whitespace-nowrap">
                {p?.github_profile && <a href={p.github_profile} target="_blank" rel="noopener noreferrer" className="link">profile</a>}
                {p?.repo_url && <a href={p.repo_url} target="_blank" rel="noopener noreferrer" className="link">repo</a>}
              </td>
              <td className="whitespace-nowrap">{p?.time_zone?.split("/")[1]?.replace("_", " ")}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

async function StudentView({ batchId, sessions, studentId, timeZone }: { batchId: string; sessions: SessionRow[]; studentId: string; timeZone: string | null }) {
  const supabase = await createClient();
  const today = todayIST();
  const upcoming = sessions.filter((s) => s.date >= today && s.status !== "cancelled").slice(0, 5);
  const [{ data: materials }, { data: assignments }, { data: subs }] = await Promise.all([
    supabase.from("materials").select("id, title, type, url, drive_file_id, created_at").eq("batch_id", batchId).order("created_at", { ascending: false }).limit(5),
    supabase.from("assignments").select("id, title, due_at, is_capstone").eq("batch_id", batchId).eq("published", true).order("due_at", { ascending: true, nullsFirst: false }),
    supabase.from("submissions").select("assignment_id, marks").eq("student_id", studentId),
  ]);
  const done = new Map((subs ?? []).map((s) => [s.assignment_id as string, s.marks as number | null]));
  const pending = (assignments ?? []).filter((a) => !done.has(a.id));
  const href = (m: { url: string | null; drive_file_id: string | null }) => m.url ?? `https://drive.google.com/file/d/${m.drive_file_id}/view`;

  return (
    <div className="grid gap-6 lg:grid-cols-3">
      <section className="card">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-medium">Coming up</h2>
          <Link href={`/batches/${batchId}/sessions`} className="link text-sm">All sessions</Link>
        </div>
        {upcoming.length ? (
          <ul className="space-y-2 text-sm">
            {upcoming.map((s) => (
              <li key={s.id}>
                <p>{describeSession(s, timeZone)}</p>
                {s.topic && <p className="muted">{s.topic}</p>}
              </li>
            ))}
          </ul>
        ) : <p className="muted">No upcoming sessions.</p>}
      </section>
      <section className="card">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-medium">To do</h2>
          <Link href={`/batches/${batchId}/assignments`} className="link text-sm">All assignments</Link>
        </div>
        {pending.length ? (
          <ul className="space-y-2 text-sm">
            {pending.map((a) => {
              const overdue = a.due_at && new Date(a.due_at) < new Date();
              return (
                <li key={a.id}>
                  <Link href={`/batches/${batchId}/assignments/${a.id}`} className="link font-medium">{a.title}</Link>
                  {a.is_capstone && <span className="ml-2 badge bg-violet-100 text-violet-800 dark:bg-violet-950 dark:text-violet-300">capstone</span>}
                  <p className={overdue ? "text-red-600 dark:text-red-400" : "muted"}>{a.due_at ? `${overdue ? "Overdue, was due" : "Due"} ${fmtDue(a.due_at, timeZone)}` : "No due date"}</p>
                </li>
              );
            })}
          </ul>
        ) : <p className="muted">You&apos;re all caught up.</p>}
      </section>
      <section className="card">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="font-medium">Latest notes & recordings</h2>
          <Link href={`/batches/${batchId}/materials`} className="link text-sm">All</Link>
        </div>
        {materials?.length ? (
          <ul className="space-y-2 text-sm">
            {materials.map((m) => (
              <li key={m.id} className="flex items-start gap-2">
                <span aria-hidden>{m.type === "recording" ? "🎥" : "📄"}</span>
                <a href={href(m)} target="_blank" rel="noopener noreferrer" className="link">{m.title}</a>
              </li>
            ))}
          </ul>
        ) : <p className="muted">Nothing shared yet.</p>}
      </section>
    </div>
  );
}
