import { NextResponse, type NextRequest } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";
import { fetchParticipants, urlValidationResponse, verifyWebhook, zoomConfigured } from "@/lib/zoom";
import { proposeAttendance } from "@/lib/propose";
import { todayIST } from "@/lib/schedule";

// Zoom calls this when a meeting ends (Event Subscriptions > Meeting > End Meeting).
export async function POST(request: NextRequest) {
  const body = await request.text();
  if (!verifyWebhook(body, request.headers.get("x-zm-request-timestamp"), request.headers.get("x-zm-signature"))) {
    return NextResponse.json({ error: "bad signature" }, { status: 401 });
  }
  const event = JSON.parse(body) as {
    event: string;
    payload: { plainToken?: string; object?: { id: number | string; uuid: string; start_time?: string } };
  };

  if (event.event === "endpoint.url_validation" && event.payload.plainToken) {
    return NextResponse.json(urlValidationResponse(event.payload.plainToken));
  }
  if (event.event !== "meeting.ended" || !event.payload.object) return NextResponse.json({ ok: true });

  const { id, uuid, start_time } = event.payload.object;
  const db = createAdminClient();
  const meetingId = String(id).replace(/\s/g, "");
  const { data: batch } = await db.from("batches").select("id, start_time_ist").eq("zoom_meeting_id", meetingId).maybeSingle();
  if (!batch) return NextResponse.json({ ok: true, ignored: "no batch for this meeting" });

  const date = todayIST(start_time ? new Date(start_time) : new Date());
  let { data: session } = await db.from("sessions").select("id").eq("batch_id", batch.id).eq("date", date).maybeSingle();
  if (!session) {
    const ins = await db.from("sessions").insert({ batch_id: batch.id, date, start_time_ist: batch.start_time_ist }).select("id").single();
    session = ins.data;
  }
  if (!session) return NextResponse.json({ error: "could not create session" }, { status: 500 });
  await db.from("sessions").update({ zoom_meeting_uuid: uuid }).eq("id", session.id);

  if (zoomConfigured()) {
    try {
      const participants = await fetchParticipants(uuid);
      await proposeAttendance(db, session.id, participants, "zoom");
      await db.from("activity_log").insert({ action: "zoom_import", entity: "sessions", entity_id: session.id, details: { count: participants.length } });
    } catch (e) {
      // Report may not be ready yet; the mentor can press "Fetch from Zoom" on the session page.
      await db.from("activity_log").insert({ action: "zoom_import_failed", entity: "sessions", entity_id: session.id, details: { error: String(e) } });
    }
  }
  return NextResponse.json({ ok: true });
}
