import type { SupabaseClient } from "@supabase/supabase-js";

/**
 * Clears uploads abandoned mid-way: files still "pending" a day after the server
 * reserved them (the student closed the tab before the upload finished). Removes
 * the stored objects and their rows, and the empty submission a first attempt
 * leaves behind. Needs the administrative (service role) client. Returns the
 * number of files removed.
 */
export async function cleanAbandonedUploads(sb: SupabaseClient, olderThanMs = 864e5): Promise<number> {
  const cutoff = new Date(Date.now() - olderThanMs).toISOString();
  const { data: stale } = await sb.from("submission_files").select("id, submission_id, storage_path")
    .eq("check_status", "pending").lt("created_at", cutoff).limit(1000);
  if (!stale?.length) return 0;
  await sb.storage.from("submissions").remove(stale.map((f) => f.storage_path));
  await sb.from("submission_files").delete().in("id", stale.map((f) => f.id));
  const sids = [...new Set(stale.map((f) => f.submission_id))];
  const { data: empty } = await sb.from("submissions").select("id").in("id", sids).eq("current_version", 0);
  for (const e of empty ?? []) {
    const { count } = await sb.from("submission_files").select("id", { count: "exact", head: true }).eq("submission_id", e.id);
    if (!count) await sb.from("submissions").delete().eq("id", e.id);
  }
  return stale.length;
}
