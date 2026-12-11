import { NextResponse, type NextRequest } from "next/server";
import { runDailyReminders } from "@/lib/notify";
import { createAdminClient } from "@/lib/supabase/admin";

// Called once a day by Vercel Cron (vercel.json). Also keeps the free Supabase project awake.
export async function GET(request: NextRequest) {
  if (!process.env.CRON_SECRET || request.headers.get("authorization") !== `Bearer ${process.env.CRON_SECRET}`) {
    return NextResponse.json({ error: "unauthorized" }, { status: 401 });
  }
  await createAdminClient().from("tracks").select("id").limit(1); // keep-alive
  const sent = await runDailyReminders();
  return NextResponse.json({ ok: true, sent });
}
