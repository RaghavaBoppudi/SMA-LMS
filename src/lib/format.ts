// Date, time and size helpers. Times are stored in UTC and always shown in the
// viewer's own time zone.

export const TIME_ZONES = [
  { value: "America/New_York", label: "Eastern" },
  { value: "America/Chicago", label: "Central" },
  { value: "America/Denver", label: "Mountain" },
  { value: "America/Phoenix", label: "Arizona" },
  { value: "America/Los_Angeles", label: "Pacific" },
  { value: "America/Anchorage", label: "Alaska" },
  { value: "Pacific/Honolulu", label: "Hawaii" },
  { value: "Asia/Kolkata", label: "India" },
];
/** Old names some browsers still report (Chrome says Asia/Calcutta). */
const TZ_ALIAS: Record<string, string> = { "Asia/Calcutta": "Asia/Kolkata", "US/Eastern": "America/New_York", "US/Central": "America/Chicago", "US/Mountain": "America/Denver", "US/Pacific": "America/Los_Angeles", "US/Arizona": "America/Phoenix", "US/Alaska": "America/Anchorage", "US/Hawaii": "Pacific/Honolulu" };
export const normTz = (tz: string) => TZ_ALIAS[tz] ?? tz;
export const tzLabel = (tz: string) => TIME_ZONES.find((z) => z.value === normTz(tz))?.label ?? shortZone(tz);
/** "GMT", "CET", "GMT+8": the browser's own short name for zones outside the list above. */
function shortZone(tz: string) {
  try { return new Intl.DateTimeFormat("en-GB", { timeZone: tz, timeZoneName: "short" }).formatToParts(new Date()).find((p) => p.type === "timeZoneName")?.value ?? tz; } catch { return tz.split("/").pop()!.replace(/_/g, " "); }
}

const fmt = (iso: string | Date, tz: string, o: Intl.DateTimeFormatOptions) =>
  new Intl.DateTimeFormat("en-GB", { timeZone: tz, ...o }).format(typeof iso === "string" ? new Date(iso) : iso);

/** "Wed 2 Dec" */
export const fmtDay = (iso: string | Date, tz: string) => fmt(iso, tz, { weekday: "short", day: "numeric", month: "short" }).replace(",", "");
/** "9:30 PM" */
export const fmtTime = (iso: string | Date, tz: string) =>
  new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", minute: "2-digit" }).format(typeof iso === "string" ? new Date(iso) : iso);
/** "Wed 2 Dec · 9:30 PM Eastern" */
export const fmtWhen = (iso: string, tz: string) => `${fmtDay(iso, tz)} · ${fmtTime(iso, tz)} ${tzLabel(tz)}`;
/** "Wed 2 Dec, 11:59 PM" */
export const fmtDue = (iso: string, tz: string) => `${fmtDay(iso, tz)}, ${fmtTime(iso, tz)}`;
/** "16 Nov – 8 Jan" from two yyyy-mm-dd dates */
export const fmtRange = (a: string, b: string) => {
  const d = (x: string) => fmt(x + "T12:00:00Z", "UTC", { day: "numeric", month: "short" });
  return `${d(a)} – ${d(b)}`;
};
/** "8 Jan 2027" */
export const fmtLongDate = (ymd: string) => fmt(ymd.length === 10 ? ymd + "T12:00:00Z" : ymd, "UTC", { day: "numeric", month: "short", year: "numeric" });
/** "Sunday 13 December" */
export const fmtToday = (tz: string) => fmt(new Date(), tz, { weekday: "long", day: "numeric", month: "long" }).replace(",", "");

export function greeting(tz: string) {
  const h = Number(new Intl.DateTimeFormat("en-US", { timeZone: tz, hour: "numeric", hourCycle: "h23" }).format(new Date()));
  return h < 12 ? "Good morning" : h < 17 ? "Good afternoon" : "Good evening";
}

export function relTime(iso: string) {
  const s = (Date.now() - Date.parse(iso)) / 1000;
  if (s < 60) return "Just now";
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  if (s < 86400) return `${Math.round(s / 3600)} h ago`;
  const d = Math.round(s / 86400);
  return d === 1 ? "1 day ago" : `${d} days ago`;
}

