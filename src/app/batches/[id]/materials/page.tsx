import { Flash, Shell } from "@/components/Shell";
import { BatchHeader } from "@/components/BatchHeader";
import { loadBatch } from "@/lib/batch";
import { describeSession } from "@/lib/schedule";
import { addMaterial, deleteMaterial } from "@/app/batches/session-actions";
import { DriveUpload } from "@/components/DriveUpload";
import { getDriveState } from "@/lib/drive";
import { EmptyState } from "@/components/Shell";

type Material = { id: string; title: string; type: string; url: string | null; drive_file_id: string | null; session_id: string | null; created_at: string };
type Sess = { id: string; date: string; start_time_ist: string; topic: string | null };

const ICON: Record<string, string> = { note: "📄", recording: "🎥", other: "📎" };

export default async function MaterialsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; notice?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const { profile, supabase, batch, manages } = await loadBatch(id);
  const [{ data: materials }, { data: sessions }] = await Promise.all([
    supabase.from("materials").select("*").eq("batch_id", id).order("created_at", { ascending: false }).returns<Material[]>(),
    supabase.from("sessions").select("id, date, start_time_ist, topic").eq("batch_id", id).order("date", { ascending: false }).returns<Sess[]>(),
  ]);
  const driveOn = manages && Boolean(await getDriveState());
  const href = (m: Material) => m.url ?? `https://drive.google.com/file/d/${m.drive_file_id}/view`;

  // Group by session (newest first), then materials without a session.
  const groups: { label: string; items: Material[] }[] = [];
  for (const s of sessions ?? []) {
    const items = (materials ?? []).filter((m) => m.session_id === s.id);
    if (items.length) groups.push({ label: `${describeSession(s)}${s.topic ? ` · ${s.topic}` : ""}`, items });
  }
  const loose = (materials ?? []).filter((m) => !m.session_id);
  if (loose.length) groups.push({ label: "General", items: loose });

  return (
    <Shell profile={profile}>
      <Flash error={sp.error} notice={sp.notice} />
      <BatchHeader batch={batch} active="materials" />
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 lg:col-span-2">
          {groups.length === 0 && <EmptyState title="No notes or recordings yet">{manages ? "Add the first one on the right." : "Your mentor will post them after each session."}</EmptyState>}
          {groups.map((g) => (
            <div key={g.label} className="card">
              <h3 className="mb-2 text-sm font-medium text-zinc-500">{g.label}</h3>
              <ul className="space-y-2">
                {g.items.map((m) => (
                  <li key={m.id} className="flex items-center justify-between gap-3">
                    <a href={href(m)} target="_blank" rel="noopener noreferrer" className="hover:underline">
                      {ICON[m.type] ?? "📎"} {m.title}
                    </a>
                    {manages && (
                      <form action={deleteMaterial}>
                        <input type="hidden" name="batch_id" value={id} />
                        <input type="hidden" name="material_id" value={m.id} />
                        <button className="btn-ghost" data-confirm="Remove this item from the batch? (The Drive file itself is kept.)">Remove</button>
                      </form>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
        {manages && (
          <div className="space-y-6">
          {driveOn && (
            <div className="card h-fit space-y-3">
              <h2 className="font-medium">Upload to Drive</h2>
              <p className="muted">Goes straight into this batch&apos;s Drive folder. Enrolled students can open it right away.</p>
              <DriveUpload batchId={id} sessions={(sessions ?? []).map((s) => ({ id: s.id, label: describeSession(s) }))} />
            </div>
          )}
          <form action={addMaterial} className="card h-fit space-y-3">
            <h2 className="font-medium">{driveOn ? "Or add a link" : "Add a note or recording"}</h2>
            <p className="muted">{driveOn ? "For files already in Drive or elsewhere. Make sure students can open the link." : "Paste a Google Drive share link. Direct upload turns on once Google Drive is connected in Settings."}</p>
            <input type="hidden" name="batch_id" value={id} />
            <div><label className="label">Title</label><input name="title" className="input" required placeholder="Pandas basics, slides" /></div>
            <div>
              <label className="label">Type</label>
              <select name="type" className="input"><option value="note">Note</option><option value="recording">Recording</option><option value="other">Other</option></select>
            </div>
            <div>
              <label className="label">Session</label>
              <select name="session_id" className="input" defaultValue="">
                <option value="">General (no session)</option>
                {(sessions ?? []).map((s) => <option key={s.id} value={s.id}>{describeSession(s)}</option>)}
              </select>
            </div>
            <div><label className="label">Link</label><input name="url" type="url" className="input" required placeholder="https://drive.google.com/file/d/…" /></div>
            <button className="btn w-full">Add</button>
          </form>
          </div>
        )}
      </div>
    </Shell>
  );
}
