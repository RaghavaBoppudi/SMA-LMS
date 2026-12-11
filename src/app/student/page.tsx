import Link from "next/link";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { EmptyState, Flash, PageHeader, Shell, StatusBadge } from "@/components/Shell";
import { NextSession, type SessionRow } from "@/components/NextSession";
import { AnnouncementCard, timeAgo, type AnnouncementRow } from "@/components/Announcements";
import { formatDays, formatTime } from "@/lib/timezones";
import { fmtDue } from "@/lib/rubric";
import { requestToJoin, withdrawRequest } from "@/app/batches/actions";
import type { BatchWithTrack } from "@/lib/batch";

type CatalogueRow = {
  id: string; track_name: string; name: string; description: string | null; start_date: string; end_date: string;
  days: number[]; start_time_ist: string; duration_min: number; capacity: number; approved_count: number;
};

export const metadata = { title: "Dashboard" };

export default async function StudentHome({ searchParams }: { searchParams: Promise<{ error?: string; notice?: string }> }) {
  const sp = await searchParams;
  const profile = await requireRole("student");
  const supabase = await createClient();

  const [{ data: enrollments }, { data: catalogue }, { data: myBatches }] = await Promise.all([
    supabase.from("enrollments").select("id, batch_id, status, created_at").eq("student_id", profile.id).order("created_at", { ascending: false }),
    supabase.from("batch_catalogue").select("*").order("start_date"),
    supabase.from("batches").select("*, tracks(name)").returns<BatchWithTrack[]>(),
  ]);
  const cat = (catalogue ?? []) as CatalogueRow[];
  const approved = (myBatches ?? []).filter((b) => enrollments?.some((e) => e.batch_id === b.id && e.status === "approved"));
  const ids = approved.map((b) => b.id);
  const none = ["00000000-0000-0000-0000-000000000000"];

  const [{ data: sessions }, { data: assignments }, { data: subs }, { data: materials }, { data: summary }, { data: news }] = await Promise.all([
    supabase.from("sessions").select("id, batch_id, date, start_time_ist, duration_min, zoom_link, topic, status").in("batch_id", ids.length ? ids : none).order("date").returns<(SessionRow & { batch_id: string })[]>(),
    supabase.from("assignments").select("id, batch_id, title, due_at, max_marks, is_capstone").in("batch_id", ids.length ? ids : none).eq("published", true).order("due_at", { ascending: true, nullsFirst: false }),
    supabase.from("submissions").select("assignment_id, graded_at, marks").eq("student_id", profile.id),
    supabase.from("materials").select("id, batch_id, title, type, url, drive_file_id, created_at").in("batch_id", ids.length ? ids : none).order("created_at", { ascending: false }).limit(5),
    supabase.from("attendance_summary").select("batch_id, percent, sessions_counted").eq("student_id", profile.id),
    supabase.from("announcements").select("*, batches(name)").order("created_at", { ascending: false }).limit(3).returns<AnnouncementRow[]>(),
  ]);

  const pending = (assignments ?? []).filter((a) => !subs?.some((s) => s.assignment_id === a.id));
  const nameOf = (id: string) => myBatches?.find((b) => b.id === id)?.name ?? cat.find((b) => b.id === id)?.name ?? "Batch";
  const enrollmentFor = (batchId: string) => enrollments?.find((e) => e.batch_id === batchId);
  const openRequests = (enrollments ?? []).filter((e) => e.status !== "approved");
  const catalogueToShow = cat.filter((b) => enrollmentFor(b.id)?.status !== "approved");

  return (
    <Shell profile={profile}>
      <Flash error={sp.error} notice={sp.notice} />
      <PageHeader title={`Hi ${profile.name?.split(" ")[0] ?? "there"} 👋`} subtitle={approved.length ? "Here's what's happening in your batch." : "Join a batch to get started."} />

      {approved.length > 0 && (
        <div className="mb-10 grid gap-6 lg:grid-cols-3">
          <div className="space-y-6 lg:col-span-2">
            {approved.map((b) => {
              const pct = summary?.find((s) => s.batch_id === b.id);
              return (
                <div key={b.id} className="grid gap-4 sm:grid-cols-2">
                  <NextSession batch={b} sessions={(sessions ?? []).filter((x) => x.batch_id === b.id)} timeZone={profile.time_zone} />
                  <Link href={`/batches/${b.id}`} className="card block">
                    <p className="eyebrow">{b.tracks?.name}</p>
                    <h3 className="mt-1 font-medium">{b.name}</h3>
                    <p className="muted mt-1">{formatDays(b.days)} · {formatTime(b.start_time_ist)} IST</p>
                    <div className="mt-4 flex items-end justify-between">
                      <div>
                        <p className="muted text-xs">Attendance</p>
                        <p className={`text-2xl font-semibold ${pct?.percent != null && Number(pct.percent) < 75 ? "text-red-600 dark:text-red-400" : ""}`}>{pct?.percent != null ? `${pct.percent}%` : "—"}</p>
                      </div>
                      <span className="text-sm text-brand-600 dark:text-brand-500">Open batch →</span>
                    </div>
                  </Link>
                </div>
              );
            })}

            <section className="card">
              <div className="mb-3 flex items-center justify-between"><h2 className="font-medium">To do</h2><span className="muted">{pending.length} open</span></div>
              {pending.length === 0 ? (
                <p className="muted">You&apos;re all caught up. 🎉</p>
              ) : (
                <ul className="divide-y divide-zinc-100 dark:divide-zinc-800">
                  {pending.slice(0, 6).map((a) => {
                    const overdue = a.due_at && new Date(a.due_at).getTime() < Date.now();
                    return (
                      <li key={a.id}>
                        <Link href={`/batches/${a.batch_id}/assignments/${a.id}`} className="flex items-center justify-between gap-3 py-2.5 hover:text-brand-600">
                          <span className="min-w-0 truncate">{a.is_capstone && "🏁 "}{a.title}</span>
                          <span className={`text-xs whitespace-nowrap ${overdue ? "font-medium text-red-600 dark:text-red-400" : "text-zinc-500"}`}>{overdue ? "Overdue · " : "Due "}{fmtDue(a.due_at, profile.time_zone)}</span>
                        </Link>
                      </li>
                    );
                  })}
                </ul>
              )}
            </section>
          </div>

          <div className="space-y-6">
            <section className="card">
              <h2 className="mb-3 font-medium">Latest notes & recordings</h2>
              {!materials?.length ? <p className="muted">Nothing yet.</p> : (
                <ul className="space-y-2 text-sm">
                  {materials.map((m) => (
                    <li key={m.id} className="flex items-center justify-between gap-2">
                      <a href={m.url ?? `https://drive.google.com/file/d/${m.drive_file_id}/view`} target="_blank" rel="noopener noreferrer" className="min-w-0 truncate hover:underline">{m.type === "recording" ? "🎥" : "📄"} {m.title}</a>
                      <span className="muted text-xs whitespace-nowrap">{timeAgo(m.created_at)}</span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
            {news && news.length > 0 && (
              <section className="space-y-3">
                <div className="flex items-center justify-between"><h2 className="font-medium">Announcements</h2><Link href="/announcements" className="link text-sm">All</Link></div>
                {news.map((a) => <AnnouncementCard key={a.id} a={a} />)}
              </section>
            )}
          </div>
        </div>
      )}

      {openRequests.length > 0 && (
        <section className="mb-10">
          <h2 className="mb-3 text-lg font-medium">My requests</h2>
          <div className="card">
            <table className="table">
              <tbody>
                {openRequests.map((e) => (
                  <tr key={e.id}>
                    <td>{nameOf(e.batch_id)}</td>
                    <td><StatusBadge status={e.status} /></td>
                    <td className="text-right">
                      {e.status === "requested" && (
                        <form action={withdrawRequest}>
                          <input type="hidden" name="enrollment_id" value={e.id} />
                          <button className="btn-ghost">Withdraw</button>
                        </form>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section>
        <h2 className="mb-3 text-lg font-medium">Open batches</h2>
        {catalogueToShow.length === 0 ? (
          <EmptyState title="No other batches are open right now" />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {catalogueToShow.map((b) => {
              const e = enrollmentFor(b.id);
              const full = b.approved_count >= b.capacity;
              return (
                <div key={b.id} className="card flex flex-col">
                  <p className="eyebrow">{b.track_name}</p>
                  <h3 className="mt-1 font-medium">{b.name}</h3>
                  {b.description && <p className="muted mt-1 line-clamp-3">{b.description}</p>}
                  <dl className="mt-3 space-y-1 text-sm text-zinc-600 dark:text-zinc-400">
                    <div>📅 {b.start_date} → {b.end_date}</div>
                    <div>🕘 {formatDays(b.days)} · {formatTime(b.start_time_ist)} IST · {b.duration_min} min</div>
                    <div>👥 {b.approved_count}/{b.capacity} enrolled</div>
                  </dl>
                  <div className="mt-auto pt-4">
                    {e?.status === "requested" ? (
                      <StatusBadge status="requested" label="Request sent" />
                    ) : full ? (
                      <span className="muted">Batch is full</span>
                    ) : (
                      <form action={requestToJoin}>
                        <input type="hidden" name="batch_id" value={b.id} />
                        <button className="btn w-full">Request to join</button>
                      </form>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </Shell>
  );
}
