"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { notifyAnnouncement } from "@/lib/notify";

export async function postAnnouncement(fd: FormData) {
  const me = await requireRole("admin", "mentor");
  const batchId = String(fd.get("batch_id") ?? "") || null;
  const supabase = await createClient();
  const { data, error } = await supabase
    .from("announcements")
    .insert({ batch_id: batchId, title: String(fd.get("title") ?? "").trim(), body: String(fd.get("body") ?? "").trim(), author_id: me.id })
    .select("id")
    .single();
  if (!error && fd.get("email") === "on") after(() => notifyAnnouncement(data!.id));
  revalidatePath("/announcements");
  redirect(`/announcements?${new URLSearchParams(error ? { error: error.message.includes("row-level") ? "You can only post to your own batches." : error.message } : { notice: "Posted" })}`);
}

export async function deleteAnnouncement(fd: FormData) {
  await requireRole("admin", "mentor");
  const supabase = await createClient();
  await supabase.from("announcements").delete().eq("id", String(fd.get("id")));
  revalidatePath("/announcements");
  redirect("/announcements?notice=Deleted");
}
