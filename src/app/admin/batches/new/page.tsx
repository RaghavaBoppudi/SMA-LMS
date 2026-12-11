import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Flash, PageHeader, Shell } from "@/components/Shell";
import { createBatch } from "@/app/batches/actions";
import { WEEKDAYS } from "@/lib/timezones";

export default async function NewBatchPage({ searchParams }: { searchParams: Promise<{ error?: string }> }) {
  const sp = await searchParams;
  const profile = await requireRole("admin", "mentor");
  const supabase = await createClient();
  const isAdmin = profile.role === "admin";

  const [{ data: allTracks }, { data: myTracks }, { data: mentors }] = await Promise.all([
    supabase.from("tracks").select("id, name").order("name"),
    supabase.from("track_mentors").select("track_id").eq("mentor_id", profile.id),
    supabase.from("profiles").select("id, name, email").in("role", ["mentor", "admin"]).eq("status", "active").order("name"),
  ]);
  const tracks = isAdmin ? allTracks ?? [] : (allTracks ?? []).filter((t) => myTracks?.some((m) => m.track_id === t.id));

  return (
    <Shell profile={profile}>
      <Flash error={sp.error} />
      <PageHeader title="New batch" subtitle="Mon-Fri at 9:30 PM IST by default." />
      {!tracks.length ? (
        <p className="muted">You're not assigned to a track yet. Ask the admin to add you to one.</p>
      ) : (
        <form action={createBatch} className="card max-w-2xl space-y-4">
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="sm:col-span-2">
              <label className="label" htmlFor="name">Batch name</label>
              <input id="name" name="name" className="input" placeholder="AI/ML Batch 7 (Jan 2027)" required />
            </div>
            <div>
              <label className="label" htmlFor="track_id">Track</label>
              <select id="track_id" name="track_id" className="input" required>
                {tracks.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
              </select>
            </div>
            <div>
              <label className="label" htmlFor="status">Status</label>
              <select id="status" name="status" className="input" defaultValue="open">
                <option value="draft">Draft</option>
                <option value="open">Open for enrollment</option>
                <option value="running">Running</option>
              </select>
            </div>
            <div>
              <label className="label" htmlFor="start_date">Start date</label>
              <input id="start_date" name="start_date" type="date" className="input" required />
            </div>
            <div>
              <label className="label" htmlFor="end_date">End date</label>
              <input id="end_date" name="end_date" type="date" className="input" required />
            </div>
            <div className="sm:col-span-2">
              <span className="label">Days</span>
              <div className="flex flex-wrap gap-3 text-sm">
                {WEEKDAYS.map((d, i) => (
                  <label key={d} className="flex items-center gap-1">
                    <input type="checkbox" name="days" value={i + 1} defaultChecked={i < 5} /> {d}
                  </label>
                ))}
              </div>
            </div>
            <div>
              <label className="label" htmlFor="start_time_ist">Start time (IST)</label>
              <input id="start_time_ist" name="start_time_ist" type="time" className="input" defaultValue="21:30" required />
            </div>
            <div>
              <label className="label" htmlFor="duration_min">Duration (minutes)</label>
              <input id="duration_min" name="duration_min" type="number" min={15} className="input" defaultValue={90} required />
            </div>
            <div>
              <label className="label" htmlFor="capacity">Capacity</label>
              <input id="capacity" name="capacity" type="number" min={1} className="input" defaultValue={100} required />
            </div>
            {isAdmin && (
              <div className="sm:col-span-2">
                <span className="label">Mentors</span>
                <div className="flex flex-wrap gap-3 text-sm">
                  {(mentors ?? []).map((m) => (
                    <label key={m.id} className="flex items-center gap-1">
                      <input type="checkbox" name="mentor_ids" value={m.id} defaultChecked={m.id === profile.id} /> {m.name ?? m.email}
                    </label>
                  ))}
                </div>
              </div>
            )}
            <div className="sm:col-span-2">
              <label className="label" htmlFor="description">Description (shown to students)</label>
              <textarea id="description" name="description" className="input" rows={3} />
            </div>
          </div>
          <button className="btn">Create batch</button>
        </form>
      )}
    </Shell>
  );
}
