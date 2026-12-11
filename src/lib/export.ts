import "server-only";
import ExcelJS from "exceljs";
import type { SupabaseClient } from "@supabase/supabase-js";

// Readable column sets per table. RLS on the caller's client decides which rows they get.
export const EXPORTS: Record<string, { label: string; select: string; batchCol?: string; flatten?: (r: Record<string, unknown>) => Record<string, unknown> }> = {
  profiles: { label: "Users", select: "name, email, role, status, phone, time_zone, github_profile, repo_url, created_at" },
  batches: { label: "Batches", select: "name, status, start_date, end_date, days, start_time_ist, duration_min, capacity, zoom_link, zoom_meeting_id, tracks(name), id", batchCol: "id",
    flatten: ({ tracks, ...r }) => ({ track: (tracks as { name: string } | null)?.name, ...r }) },
  enrollments: { label: "Enrollments", select: "status, created_at, decided_at, batches(name), profiles!enrollments_student_id_fkey(name, email, repo_url), batch_id", batchCol: "batch_id",
    flatten: ({ batches, profiles, ...r }) => ({ batch: (batches as { name: string })?.name, student: (profiles as { name: string })?.name, email: (profiles as { email: string })?.email, repo: (profiles as { repo_url: string })?.repo_url, ...r }) },
  sessions: { label: "Sessions", select: "date, start_time_ist, duration_min, topic, status, zoom_link, batches(name), batch_id", batchCol: "batch_id",
    flatten: ({ batches, ...r }) => ({ batch: (batches as { name: string })?.name, ...r }) },
  attendance: { label: "Attendance", select: "status, minutes, source, confirmed_at, sessions!inner(date, batch_id, batches(name)), profiles!attendance_student_id_fkey(name, email)", batchCol: "sessions.batch_id",
    flatten: ({ sessions, profiles, ...r }) => { const s = sessions as { date: string; batches: { name: string } }; const p = profiles as { name: string; email: string }; return { batch: s?.batches?.name, date: s?.date, student: p?.name, email: p?.email, ...r }; } },
  attendance_summary: { label: "Attendance %", select: "percent, present, partial, absent, sessions_counted, batch_id, student_id", batchCol: "batch_id" },
  materials: { label: "Materials", select: "title, type, url, created_at, batches(name), batch_id", batchCol: "batch_id",
    flatten: ({ batches, ...r }) => ({ batch: (batches as { name: string })?.name, ...r }) },
  assignments: { label: "Assignments", select: "title, is_capstone, published, due_at, max_marks, batches(name), batch_id", batchCol: "batch_id",
    flatten: ({ batches, ...r }) => ({ batch: (batches as { name: string })?.name, ...r }) },
  submissions: { label: "Submissions", select: "repo_url, note, submitted_at, is_late, marks, feedback, graded_at, assignments!inner(title, max_marks, batch_id), profiles!submissions_student_id_fkey(name, email)", batchCol: "assignments.batch_id",
    flatten: ({ assignments, profiles, ...r }) => { const a = assignments as { title: string; max_marks: number }; const p = profiles as { name: string; email: string }; return { assignment: a?.title, max_marks: a?.max_marks, student: p?.name, email: p?.email, ...r }; } },
  announcements: { label: "Announcements", select: "title, body, created_at, batch_id", batchCol: "batch_id" },
};

export async function fetchRows(db: SupabaseClient, table: string, batchId?: string) {
  const def = EXPORTS[table];
  let q = db.from(table).select(def.select).limit(50000);
  if (batchId) {
    if (!def.batchCol) return [];
    q = q.eq(def.batchCol, batchId);
  }
  const { data, error } = await q;
  if (error) throw new Error(`${table}: ${error.message}`);
  return ((data ?? []) as unknown as Record<string, unknown>[]).map((r) => {
    const flat = def.flatten ? def.flatten(r) : r;
    for (const k of Object.keys(flat)) if (Array.isArray(flat[k])) flat[k] = (flat[k] as unknown[]).join(",");
    return flat;
  });
}

export function toCsv(rows: Record<string, unknown>[]) {
  if (!rows.length) return "";
  const cols = Object.keys(rows[0]);
  const cell = (v: unknown) => {
    const s = v === null || v === undefined ? "" : String(v);
    return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
  };
  return [cols.join(","), ...rows.map((r) => cols.map((c) => cell(r[c])).join(","))].join("\n");
}

export async function toXlsx(sheets: { name: string; rows: Record<string, unknown>[] }[]) {
  const wb = new ExcelJS.Workbook();
  wb.creator = "SMATech LMS";
  for (const s of sheets) {
    const ws = wb.addWorksheet(s.name.slice(0, 31));
    const cols = s.rows.length ? Object.keys(s.rows[0]) : ["(empty)"];
    ws.columns = cols.map((c) => ({ header: c, key: c, width: Math.min(40, Math.max(12, c.length + 2)) }));
    ws.getRow(1).font = { bold: true };
    ws.views = [{ state: "frozen", ySplit: 1 }];
    for (const r of s.rows) ws.addRow(r);
  }
  return Buffer.from(await wb.xlsx.writeBuffer());
}
