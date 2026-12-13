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
export const tzLabel = (tz: string) => TIME_ZONES.find((z) => z.value === tz)?.label ?? tz.split("/").pop()!.replace(/_/g, " ");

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

/** "Starting in 10 minutes", "Today", "Tomorrow", or null when further out. */
export function startsLabel(iso: string, tz: string) {
  const ms = Date.parse(iso) - Date.now();
  if (ms < 0 && ms > -2 * 3600_000) return "Live now";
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
