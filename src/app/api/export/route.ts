import { NextResponse, type NextRequest } from "next/server";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { EXPORTS, fetchRows, toCsv, toXlsx } from "@/lib/export";

// GET /api/export?table=enrollments&format=csv   one table
// GET /api/export?format=xlsx                     everything the caller may see, one sheet per table
// add &batch=<id> to limit to one batch. Row access follows the database rules (RLS).
export async function GET(request: NextRequest) {
  const profile = await getProfile();
  if (profile.role === "student") return NextResponse.json({ error: "Not allowed" }, { status: 403 });
  const sp = request.nextUrl.searchParams;
  const table = sp.get("table");
  const batch = sp.get("batch") ?? undefined;
  const format = sp.get("format") === "csv" ? "csv" : "xlsx";
  if (table && !EXPORTS[table]) return NextResponse.json({ error: "Unknown table" }, { status: 400 });

  const db = await createClient();
  const tables = table ? [table] : Object.keys(EXPORTS).filter((t) => !(batch && t === "profiles") && !(profile.role !== "admin" && t === "profiles"));
  const stamp = new Date().toISOString().slice(0, 10);
  const name = `smatech-${table ?? (batch ? "batch" : "all")}-${stamp}`;

  if (format === "csv" && table) {
    const csv = toCsv(await fetchRows(db, table, batch));
    return new NextResponse(csv, { headers: { "Content-Type": "text/csv; charset=utf-8", "Content-Disposition": `attachment; filename="${name}.csv"` } });
  }
  const sheets = [];
  for (const t of tables) sheets.push({ name: EXPORTS[t].label, rows: await fetchRows(db, t, batch) });
  const buf = await toXlsx(sheets);
  return new NextResponse(new Uint8Array(buf), {
    headers: { "Content-Type": "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet", "Content-Disposition": `attachment; filename="${name}.xlsx"` },
  });
}
