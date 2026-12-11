// IST has no daylight saving: UTC+05:30 all year.
const IST_OFFSET_MIN = 330;

export interface SessionLike {
  date: string; // YYYY-MM-DD (IST calendar date)
  start_time_ist: string; // HH:MM[:SS]
  duration_min?: number | null;
}

/** UTC instant when a session starts. */
export function sessionStart(s: SessionLike): Date {
  const [y, mo, d] = s.date.split("-").map(Number);
  const [h, mi] = s.start_time_ist.split(":").map(Number);
  return new Date(Date.UTC(y, mo - 1, d, h, mi) - IST_OFFSET_MIN * 60_000);
}

export function sessionEnd(s: SessionLike, batchDuration: number): Date {
  return new Date(sessionStart(s).getTime() + (s.duration_min ?? batchDuration) * 60_000);
}

/** Today's date in IST as YYYY-MM-DD. */
export function todayIST(now = new Date()): string {
  return new Date(now.getTime() + IST_OFFSET_MIN * 60_000).toISOString().slice(0, 10);
}

/** Join button shows from 15 minutes before start until the end. */
export function canJoin(s: SessionLike, batchDuration: number, now = new Date()) {
  const start = sessionStart(s).getTime();
  return now.getTime() >= start - 15 * 60_000 && now.getTime() <= sessionEnd(s, batchDuration).getTime();
}

export function fmtInZone(d: Date, timeZone: string, opts: Intl.DateTimeFormatOptions = {}) {
  return new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", minute: "2-digit", ...opts }).format(d);
}

/** e.g. "Mon, Jan 5 · 9:30 PM IST (11:00 AM EST)" */
export function describeSession(s: SessionLike, userTz?: string | null) {
  const start = sessionStart(s);
  const day = fmtInZone(start, "Asia/Kolkata", { weekday: "short", month: "short", day: "numeric", hour: undefined, minute: undefined });
  const ist = fmtInZone(start, "Asia/Kolkata");
  if (!userTz || userTz === "Asia/Kolkata") return `${day} · ${ist} IST`;
  const local = fmtInZone(start, userTz, { weekday: "short", timeZoneName: "short" });
  return `${day} · ${ist} IST (${local})`;
}
