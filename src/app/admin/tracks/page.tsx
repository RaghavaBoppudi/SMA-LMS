import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { Flash, PageHeader, Shell } from "@/components/Shell";
import { createTrack, setTrackMentor } from "@/app/batches/actions";

export default async function TracksPage({ searchParams }: { searchParams: Promise<{ error?: string; notice?: string }> }) {
  const sp = await searchParams;
  const profile = await requireRole("admin");
  const supabase = await createClient();
  const [{ data: tracks }, { data: links }, { data: mentors }] = await Promise.all([
    supabase.from("tracks").select("*").order("name"),
    supabase.from("track_mentors").select("track_id, mentor_id"),
    supabase.from("profiles").select("id, name, email").eq("role", "mentor").eq("status", "active").order("name"),
  ]);

  return (
    <Shell profile={profile}>
      <Flash error={sp.error} notice={sp.notice} />
      <PageHeader title="Tracks" subtitle="Tracks group batches. Add Java, Full Stack and others here." />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {(tracks ?? []).map((t) => {
            const assigned = (links ?? []).filter((l) => l.track_id === t.id).map((l) => mentors?.find((m) => m.id === l.mentor_id)).filter(Boolean);
            const unassigned = (mentors ?? []).filter((m) => !assigned.some((a) => a?.id === m.id));
            return (
              <div key={t.id} className="card">
                <h2 className="font-medium">{t.name}</h2>
                {t.description && <p className="muted mt-1">{t.description}</p>}
                <p className="mt-4 text-sm font-medium">Mentors who can create batches</p>
                <ul className="mt-2 space-y-1 text-sm">
                  {assigned.map((m) => (
                    <li key={m!.id} className="flex items-center justify-between">
                      <span>{m!.name ?? m!.email}</span>
                      <form action={setTrackMentor}>
                        <input type="hidden" name="track_id" value={t.id} />
                        <input type="hidden" name="mentor_id" value={m!.id} />
                        <input type="hidden" name="op" value="remove" />
                        <button className="btn-ghost" data-confirm="Remove this mentor from the track?">Remove</button>
                      </form>
                    </li>
                  ))}
                  {!assigned.length && <li className="muted">None yet (admins can always create batches).</li>}
                </ul>
                {unassigned.length > 0 && (
                  <form action={setTrackMentor} className="mt-3 flex gap-2">
                    <input type="hidden" name="track_id" value={t.id} />
                    <select name="mentor_id" className="input">
                      {unassigned.map((m) => <option key={m.id} value={m.id}>{m.name ?? m.email}</option>)}
                    </select>
                    <button className="btn-secondary">Add</button>
                  </form>
                )}
              </div>
            );
          })}
        </div>
        <form action={createTrack} className="card h-fit space-y-3">
          <h2 className="font-medium">Add a track</h2>
          <div>
            <label className="label" htmlFor="name">Name</label>
            <input id="name" name="name" className="input" placeholder="Java, Full Stack…" required />
          </div>
          <div>
            <label className="label" htmlFor="description">Description</label>
            <textarea id="description" name="description" className="input" rows={3} />
          </div>
          <button className="btn w-full">Add track</button>
        </form>
      </div>
    </Shell>
  );
}
