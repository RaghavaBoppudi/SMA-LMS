import Link from "next/link";
import { Flash, Shell, StatusBadge } from "@/components/Shell";
import { BatchHeader } from "@/components/BatchHeader";
import type { SessionRow } from "@/components/NextSession";
import { loadBatch } from "@/lib/batch";
import { describeSession, todayIST } from "@/lib/schedule";
import { SessionCalendar } from "@/components/SessionCalendar";
import { addSession, generateSessions, updateSession } from "@/app/batches/session-actions";

export default async function SessionsPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ error?: string; notice?: string; edit?: string; past?: string; view?: string; month?: string }>;
}) {
  const { id } = await params;
  const sp = await searchParams;
  const { profile, supabase, batch, manages } = await loadBatch(id);
  const { data } = await supabase
    .from("sessions")
    .select("id, date, start_time_ist, duration_min, zoom_link, topic, status")
    .eq("batch_id", id)
    .order("date")
    .returns<SessionRow[]>();
  const sessions = data ?? [];
  const today = todayIST();
  const upcoming = sessions.filter((s) => s.date >= today);
  const past = sessions.filter((s) => s.date < today).reverse();
  const shown = sp.past ? past : upcoming;
  const calendar = sp.view === "calendar";
  const month = /^\d{4}-\d{2}$/.test(sp.month ?? "") ? sp.month! : (upcoming[0]?.date ?? today).slice(0, 7);

  return (
    <Shell profile={profile}>
      <Flash error={sp.error} notice={sp.notice} />
      <BatchHeader batch={batch} active="sessions" />

      {manages && (
        <div className="mb-6 flex flex-wrap items-end gap-3">
          <form action={generateSessions}>
            <input type="hidden" name="batch_id" value={id} />
            <button className="btn">{sessions.length ? "Fill in missing sessions" : "Create sessions from schedule"}</button>
          </form>
          <form action={addSession} className="flex flex-wrap items-end gap-2">
            <input type="hidden" name="batch_id" value={id} />
            <div><label className="label">Extra session</label><input type="date" name="date" className="input" required /></div>
            <input type="time" name="start_time_ist" className="input w-32" defaultValue={batch.start_time_ist.slice(0, 5)} required />
            <button className="btn-secondary">Add</button>
          </form>
        </div>
      )}

      <div className="mb-3 flex flex-wrap items-center justify-between gap-3">
        {calendar ? <span /> : <div className="flex gap-3 text-sm">
        <Link href={`/batches/${id}/sessions`} className={!sp.past ? "font-medium text-brand-600 dark:text-brand-500" : "text-zinc-500"}>Upcoming ({upcoming.length})</Link>
        <Link href={`/batches/${id}/sessions?past=1`} className={sp.past ? "font-medium text-brand-600 dark:text-brand-500" : "text-zinc-500"}>Past ({past.length})</Link>
      </div>}
        <div className="flex gap-1 rounded-xl bg-zinc-100 p-1 text-sm dark:bg-zinc-800">
          {[["list", "List"], ["calendar", "Calendar"]].map(([k, l]) => (
            <Link key={k} href={k === "list" ? `/batches/${id}/sessions` : `?view=calendar`}
              className={`rounded-lg px-3 py-1 ${(calendar ? "calendar" : "list") === k ? "bg-white font-medium shadow-sm dark:bg-zinc-900" : "text-zinc-500"}`}>{l}</Link>
          ))}
        </div>
      </div>

      {calendar ? (
        <SessionCalendar sessions={sessions} month={month} baseHref="?view=calendar" timeZone={profile.time_zone}
          sessionHref={manages ? (s) => `/batches/${id}/sessions/${s.id}` : undefined} />
      ) : (

      <div className="card overflow-x-auto">
        {shown.length === 0 ? (
          <p className="muted">{sessions.length ? "Nothing here." : manages ? "No sessions yet. Create them from the batch schedule above." : "No sessions scheduled yet."}</p>
        ) : (
          <table className="table">
            <thead><tr><th>When</th><th>Topic</th><th>Status</th><th /></tr></thead>
            <tbody>
              {shown.map((s) =>
                manages && sp.edit === s.id ? (
                  <tr key={s.id}>
                    <td colSpan={4}>
                      <form action={updateSession} className="grid gap-2 py-2 sm:grid-cols-6">
                        <input type="hidden" name="batch_id" value={id} />
                        <input type="hidden" name="session_id" value={s.id} />
                        <div className="sm:col-span-6 font-medium">{describeSession(s)}</div>
                        <div><label className="label">Start (IST)</label><input type="time" name="start_time_ist" className="input" defaultValue={s.start_time_ist.slice(0, 5)} /></div>
                        <div><label className="label">Minutes</label><input type="number" name="duration_min" className="input" defaultValue={s.duration_min ?? ""} placeholder={String(batch.duration_min)} /></div>
                        <div className="sm:col-span-2"><label className="label">Topic</label><input name="topic" className="input" defaultValue={s.topic ?? ""} /></div>
                        <div><label className="label">Status</label>
                          <select name="status" className="input" defaultValue={s.status}>
                            <option value="scheduled">Scheduled</option><option value="held">Held</option><option value="cancelled">Cancelled</option>
                          </select>
                        </div>
                        <div className="sm:col-span-6"><label className="label">Zoom link for this day only (leave empty to use the batch link)</label><input type="url" name="zoom_link" className="input" defaultValue={s.zoom_link ?? ""} /></div>
                        <div className="flex gap-2 sm:col-span-6">
                          <button className="btn">Save</button>
                          <Link href={`/batches/${id}/sessions${sp.past ? "?past=1" : ""}`} className="btn-secondary">Cancel</Link>
                        </div>
                      </form>
                    </td>
                  </tr>
                ) : (
                  <tr key={s.id}>
                    <td>
                      {describeSession(s, profile.time_zone)}
                      {s.start_time_ist.slice(0, 5) !== batch.start_time_ist.slice(0, 5) && <span className="ml-2 badge bg-amber-100 text-amber-800 dark:bg-amber-950 dark:text-amber-300">time changed</span>}
                      {s.zoom_link && <span className="ml-2 badge bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300">own link</span>}
                    </td>
                    <td>{s.topic}</td>
                    <td><StatusBadge status={s.status} /></td>
                    <td className="space-x-3 whitespace-nowrap text-right">
                      {manages && (
                        <>
                          <Link href={`/batches/${id}/sessions/${s.id}`} className="link">Attendance</Link>
                          <Link href={`/batches/${id}/sessions?edit=${s.id}${sp.past ? "&past=1" : ""}`} className="text-zinc-500 hover:underline">Edit</Link>
                        </>
                      )}
                    </td>
                  </tr>
                ),
              )}
            </tbody>
          </table>
        )}
      </div>
      )}
    </Shell>
  );
}
