import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { matchParticipant, mergeParticipants, statusFor, type Participant } from "@/lib/attendance";

type Source = "zoom" | "csv";

/**
 * Store a Zoom participant list for a session and propose attendance for every approved student.
 * Proposed rows are unconfirmed until the mentor confirms them.
 */
export async function proposeAttendance(db: SupabaseClient, sessionId: string, raw: Participant[], source: Source) {
  const { data: session, error: sErr } = await db
    .from("sessions")
    .select("id, batch_id, duration_min, batches(duration_min, present_threshold)")
    .eq("id", sessionId)
    .single<{ id: string; batch_id: string; duration_min: number | null; batches: { duration_min: number; present_threshold: number } }>();
  if (sErr || !session) throw new Error(sErr?.message ?? "Session not found");

  const { data: enr } = await db
    .from("enrollments")
    .select("profiles!enrollments_student_id_fkey(id, name, email)")
    .eq("batch_id", session.batch_id)
    .eq("status", "approved")
    .returns<{ profiles: { id: string; name: string | null; email: string } }[]>();
  const students = (enr ?? []).map((e) => e.profiles).filter(Boolean);

  const merged = mergeParticipants(raw);
  await db.from("zoom_participants").delete().eq("session_id", sessionId);
  if (merged.length) {
    const { error } = await db.from("zoom_participants").insert(
      merged.map((p) => ({
        session_id: sessionId,
        name: p.name,
        email: p.email,
        minutes: p.minutes,
        matched_student_id: matchParticipant(p, students),
        source,
      })),
    );
    if (error) throw new Error(error.message);
  }
  await recomputeAttendance(db, sessionId, source);
  return { participants: merged.length, students: students.length };
}

/** Rebuild unconfirmed attendance from stored participants (after a CSV/API import or a manual match). */
export async function recomputeAttendance(db: SupabaseClient, sessionId: string, source: Source = "csv") {
  const { data: session } = await db
    .from("sessions")
    .select("id, batch_id, duration_min, batches(duration_min, present_threshold)")
    .eq("id", sessionId)
    .single<{ id: string; batch_id: string; duration_min: number | null; batches: { duration_min: number; present_threshold: number } }>();
  if (!session) return;
  const total = session.duration_min ?? session.batches.duration_min;

  const [{ data: parts }, { data: enr }, { data: existing }] = await Promise.all([
    db.from("zoom_participants").select("matched_student_id, minutes").eq("session_id", sessionId),
    db.from("enrollments").select("student_id").eq("batch_id", session.batch_id).eq("status", "approved"),
    db.from("attendance").select("student_id, status, source").eq("session_id", sessionId),
  ]);

  const minutes = new Map<string, number>();
  for (const p of parts ?? []) {
    if (p.matched_student_id) minutes.set(p.matched_student_id, (minutes.get(p.matched_student_id) ?? 0) + p.minutes);
  }
  const rows = (enr ?? [])
    // keep a mentor's "excused" marks
    .filter((e) => !(existing ?? []).some((a) => a.student_id === e.student_id && a.status === "excused"))
    .map((e) => {
      const m = Math.min(minutes.get(e.student_id) ?? 0, total);
      return {
        session_id: sessionId,
        student_id: e.student_id,
        minutes: m,
        status: statusFor(m, total, Number(session.batches.present_threshold)),
        source,
        confirmed_by: null,
        confirmed_at: null,
      };
    });
  if (rows.length) {
    const { error } = await db.from("attendance").upsert(rows, { onConflict: "session_id,student_id" });
    if (error) throw new Error(error.message);
  }
}
