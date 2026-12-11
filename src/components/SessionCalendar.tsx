import Link from "next/link";
import type { SessionRow } from "@/components/NextSession";
import { fmtInZone, sessionStart, todayIST } from "@/lib/schedule";

const DOW = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const TONE: Record<string, string> = {
  scheduled: "bg-brand-50 text-brand-700 ring-1 ring-brand-600/20 dark:bg-brand-500/10 dark:text-brand-500",
  held: "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-600/20 dark:bg-emerald-500/10 dark:text-emerald-300",
  cancelled: "bg-zinc-100 text-zinc-400 line-through dark:bg-zinc-800",
};

/** Month grid of sessions. Days are IST calendar days; times show in IST and, if different, the viewer's zone. */
export function SessionCalendar({ sessions, month, baseHref, timeZone, sessionHref }: {
  sessions: SessionRow[]; month: string; baseHref: string; timeZone: string | null; sessionHref?: (s: SessionRow) => string;
}) {
  const [y, m] = month.split("-").map(Number);
  const first = new Date(Date.UTC(y, m - 1, 1));
  const days = new Date(Date.UTC(y, m, 0)).getUTCDate();
  const lead = (first.getUTCDay() + 6) % 7; // Monday first
  const cells: (string | null)[] = [...Array(lead).fill(null)];
  for (let d = 1; d <= days; d++) cells.push(`${month}-${String(d).padStart(2, "0")}`);
  while (cells.length % 7) cells.push(null);
  const byDate = new Map<string, SessionRow[]>();
  for (const s of sessions) byDate.set(s.date, [...(byDate.get(s.date) ?? []), s]);
  const shift = (n: number) => {
    const d = new Date(Date.UTC(y, m - 1 + n, 1));
    return `${d.getUTCFullYear()}-${String(d.getUTCMonth() + 1).padStart(2, "0")}`;
  };
  const today = todayIST();
  const tz = timeZone && timeZone !== "Asia/Kolkata" ? timeZone : null;
  const count = sessions.filter((s) => s.date.startsWith(month) && s.status !== "cancelled").length;

  return (
    <div className="card">
      <div className="mb-4 flex items-center justify-between gap-2">
        <Link href={`${baseHref}&month=${shift(-1)}`} className="btn-ghost" aria-label="Previous month">←</Link>
        <div className="text-center">
          <h2 className="font-semibold">{first.toLocaleDateString("en-IN", { month: "long", year: "numeric", timeZone: "UTC" })}</h2>
          <p className="muted text-xs">{count} session{count === 1 ? "" : "s"}{tz ? ` · times in IST and ${tz.split("/")[1]?.replace("_", " ")}` : " · times in IST"}</p>
        </div>
        <Link href={`${baseHref}&month=${shift(1)}`} className="btn-ghost" aria-label="Next month">→</Link>
      </div>
      <div className="grid grid-cols-7 gap-px overflow-hidden rounded-xl border border-zinc-200 bg-zinc-200 text-sm dark:border-zinc-800 dark:bg-zinc-800">
        {DOW.map((d) => <div key={d} className="bg-zinc-50 py-1.5 text-center text-xs font-medium text-zinc-500 dark:bg-zinc-900">{d}</div>)}
        {cells.map((date, i) => (
          <div key={i} className={`min-h-20 p-1.5 sm:min-h-24 ${date ? "bg-white dark:bg-zinc-950" : "bg-zinc-50 dark:bg-zinc-900/60"}`}>
            {date && (
              <>
                <p className={`mb-1 text-xs ${date === today ? "inline-flex size-5 items-center justify-center rounded-full bg-brand-600 font-semibold text-white" : "text-zinc-500"}`}>
                  {Number(date.slice(8))}
                </p>
                {(byDate.get(date) ?? []).map((s) => {
                  const start = sessionStart(s);
                  const body = (
                    <span className={`block rounded-md px-1.5 py-1 text-[11px] leading-tight ${TONE[s.status] ?? TONE.scheduled}`}>
                      <span className="font-medium">{s.start_time_ist.slice(0, 5)} IST</span>
                      {tz && <span className="hidden sm:block">{fmtInZone(start, tz, { timeZoneName: "short" })}</span>}
                      {s.topic && <span className="hidden truncate sm:block">{s.topic}</span>}
                    </span>
                  );
                  return sessionHref ? <Link key={s.id} href={sessionHref(s)} className="block hover:opacity-80">{body}</Link> : <div key={s.id}>{body}</div>;
                })}
              </>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
