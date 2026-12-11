// Nightly backup: every table → one Excel workbook + one CSV per table, in ./backup-out/<date>/.
// Old folders beyond KEEP_DAYS are deleted. Run by .github/workflows/nightly-backup.yml, or locally:
//   node --env-file=.env.local scripts/backup.mjs
import fs from "node:fs";
import path from "node:path";
import ExcelJS from "exceljs";
import { createClient } from "@supabase/supabase-js";

const TABLES = ["profiles", "tracks", "track_mentors", "batches", "batch_mentors", "enrollments", "sessions", "attendance",
  "zoom_participants", "materials", "assignments", "submissions", "announcements", "invites", "activity_log", "notification_log"];
const OUT = process.env.BACKUP_DIR ?? "backup-out";
const KEEP_DAYS = Number(process.env.KEEP_DAYS ?? 30);

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL, process.env.SUPABASE_SERVICE_ROLE_KEY, { auth: { persistSession: false } });
const date = new Date().toISOString().slice(0, 10);
const dir = path.join(OUT, date);
fs.mkdirSync(dir, { recursive: true });

const csvCell = (v) => {
  if (v === null || v === undefined) return "";
  const s = typeof v === "object" ? JSON.stringify(v) : String(v);
  return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

const wb = new ExcelJS.Workbook();
for (const t of TABLES) {
  const rows = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from(t).select("*").range(from, from + 999);
    if (error) throw new Error(`${t}: ${error.message}`);
    rows.push(...data);
    if (data.length < 1000) break;
  }
  const cols = rows.length ? Object.keys(rows[0]) : [];
  fs.writeFileSync(path.join(dir, `${t}.csv`), [cols.join(","), ...rows.map((r) => cols.map((c) => csvCell(r[c])).join(","))].join("\n"));
  const ws = wb.addWorksheet(t.slice(0, 31));
  ws.columns = cols.map((c) => ({ header: c, key: c, width: 18 }));
  ws.getRow(1).font = { bold: true };
  for (const r of rows) ws.addRow(Object.fromEntries(cols.map((c) => [c, r[c] !== null && typeof r[c] === "object" ? JSON.stringify(r[c]) : r[c]])));
  console.log(`${t}: ${rows.length}`);
}
await wb.xlsx.writeFile(path.join(dir, `smatech-lms-${date}.xlsx`));

// keep only the last KEEP_DAYS days
const cutoff = Date.now() - KEEP_DAYS * 86400000;
for (const d of fs.readdirSync(OUT)) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(d) && new Date(d).getTime() < cutoff) fs.rmSync(path.join(OUT, d), { recursive: true });
}
console.log("Backup written to", dir);
