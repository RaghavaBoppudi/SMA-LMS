// Zoom API client for attendance (server only).
//
// Uses a Server-to-Server OAuth app on the SMATech Zoom account:
//   ZOOM_ACCOUNT_ID, ZOOM_CLIENT_ID, ZOOM_CLIENT_SECRET
// Scopes: meeting:read:list_past_instances:admin, meeting:read:list_past_participants:admin
// and, where the account allows it, report:read:list_meeting_participants:admin.
// The report endpoint gives join and leave times and durations; if the app can't
// use it, the past-meeting participants endpoint is used instead.
//
// No import of "server-only" here so the unit tests can run this file directly.

export class ZoomError extends Error {
  status?: number;
  code?: number;
  constructor(message: string, status?: number, code?: number) { super(message); this.status = status; this.code = code; }
}

export type Participant = { name: string; email: string | null; join_time: string | null; leave_time: string | null; seconds: number };
type Fetch = typeof fetch;

export const zoomConfigured = () => !!(process.env.ZOOM_ACCOUNT_ID && process.env.ZOOM_CLIENT_ID && process.env.ZOOM_CLIENT_SECRET);

/** "https://us06web.zoom.us/j/88120044171?pwd=..." -> "88120044171" */
export function meetingIdFrom(url: string | null | undefined) {
  const m = /zoom\.us\/(?:j|w|s)\/(\d{9,12})/.exec(url ?? "");
  return m ? m[1] : null;
}

/** Zoom wants meeting UUIDs that start with "/" or contain "//" encoded twice. */
export const encodeUuid = (u: string) => (u.startsWith("/") || u.includes("//") ? encodeURIComponent(encodeURIComponent(u)) : encodeURIComponent(u));

let cached: { token: string; until: number } | null = null;
export const resetZoomToken = () => { cached = null; };

async function token(f: Fetch, force = false) {
  if (!force && cached && cached.until > Date.now() + 60_000) return cached.token;
  const { ZOOM_ACCOUNT_ID: acc, ZOOM_CLIENT_ID: id, ZOOM_CLIENT_SECRET: secret } = process.env;
  if (!acc || !id || !secret) throw new ZoomError("Zoom isn’t connected yet. Add the Zoom keys to the server settings.");
  const r = await f(`https://zoom.us/oauth/token?grant_type=account_credentials&account_id=${encodeURIComponent(acc)}`, {
    method: "POST",
    headers: { authorization: "Basic " + Buffer.from(`${id}:${secret}`).toString("base64") },
  });
  if (!r.ok) throw new ZoomError("Zoom refused the app’s keys. Check the account ID, client ID and secret.", r.status);
  const j = (await r.json()) as { access_token: string; expires_in: number };
  cached = { token: j.access_token, until: Date.now() + j.expires_in * 1000 };
  return cached.token;
}

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** GET from the Zoom API: refreshes the token once on 401 and backs off on 429 (rate limits). */
async function get<T>(path: string, f: Fetch): Promise<T> {
  let fresh = false;
  for (let attempt = 0; ; attempt++) {
    const r = await f("https://api.zoom.us/v2" + path, { headers: { authorization: "Bearer " + (await token(f, fresh)) } });
    if (r.ok) return (await r.json()) as T;
    if (r.status === 401 && !fresh) { fresh = true; continue; }
    if (r.status === 429 && attempt < 3) {
      const after = Number(r.headers.get("retry-after")) || 2 ** attempt;
      await wait(Math.min(after, 10) * 1000);
      continue;
    }
    let body: { code?: number; message?: string } = {};
    try { body = await r.json(); } catch {}
    throw new ZoomError(body.message || `Zoom error ${r.status}`, r.status, body.code);
  }
}

async function pages<T>(path: string, key: string, f: Fetch): Promise<T[]> {
  const out: T[] = [];
  let next = "";
  for (let i = 0; i < 50; i++) {
    const sep = path.includes("?") ? "&" : "?";
    const j = await get<Record<string, unknown> & { next_page_token?: string }>(`${path}${sep}page_size=300${next ? `&next_page_token=${encodeURIComponent(next)}` : ""}`, f);
    out.push(...((j[key] as T[]) ?? []));
    next = j.next_page_token ?? "";
    if (!next) break;
  }
  return out;
}

type RawP = { name?: string; user_email?: string; email?: string; join_time?: string; leave_time?: string; duration?: number };
const norm = (p: RawP, secondsField: boolean): Participant => {
  const join = p.join_time ?? null, leave = p.leave_time ?? null;
  const byTimes = join && leave ? Math.max(0, (Date.parse(leave) - Date.parse(join)) / 1000) : 0;
  return { name: (p.name ?? "").trim(), email: (p.user_email || p.email || "").trim().toLowerCase() || null, join_time: join, leave_time: leave, seconds: typeof p.duration === "number" ? (secondsField ? p.duration : p.duration * 60) : byTimes };
};

/**
 * Everyone who joined the class that started near `startsAt` on this meeting ID.
 * A recurring meeting has one instance per class; the one whose start is closest
 * (within 2 hours before to 3 hours after) is used. Returns null when Zoom has no
 * record of that class (yet).
 */
export async function classParticipants(meetingId: string, startsAt: string, f: Fetch = fetch): Promise<{ instance: string; participants: Participant[] } | null> {
  const { meetings = [] } = await get<{ meetings?: { uuid: string; start_time: string }[] }>(`/past_meetings/${meetingId}/instances`, f);
  const t = Date.parse(startsAt);
  const near = meetings
    .map((m) => ({ ...m, d: Date.parse(m.start_time) - t }))
    .filter((m) => m.d > -2 * 3600_000 && m.d < 3 * 3600_000)
    .sort((a, b) => Math.abs(a.d) - Math.abs(b.d))[0];
  if (!near) return null;
  const id = encodeUuid(near.uuid);
  try {
    // report: duration in seconds, one row per join
    const rows = await pages<RawP>(`/report/meetings/${id}/participants`, "participants", f);
    return { instance: near.uuid, participants: rows.map((p) => norm(p, true)) };
  } catch (e) {
    if (!(e instanceof ZoomError) || ![400, 403, 404].includes(e.status ?? 0)) throw e;
    // no report access (scope or plan): past-meeting participants instead
    const rows = await pages<RawP>(`/past_meetings/${id}/participants`, "participants", f);
    return { instance: near.uuid, participants: rows.map((p) => norm(p, true)) };
  }
}
