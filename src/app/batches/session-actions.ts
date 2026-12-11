"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { notifySessionChanged } from "@/lib/notify";
import { ensureBatchFolder, fileInfo } from "@/lib/drive";
import { redirect } from "next/navigation";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { parseZoomCsv } from "@/lib/attendance";
import { proposeAttendance, recomputeAttendance } from "@/lib/propose";
import { fetchParticipants, zoomConfigured } from "@/lib/zoom";

const go = (path: string, msg: { error?: string; notice?: string }): never => {
  redirect(`${path}?${new URLSearchParams(msg as Record<string, string>)}`);
};
const s = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function generateSessions(fd: FormData) {
  await requireRole("admin", "mentor");
  const batchId = s(fd, "batch_id");
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("generate_sessions", { p_batch_id: batchId });
  revalidatePath(`/batches/${batchId}/sessions`);
  go(`/batches/${batchId}/sessions`, error ? { error: error.message } : { notice: `${data} session(s) added` });
}

export async function updateSession(fd: FormData) {
  await requireRole("admin", "mentor");
  const batchId = s(fd, "batch_id");
  const id = s(fd, "session_id");
  const supabase = await createClient();
  const { error } = await supabase
    .from("sessions")
    .update({
      start_time_ist: s(fd, "start_time_ist"),
      duration_min: s(fd, "duration_min") ? Number(s(fd, "duration_min")) : null,
      zoom_link: s(fd, "zoom_link") || null,
      topic: s(fd, "topic") || null,
      status: s(fd, "status") || "scheduled",
    })
    .eq("id", id)
    .eq("batch_id", batchId);
  if (!error) after(() => notifySessionChanged(id));
  revalidatePath(`/batches/${batchId}`, "layout");
  go(`/batches/${batchId}/sessions`, error ? { error: error.message } : { notice: "Session updated" });
}

export async function addSession(fd: FormData) {
  await requireRole("admin", "mentor");
  const batchId = s(fd, "batch_id");
  const supabase = await createClient();
  const { error } = await supabase.from("sessions").insert({
    batch_id: batchId,
    date: s(fd, "date"),
    start_time_ist: s(fd, "start_time_ist"),
    topic: s(fd, "topic") || null,
  });
  revalidatePath(`/batches/${batchId}/sessions`);
  go(`/batches/${batchId}/sessions`, error ? { error: error.code === "23505" ? "There's already a session on that date." : error.message } : { notice: "Session added" });
}

export async function importZoomCsv(fd: FormData) {
  await requireRole("admin", "mentor");
  const batchId = s(fd, "batch_id");
  const sessionId = s(fd, "session_id");
  const path = `/batches/${batchId}/sessions/${sessionId}`;
  const file = fd.get("file");
  if (!(file instanceof File) || file.size === 0) go(path, { error: "Choose the participants CSV from Zoom." });
  let msg: { error?: string; notice?: string };
  try {
    const participants = parseZoomCsv(await (file as File).text());
    const supabase = await createClient();
    const r = await proposeAttendance(supabase, sessionId, participants, "csv");
    msg = { notice: `Read ${r.participants} participant(s). Check the list, fix any unmatched names, then confirm.` };
  } catch (e) {
    msg = { error: (e as Error).message };
  }
  revalidatePath(path);
  go(path, msg);
}

export async function fetchFromZoom(fd: FormData) {
  await requireRole("admin", "mentor");
  const batchId = s(fd, "batch_id");
  const sessionId = s(fd, "session_id");
  const path = `/batches/${batchId}/sessions/${sessionId}`;
  if (!zoomConfigured()) go(path, { error: "Zoom isn't connected yet. Upload the CSV instead." });
  const supabase = await createClient();
  const { data: session } = await supabase.from("sessions").select("zoom_meeting_uuid").eq("id", sessionId).single();
  if (!session?.zoom_meeting_uuid) go(path, { error: "No Zoom meeting is linked to this session yet. Upload the CSV instead." });
  let msg: { error?: string; notice?: string };
  try {
    const participants = await fetchParticipants(session!.zoom_meeting_uuid as string);
    const r = await proposeAttendance(supabase, sessionId, participants, "zoom");
    msg = { notice: `Fetched ${r.participants} participant(s) from Zoom.` };
  } catch (e) {
    msg = { error: (e as Error).message };
  }
  revalidatePath(path);
  go(path, msg);
}

