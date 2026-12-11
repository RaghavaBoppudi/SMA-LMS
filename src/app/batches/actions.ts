"use server";

import { revalidatePath } from "next/cache";
import { after } from "next/server";
import { notifyBatchLinkChanged, notifyEnrollment } from "@/lib/notify";
import { ensureBatchFolder, getDriveState, syncDriveAccess } from "@/lib/drive";
import { redirect } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { requireRole } from "@/lib/auth";
import type { BatchStatus, EnrollmentStatus } from "@/lib/types";

const back = (path: string, msg: { error?: string; notice?: string }) => {
  const q = new URLSearchParams(msg as Record<string, string>).toString();
  redirect(`${path}?${q}`);
};

// ---- Student ---------------------------------------------------------------

export async function requestToJoin(formData: FormData) {
  const profile = await requireRole("student");
  const batchId = String(formData.get("batch_id"));
  const supabase = await createClient();
  // Clear an earlier rejected/removed request so the student can ask again.
  await supabase.from("enrollments").delete().eq("batch_id", batchId).eq("student_id", profile.id).in("status", ["rejected", "removed"]);
  const { error } = await supabase.from("enrollments").insert({ batch_id: batchId, student_id: profile.id });
  revalidatePath("/student");
  if (error) back("/student", { error: error.code === "23505" ? "You already asked to join this batch." : error.message });
  back("/student", { notice: "Request sent. You'll get access once your mentor approves it." });
}

export async function withdrawRequest(formData: FormData) {
  const profile = await requireRole("student");
  const supabase = await createClient();
  await supabase.from("enrollments").delete().eq("id", String(formData.get("enrollment_id"))).eq("student_id", profile.id).eq("status", "requested");
  revalidatePath("/student");
}

// ---- Admin / mentor --------------------------------------------------------

export async function createBatch(formData: FormData) {
  await requireRole("admin", "mentor");
  const days = formData.getAll("days").map(Number).filter((d) => d >= 1 && d <= 7);
  const f = (k: string) => String(formData.get(k) ?? "").trim();
  const supabase = await createClient();
  const { data, error } = await supabase.rpc("create_batch", {
    p_track_id: f("track_id"),
    p_name: f("name"),
    p_description: f("description") || null,
    p_start_date: f("start_date"),
    p_end_date: f("end_date"),
    p_days: days.length ? days : [1, 2, 3, 4, 5],
    p_start_time_ist: f("start_time_ist") || "21:30",
    p_duration_min: Number(f("duration_min") || 90),
    p_capacity: Number(f("capacity") || 100),
    p_status: (f("status") || "draft") as BatchStatus,
    p_mentor_ids: formData.getAll("mentor_ids").map(String),
  });
  if (error) back("/admin/batches/new", { error: error.message });
  after(async () => {
    if (await getDriveState()) await ensureBatchFolder(String(data)).catch((e) => console.error("[drive]", e));
  });
  revalidatePath("/admin");
  revalidatePath("/mentor");
  redirect(`/batches/${data}?notice=Batch+created`);
}

export async function updateBatch(formData: FormData) {
  await requireRole("admin", "mentor");
  const id = String(formData.get("batch_id"));
  const f = (k: string) => String(formData.get(k) ?? "").trim();
  const supabase = await createClient();
  const { data: before } = await supabase.from("batches").select("zoom_link").eq("id", id).single();
  const newLink = f("zoom_link") || null;
  const { error } = await supabase
    .from("batches")
    .update({
      name: f("name"),
      description: f("description") || null,
      status: f("status") as BatchStatus,
      start_date: f("start_date"),
      end_date: f("end_date"),
      start_time_ist: f("start_time_ist"),
      duration_min: Number(f("duration_min")),
      capacity: Number(f("capacity")),
      zoom_link: newLink,
      zoom_meeting_id: f("zoom_meeting_id") || null,
    })
    .eq("id", id);
  if (!error && newLink && newLink !== before?.zoom_link) after(() => notifyBatchLinkChanged(id, newLink));
  revalidatePath(`/batches/${id}`);
  back(`/batches/${id}`, error ? { error: error.message } : { notice: "Batch saved" });
}