/** "Live now" (until the class's length has passed), "Starting in 10 minutes", "Today", "Tomorrow", or null when further out. */
export function startsLabel(iso: string, tz: string, minutes = 120) {
  const ms = Date.parse(iso) - Date.now();
  if (ms < 0 && ms > -minutes * 60_000) return "Live now";
  if (ms >= 0 && ms < 60 * 60_000) return `Starting in ${Math.max(1, Math.round(ms / 60_000))} minutes`;
  const day = (d: Date) => fmt(d, tz, { year: "numeric", month: "2-digit", day: "2-digit" });
  if (day(new Date(iso)) === day(new Date())) return "Today";
  if (day(new Date(iso)) === day(new Date(Date.now() + 86_400_000))) return "Tomorrow";
  return null;
}

export const fmtSize = (b: number | null | undefined) =>
  b == null ? "" : b >= 1_048_576 ? (b / 1_048_576).toFixed(1) + " MB" : Math.max(1, Math.round(b / 1024)) + " KB";

export const initials = (n: string) => (n ? n.split(/\s+/).map((x) => x[0]).slice(0, 2).join("").toUpperCase() : "?");
export const tagColor = (n: string) => `var(--tag-${([...(n || "x")].reduce((a, c) => a + c.charCodeAt(0), 0) % 8) + 1})`;
export const firstName = (n: string) => n.split(" ")[0];
export const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
export const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