export async function matchParticipantAction(fd: FormData) {
  await requireRole("admin", "mentor");
  const batchId = s(fd, "batch_id");
  const sessionId = s(fd, "session_id");
  const path = `/batches/${batchId}/sessions/${sessionId}`;
  const supabase = await createClient();
  const { error } = await supabase
    .from("zoom_participants")
    .update({ matched_student_id: s(fd, "student_id") || null })
    .eq("id", s(fd, "participant_id"))
    .eq("session_id", sessionId);
  if (error) go(path, { error: error.message });
  const { data: src } = await supabase.from("zoom_participants").select("source").eq("session_id", sessionId).limit(1).maybeSingle();
  await recomputeAttendance(supabase, sessionId, (src?.source as "zoom" | "csv") ?? "csv");
  revalidatePath(path);
  go(path, { notice: "Matched" });
}

/** Save the mentor's marks for every student and confirm the session. */
export async function confirmAttendance(fd: FormData) {
  const me = await requireRole("admin", "mentor");
  const batchId = s(fd, "batch_id");
  const sessionId = s(fd, "session_id");
  const path = `/batches/${batchId}/sessions/${sessionId}`;
  const supabase = await createClient();
  const { data: existing } = await supabase.from("attendance").select("student_id, source").eq("session_id", sessionId);
  const ids = fd.getAll("student_ids").map(String);
  const now = new Date().toISOString();
  const rows = ids.map((sid) => {
    const prev = existing?.find((e) => e.student_id === sid);
    const status = s(fd, `status_${sid}`);
    return {
      session_id: sessionId,
      student_id: sid,
      status: ["present", "partial", "absent", "excused"].includes(status) ? status : "absent",
      minutes: Number(s(fd, `minutes_${sid}`) || 0),
      source: prev?.source ?? "manual",
      confirmed_by: me.id,
      confirmed_at: now,
    };
  });
  const { error } = rows.length
    ? await supabase.from("attendance").upsert(rows, { onConflict: "session_id,student_id" })
    : { error: null };
  if (!error) await supabase.from("sessions").update({ status: "held" }).eq("id", sessionId);
  revalidatePath(`/batches/${batchId}`, "layout");
  go(path, error ? { error: error.message } : { notice: `Attendance confirmed for ${rows.length} student(s)` });
}

// ---- Materials ---------------------------------------------------------------

export async function addMaterial(fd: FormData) {
  const me = await requireRole("admin", "mentor");
  const batchId = s(fd, "batch_id");
  const path = `/batches/${batchId}/materials`;
  const url = s(fd, "url");
  if (!/^https:\/\//.test(url)) go(path, { error: "Paste a full https:// link (for example a Google Drive share link)." });
  const driveId = url.match(/\/d\/([A-Za-z0-9_-]{10,})/)?.[1] ?? url.match(/[?&]id=([A-Za-z0-9_-]{10,})/)?.[1] ?? null;
  const supabase = await createClient();
  const { error } = await supabase.from("materials").insert({
    batch_id: batchId,
    session_id: s(fd, "session_id") || null,
    type: s(fd, "type") || "note",
    title: s(fd, "title"),
    url,
    drive_file_id: driveId,
    uploaded_by: me.id,
  });
  revalidatePath(path);
  go(path, error ? { error: error.message } : { notice: "Added" });
}

export async function deleteMaterial(fd: FormData) {
  await requireRole("admin", "mentor");
  const batchId = s(fd, "batch_id");
  const supabase = await createClient();
  await supabase.from("materials").delete().eq("id", s(fd, "material_id")).eq("batch_id", batchId);
  revalidatePath(`/batches/${batchId}/materials`);
  go(`/batches/${batchId}/materials`, { notice: "Removed" });
}

/** After a browser→Drive upload finishes: check the file is in this batch's folder, then list it. */
export async function registerDriveUpload(input: { batch_id: string; file_id: string; title: string; type: string; session_id: string | null }) {
  const me = await requireRole("admin", "mentor");
  const supabase = await createClient();
  const { data: ok } = await supabase.rpc("can_manage_batch", { b: input.batch_id });
  if (!ok) return { error: "Not allowed" };
  try {
    const folders = await ensureBatchFolder(input.batch_id);
    const f = await fileInfo(input.file_id);
    if (!f.parents?.some((p) => Object.values(folders).includes(p))) return { error: "That file isn't in this batch's folder." };
    const { error } = await supabase.from("materials").insert({
      batch_id: input.batch_id,
      session_id: input.session_id || null,
      type: ["note", "recording", "other"].includes(input.type) ? input.type : "note",
      title: input.title || f.name,
      drive_file_id: f.id,
      url: f.webViewLink,
      uploaded_by: me.id,
    });
    if (error) return { error: error.message };
    revalidatePath(`/batches/${input.batch_id}/materials`);
    return { ok: true };
  } catch (e) {
    return { error: (e as Error).message };
  }
}