export async function decideEnrollments(formData: FormData) {
  await requireRole("admin", "mentor");
  const batchId = String(formData.get("batch_id"));
  const status = String(formData.get("decision")) as EnrollmentStatus;
  const ids = formData.getAll("enrollment_ids").map(String);
  if (!["approved", "rejected", "removed"].includes(status)) back(`/batches/${batchId}`, { error: "Unknown action" });
  if (!ids.length) back(`/batches/${batchId}`, { error: "Select at least one student" });

  const supabase = await createClient();
  let done = 0;
  let lastError = "";
  const okIds: string[] = [];
  // One at a time so the capacity check in the database applies to each approval.
  for (const id of ids) {
    const { error } = await supabase.from("enrollments").update({ status }).eq("id", id).eq("batch_id", batchId);
    if (error) lastError = error.message;
    else {
      done++;
      okIds.push(id);
    }
  }
  if (okIds.length) {
    after(async () => {
      await syncDriveAccess(okIds);
      await notifyEnrollment(okIds, status);
    });
  }
  revalidatePath(`/batches/${batchId}`);
  back(`/batches/${batchId}`, lastError ? { error: `${done} updated. ${lastError}` } : { notice: `${done} student(s) ${status}` });
}

// ---- Admin only ------------------------------------------------------------

export async function createTrack(formData: FormData) {
  await requireRole("admin");
  const supabase = await createClient();
  const { error } = await supabase.from("tracks").insert({
    name: String(formData.get("name") ?? "").trim(),
    description: String(formData.get("description") ?? "").trim() || null,
  });
  revalidatePath("/admin/tracks");
  back("/admin/tracks", error ? { error: error.message } : { notice: "Track added" });
}

export async function setTrackMentor(formData: FormData) {
  await requireRole("admin");
  const supabase = await createClient();
  const track_id = String(formData.get("track_id"));
  const mentor_id = String(formData.get("mentor_id"));
  const { error } =
    formData.get("op") === "remove"
      ? await supabase.from("track_mentors").delete().eq("track_id", track_id).eq("mentor_id", mentor_id)
      : await supabase.from("track_mentors").insert({ track_id, mentor_id });
  revalidatePath("/admin/tracks");
  back("/admin/tracks", error ? { error: error.message } : { notice: "Saved" });
}

export async function setBatchMentor(formData: FormData) {
  await requireRole("admin");
  const supabase = await createClient();
  const batch_id = String(formData.get("batch_id"));
  const mentor_id = String(formData.get("mentor_id"));
  const { error } =
    formData.get("op") === "remove"
      ? await supabase.from("batch_mentors").delete().eq("batch_id", batch_id).eq("mentor_id", mentor_id)
      : await supabase.from("batch_mentors").insert({ batch_id, mentor_id });
  revalidatePath(`/batches/${batch_id}`);
  back(`/batches/${batch_id}`, error ? { error: error.message } : { notice: "Mentors updated" });
}

export async function updateUser(formData: FormData) {
  const me = await requireRole("admin");
  const id = String(formData.get("user_id"));
  if (id === me.id) back("/admin/users", { error: "You can't change your own role or status." });
  const supabase = await createClient();
  const { error } = await supabase
    .from("profiles")
    .update({ role: String(formData.get("role")), status: String(formData.get("status")) })
    .eq("id", id);
  // Deactivated users fail every RLS check immediately (status <> 'inactive'), and are signed out on their next page load.
  // Their Drive access follows (removed when inactive, restored when re-activated).
  if (!error) {
    const { data: enr } = await supabase.from("enrollments").select("id").eq("student_id", id);
    if (enr?.length) after(() => syncDriveAccess(enr.map((e) => e.id)));
  }
  revalidatePath("/admin/users");
  back("/admin/users", error ? { error: error.message } : { notice: "User updated" });
}

export async function inviteUser(formData: FormData) {
  const me = await requireRole("admin");
  const email = String(formData.get("email") ?? "").trim().toLowerCase();
  const role = String(formData.get("role") ?? "mentor");
  const supabase = await createClient();
  const { error } = await supabase.from("invites").upsert({ email, role, invited_by: me.id }, { onConflict: "email" });
  revalidatePath("/admin/users");
  back("/admin/users", error ? { error: error.message } : { notice: `${email} can now sign in as ${role}.` });
}

