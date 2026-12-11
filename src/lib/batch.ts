import "server-only";
import { notFound } from "next/navigation";
import { getProfile } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import type { Batch } from "@/lib/types";

export type BatchWithTrack = Batch & { tracks: { name: string } | null };

/** Loads a batch the current user may see (RLS), or 404s. */
export async function loadBatch(id: string) {
  const profile = await getProfile();
  const supabase = await createClient();
  const { data: batch } = await supabase.from("batches").select("*, tracks(name)").eq("id", id).maybeSingle<BatchWithTrack>();
  if (!batch) notFound();
  const { data: mentorLinks } = await supabase.from("batch_mentors").select("mentor_id").eq("batch_id", id);
  const mentorIds = (mentorLinks ?? []).map((m) => m.mentor_id as string);
  const manages = profile.role === "admin" || mentorIds.includes(profile.id);
  return { profile, supabase, batch, manages, mentorIds };
}

/** Approved students of a batch (managers only; RLS hides others' profiles from students). */
export async function approvedStudents(supabase: Awaited<ReturnType<typeof createClient>>, batchId: string) {
  const { data } = await supabase
    .from("enrollments")
    .select("profiles!enrollments_student_id_fkey(id, name, email, time_zone, repo_url)")
    .eq("batch_id", batchId)
    .eq("status", "approved")
    .returns<{ profiles: { id: string; name: string | null; email: string; time_zone: string | null; repo_url: string | null } }[]>();
  return (data ?? []).map((r) => r.profiles).filter(Boolean).sort((a, b) => (a.name ?? a.email).localeCompare(b.name ?? b.email));
}