/** Convert a wall-clock time in a zone ("2026-12-19", "21:30", "Asia/Kolkata") to a UTC ISO string. */
export function zonedToUtc(ymd: string, hhmm: string, tz: string) {
  const [y, m, d] = ymd.split("-").map(Number);
  const [h, mi] = hhmm.split(":").map(Number);
  const guess = Date.UTC(y, m - 1, d, h, mi);
  const parts = new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(guess));
  const p = Object.fromEntries(parts.map((x) => [x.type, x.value]));
  const asZone = Date.UTC(+p.year, +p.month - 1, +p.day, +p.hour, +p.minute);
  return new Date(guess - (asZone - guess)).toISOString();
}
/** UTC ISO -> { ymd, hhmm } in a zone, for form defaults. */
export function utcToZoned(iso: string, tz: string) {
  const p = Object.fromEntries(new Intl.DateTimeFormat("en-US", { timeZone: tz, year: "numeric", month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).formatToParts(new Date(iso)).map((x) => [x.type, x.value]));
  return { ymd: `${p.year}-${p.month}-${p.day}`, hhmm: `${p.hour}:${p.minute}` };
}

export const WEEKDAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"] as const; // index + 1 = ISO weekday

/** [1,2,3,4,5] -> "Mon–Fri"; [2,4] -> "Tue & Thu"; [1,3,5] -> "Mon, Wed & Fri". */
export function daysText(days: number[]) {
  const d = [...new Set(days)].filter((x) => x >= 1 && x <= 7).sort((a, b) => a - b);
  if (!d.length) return "";
  const runs: number[][] = [];
  for (const x of d) { const r = runs[runs.length - 1]; if (r && x === r[r.length - 1] + 1) r.push(x); else runs.push([x]); }
  const parts = runs.flatMap((r) => (r.length >= 3 ? [`${WEEKDAYS[r[0] - 1]}–${WEEKDAYS[r[r.length - 1] - 1]}`] : r.map((x) => WEEKDAYS[x - 1])));
  return parts.length === 1 ? parts[0] : `${parts.slice(0, -1).join(", ")} & ${parts[parts.length - 1]}`;
}

/** "21:30" -> "9:30 PM" */
export function clock12(hhmm: string) {
  const [h, m] = hhmm.split(":").map(Number);
  return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")} ${h < 12 ? "AM" : "PM"}`;
}

export const scheduleText = (days: number[], hhmm: string) => `${daysText(days)} · ${clock12(hhmm)} IST`;

/** Best effort: read days and time out of an older free-text schedule like "Mon–Fri · 9:30 PM IST". */
export function parseSchedule(text: string): { days: number[]; time: string } | null {
  const [dpart, tpart] = text.split("·").map((x) => x.trim());
  const idx = (w: string) => WEEKDAYS.findIndex((d) => d.toLowerCase() === w.slice(0, 3).toLowerCase()) + 1;
  const days = new Set<number>();
  for (const chunk of (dpart ?? "").split(/,|&|\band\b/)) {
    const [a, b] = chunk.split(/[–-]/).map((x) => idx(x.trim()));
    if (a && b) for (let i = a; i !== b % 7 + 1; i = i % 7 + 1) days.add(i);
    else if (a) days.add(a);
  }
  const m = /(\d{1,2}):(\d{2})\s*(AM|PM)?/i.exec(tpart ?? "");
  if (!days.size || !m) return null;
  const ap = m[3]?.toUpperCase();
  const h = ap ? (Number(m[1]) % 12) + (ap === "PM" ? 12 : 0) : Number(m[1]);
  return { days: [...days].sort((x, y) => x - y), time: `${String(h).padStart(2, "0")}:${m[2]}` };
}

// ---------------- the viewer's own time zone ----------------
// The browser knows its IANA zone (Intl, no permission prompt). The root layout writes it to this cookie,
// the server reads it in getViewer, and every page formats times with it.
export const TZ_COOKIE = "smelearn_tz";
export const COURSE_TZ = "Asia/Kolkata"; // weekly schedules are stored in the course's zone, IST

/** A real IANA zone name, or null. */
export function validTz(tz: string | null | undefined) {
  if (!tz) return null;
  try { const z = normTz(decodeURIComponent(tz)); new Intl.DateTimeFormat("en-US", { timeZone: z }); return z.length <= 64 ? z : null; } catch { return null; }
}

/** Monday 00:00 UTC of the current week, so a weekly slot converts with this week's daylight-saving offsets. */
function weekStart() {
  const n = new Date(); const d = (n.getUTCDay() + 6) % 7;
  return Date.UTC(n.getUTCFullYear(), n.getUTCMonth(), n.getUTCDate() - d);
}

/**
 * Move a weekly slot between zones. Days move with the clock: 7:30 AM IST on Monday is Sunday evening in New York.
 * Returns ISO weekdays and "HH:MM" in the target zone.
 */
export function shiftSlot(days: number[], hhmm: string, from: string, to: string) {
  const out = new Set<number>(); let time = hhmm;
  const ws = weekStart();
  for (const d of days) {
    const ymd = new Date(ws + (d - 1) * 86_400_000).toISOString().slice(0, 10);
    const utc = zonedToUtc(ymd, hhmm, from);
    const wd = new Intl.DateTimeFormat("en-US", { timeZone: to, weekday: "short" }).format(new Date(utc));
    out.add(WEEKDAYS.indexOf(wd as (typeof WEEKDAYS)[number]) + 1);
    time = utcToZoned(utc, to).hhmm;
  }
  return { days: [...out].sort((x, y) => x - y), time };
}

/** True where clocks change during the year. IST never does, so a weekly class there moves by an hour. */
export function changesClocks(tz: string) {
  const y = new Date().getUTCFullYear();
  const hhmm = (m: number) => utcToZoned(new Date(Date.UTC(y, m, 1, 12)).toISOString(), tz).hhmm;
  return hhmm(0) !== hhmm(6);
}

/** A course's weekly slot as someone in `tz` lives it: { days: "Mon–Fri", time: "10:00 AM Central" }. */
export function localSlot(days: number[], hhmm: string | null, tz: string) {
  if (!days.length || !hhmm) return null;
  const s = shiftSlot(days, hhmm, COURSE_TZ, tz);
  return { days: daysText(s.days), time: `${clock12(s.time)} ${tzLabel(tz)}` };
}

/** The course's schedule in the viewer's zone, split for layouts that lead with the time. Falls back to the stored text. */
export function courseSlot(c: { meet_days: number[]; meet_time: string | null; schedule_text: string }, tz: string) {
  const p = c.meet_time ? { days: c.meet_days, time: c.meet_time.slice(0, 5) } : parseSchedule(c.schedule_text ?? "");
  const l = p && localSlot(p.days, p.time, tz);
  if (l) return l;
  const [days, ...rest] = (c.schedule_text ?? "").split(" · ");
  return rest.length ? { days, time: rest.join(" · ") } : { days: "", time: days };
}
/** "Mon–Fri · 10:00 AM Central" in the viewer's zone. */
export const courseWhen = (c: Parameters<typeof courseSlot>[0], tz: string) => { const s = courseSlot(c, tz); return [s.days, s.time].filter(Boolean).join(" · "); };
