export type AttStatus = "present" | "partial" | "absent" | "excused";

export interface Participant {
  name: string;
  email: string | null;
  minutes: number;
}

export interface StudentRef {
  id: string;
  name: string | null;
  email: string;
}

const norm = (s: string) =>
  s.toLowerCase().replace(/\(.*?\)/g, " ").replace(/[^a-z0-9 ]/g, " ").replace(/\s+/g, " ").trim();

/** Match one participant to a student: email first, then exact name, then a unique first+last name match. */
export function matchParticipant(p: Participant, students: StudentRef[]): string | null {
  if (p.email) {
    const byEmail = students.find((s) => s.email.toLowerCase() === p.email!.toLowerCase());
    if (byEmail) return byEmail.id;
  }
  const n = norm(p.name);
  if (!n) return null;
  const exact = students.filter((s) => s.name && norm(s.name) === n);
  if (exact.length === 1) return exact[0].id;
  // "Ravi K" vs "Ravi Kumar", or display name with extra words: first token + first letter of last token
  const toks = n.split(" ");
  const loose = students.filter((s) => {
    if (!s.name) return false;
    const st = norm(s.name).split(" ");
    return st[0] === toks[0] && (toks.length === 1 || st.length === 1 || st[st.length - 1][0] === toks[toks.length - 1][0]);
  });
  return loose.length === 1 ? loose[0].id : null;
}

/** Merge rejoins: one entry per name/email with minutes summed. */
export function mergeParticipants(list: Participant[]): Participant[] {
  const map = new Map<string, Participant>();
  for (const p of list) {
    const key = p.email ? `e:${p.email.toLowerCase()}` : `n:${norm(p.name)}`;
    const cur = map.get(key);
    if (cur) cur.minutes += p.minutes;
    else map.set(key, { ...p, email: p.email || null });
  }
  return [...map.values()];
}

export function statusFor(minutes: number, sessionMinutes: number, threshold: number): AttStatus {
  if (minutes <= 0) return "absent";
  return minutes >= sessionMinutes * threshold ? "present" : "partial";
}

// ---- Zoom CSV ---------------------------------------------------------------

function parseCsv(text: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = "";
  let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"' && text[i + 1] === '"') { field += '"'; i++; }
      else if (c === '"') q = false;
      else field += c;
    } else if (c === '"') q = true;
    else if (c === ",") { row.push(field); field = ""; }
    else if (c === "\n" || c === "\r") {
      if (c === "\r" && text[i + 1] === "\n") i++;
      row.push(field); rows.push(row); row = []; field = "";
    } else field += c;
  }
  if (field || row.length) { row.push(field); rows.push(row); }
  return rows.map((r) => r.map((f) => f.trim()));
}

/** Parses Zoom's participant export (with or without the meeting-info block on top). */
export function parseZoomCsv(text: string): Participant[] {
  const rows = parseCsv(text.replace(/^﻿/, ""));
  const headerIdx = rows.findIndex(
    (r) => r.some((h) => /^name/i.test(h)) && r.some((h) => /duration/i.test(h)),
  );
  if (headerIdx < 0) throw new Error("Couldn't find the participant table. Upload the Participants CSV exported from Zoom.");
  const header = rows[headerIdx].map((h) => h.toLowerCase());
  const col = (re: RegExp) => header.findIndex((h) => re.test(h));
  const iName = col(/^name/);
  const iEmail = col(/e-?mail/);
  const iDur = col(/duration/);
  const out: Participant[] = [];
  for (const r of rows.slice(headerIdx + 1)) {
    if (!r[iName]) continue;
    const minutes = Number(String(r[iDur] ?? "").replace(/[^0-9.]/g, "")) || 0;
    out.push({ name: r[iName], email: iEmail >= 0 && r[iEmail] ? r[iEmail] : null, minutes: Math.round(minutes) });
  }
  return out;
}
