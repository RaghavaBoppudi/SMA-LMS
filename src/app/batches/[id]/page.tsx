import { Flash, Shell } from "@/components/Shell";
import { BatchHeader } from "@/components/BatchHeader";
import { NextSession, type SessionRow } from "@/components/NextSession";
import { createClient } from "@/lib/supabase/server";
import { decideEnrollments, setBatchMentor, updateBatch } from "@/app/batches/actions";
import { loadBatch, type BatchWithTrack } from "@/lib/batch";
import type { Batch, Profile } from "@/lib/types";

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
      {manages && <ManagerView batch={batch} isAdmin={profile.role === "admin"} mentorIds={mentorIds} />}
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
              <button name="decision" value="rejected" className="btn-secondary">Reject selected</button>
            </div>
          </form>
        )}
      </section>

      <section className="card overflow-x-auto">
        <h2 className="mb-3 font-medium">Roster ({approved.length} / {batch.capacity})</h2>
        {approved.length === 0 ? (
          <p className="muted">No students yet.</p>
        ) : (
          <form action={decideEnrollments}>
            <input type="hidden" name="batch_id" value={batch.id} />
            <StudentTable rows={approved} selectable />
            <div className="mt-3">
              <button name="decision" value="removed" className="btn-danger">Remove selected</button>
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
                    <button className="text-zinc-500 hover:underline">Remove</button>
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

function StudentTable({ rows, selectable }: { rows: Enrollment[]; selectable?: boolean }) {
  return (
    <table className="table">
      <thead>
        <tr>{selectable && <th className="w-8" />}<th>Name</th><th>Email</th><th>Phone</th><th>GitHub</th><th>Time zone</th></tr>
      </thead>
      <tbody>
        {rows.map((e) => (
          <tr key={e.id}>
            {selectable && (
              <td><input type="checkbox" name="enrollment_ids" value={e.id} aria-label={`Select ${e.profiles?.name ?? ""}`} /></td>
            )}
            <td>{e.profiles?.name}</td>
            <td>{e.profiles?.email}</td>
            <td>{e.profiles?.phone}</td>
            <td className="space-x-2">
              {e.profiles?.github_profile && <a href={e.profiles.github_profile} target="_blank" rel="noopener noreferrer" className="link">profile</a>}
              {e.profiles?.repo_url && <a href={e.profiles.repo_url} target="_blank" rel="noopener noreferrer" className="link">repo</a>}
            </td>
            <td>{e.profiles?.time_zone?.split("/")[1]?.replace("_", " ")}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
