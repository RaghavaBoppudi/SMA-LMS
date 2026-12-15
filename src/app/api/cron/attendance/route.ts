import { NextResponse, type NextRequest } from "next/server";
import { isMock } from "@/lib/data";
import { syncDue } from "@/lib/attendance";

// Scheduled job (daily on Vercel Hobby, hourly on Pro; see vercel.json) (Vercel Cron, "Authorization: Bearer $CRON_SECRET"): read attendance
// from Zoom for classes that ended in the last three days and aren't synced yet.
export async function GET(req: NextRequest) {
  if (!process.env.CRON_SECRET || req.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) return new NextResponse("Unauthorized", { status: 401 });
  if (isMock()) return NextResponse.json({ ok: true, mock: true });
  return NextResponse.json({ ok: true, ...(await syncDue()) });
}
