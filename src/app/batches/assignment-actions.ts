"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import { after } from "next/server";
import { requireRole } from "@/lib/auth";
import { createClient } from "@/lib/supabase/server";
import { CAPSTONE_RUBRIC, istLocalToIso, type RubricLine } from "@/lib/rubric";
import { notifyAssignmentPublished, notifyGrade } from "@/lib/notify";

const go = (path: string, msg: { error?: string; notice?: string }): never => {
  redirect(`${path}?${new URLSearchParams(msg as Record<string, string>)}`);
};
const s = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

export async function saveAssignment(fd: FormData) {
  const me = await requireRole("admin", "mentor");
  const batchId = s(fd, "batch_id");
  const id = s(fd, "assignment_id");
  const isCapstone = fd.get("is_capstone") === "on";
  const publish = fd.get("publish") === "on";
  const maxMarks = Number(s(fd, "max_marks") || (isCapstone ? 100 : 10));
  // capstone: rubric lines scaled to max marks; other assignments: optional custom lines "Label:points" per line
  let rubric: RubricLine[] | null = null;
  const custom = s(fd, "rubric_lines");
  if (isCapstone && !custom) {
    const scale = maxMarks / CAPSTONE_RUBRIC.reduce((t, l) => t + l.max, 0);
    rubric = CAPSTONE_RUBRIC.map((l) => ({ ...l, max: Math.round(l.max * scale * 10) / 10 }));
  } else if (custom) {
    rubric = custom.split("\n").map((line, i) => {
      const [label, pts] = line.split(":");
      return { key: `l${i}`, label: label.trim(), max: Number(pts) || 0 };
    }).filter((l) => l.label);
  }
  const row = {
    batch_id: batchId,
    title: s(fd, "title"),
    instructions: s(fd, "instructions") || null,
    attachment_url: s(fd, "attachment_url") || null,
    due_at: istLocalToIso(s(fd, "due_at")),
    max_marks: rubric?.length ? rubric.reduce((t, l) => t + l.max, 0) : maxMarks,
    is_capstone: isCapstone,
    rubric,
    topic_tags: fd.getAll("topic_tags").map(String),
    allow_resubmit: fd.get("allow_resubmit") === "on",
  };
  const supabase = await createClient();
  let assignmentId = id;
  let wasPublished = false;
  if (id) {
    const { data: prev } = await supabase.from("assignments").select("published").eq("id", id).single();
    wasPublished = Boolean(prev?.published);
    const { error } = await supabase.from("assignments").update({ ...row, ...(publish && !wasPublished ? { published: true, published_at: new Date().toISOString() } : {}) }).eq("id", id);
    if (error) go(`/batches/${batchId}/assignments/${id}/edit`, { error: error.message });
  } else {
    const { data, error } = await supabase
      .from("assignments")
      .insert({ ...row, created_by: me.id, published: publish, published_at: publish ? new Date().toISOString() : null })
      .select("id")
      .single();
    if (error) go(`/batches/${batchId}/assignments/new`, { error: error.message });
    assignmentId = data!.id;
  }
  if (publish && !wasPublished) after(() => notifyAssignmentPublished(assignmentId));
  revalidatePath(`/batches/${batchId}/assignments`);
  go(`/batches/${batchId}/assignments/${assignmentId}`, { notice: publish && !wasPublished ? "Published. Students have been notified." : "Saved" });
}

export async function publishAssignment(fd: FormData) {
  await requireRole("admin", "mentor");
  const batchId = s(fd, "batch_id");
  const id = s(fd, "assignment_id");
  const supabase = await createClient();
  const { error } = await supabase.from("assignments").update({ published: true, published_at: new Date().toISOString() }).eq("id", id).eq("published", false);
  if (!error) after(() => notifyAssignmentPublished(id));
  revalidatePath(`/batches/${batchId}/assignments`);
  go(`/batches/${batchId}/assignments/${id}`, error ? { error: error.message } : { notice: "Published. Students have been notified." });
}

export async function deleteAssignment(fd: FormData) {
  await requireRole("admin", "mentor");
  const batchId = s(fd, "batch_id");
  const supabase = await createClient();
  const { error } = await supabase.from("assignments").delete().eq("id", s(fd, "assignment_id"));
  revalidatePath(`/batches/${batchId}/assignments`);
  go(`/batches/${batchId}/assignments`, error ? { error: error.message } : { notice: "Assignment deleted" });
}

export async function submitWork(fd: FormData) {
  const me = await requireRole("student");
  const batchId = s(fd, "batch_id");
  const aid = s(fd, "assignment_id");
  const path = `/batches/${batchId}/assignments/${aid}`;
  const repo = s(fd, "repo_url");
  if (!/^https:\/\/(www\.)?github\.com\/[^/\s]+\/[^\s]+$/.test(repo)) go(path, { error: "Submit a GitHub link to your repo or folder, like https://github.com/you/repo/tree/main/week3" });
  const supabase = await createClient();
  const { error } = await supabase
    .from("submissions")
    .upsert({ assignment_id: aid, student_id: me.id, repo_url: repo, note: s(fd, "note") || null }, { onConflict: "assignment_id,student_id" });
  revalidatePath(path);
  go(path, error ? { error: error.message.includes("row-level") ? "This assignment can't be resubmitted after grading." : error.message } : { notice: "Submitted. Your mentor will review it." });
}

export async function gradeSubmission(fd: FormData) {
  const me = await requireRole("admin", "mentor");
  const batchId = s(fd, "batch_id");
  const aid = s(fd, "assignment_id");
  const path = `/batches/${batchId}/assignments/${aid}`;
  const supabase = await createClient();
  const { data: a } = await supabase.from("assignments").select("rubric, max_marks").eq("id", aid).single();
  const rubric = (a?.rubric as RubricLine[] | null) ?? null;
  let marks: number | null;
  let rubricScores: Record<string, number> | null = null;
  if (rubric?.length) {
    rubricScores = {};
    for (const l of rubric) {
      const v = s(fd, `r_${l.key}`);
      if (v !== "") rubricScores[l.key] = Math.min(l.max, Math.max(0, Number(v)));
    }
    marks = Object.values(rubricScores).reduce((t, v) => t + v, 0);
  } else {
    marks = s(fd, "marks") === "" ? null : Math.min(Number(a?.max_marks ?? 100), Math.max(0, Number(s(fd, "marks"))));
  }
  const submissionId = s(fd, "submission_id");
  const { error } = await supabase
    .from("submissions")
    .update({ marks, rubric_scores: rubricScores, feedback: s(fd, "feedback") || null, graded_by: me.id, graded_at: new Date().toISOString() })
    .eq("id", submissionId);
  if (!error) after(() => notifyGrade(submissionId));
  revalidatePath(path);
  go(path, error ? { error: error.message } : { notice: "Grade saved. The student has been notified." });
}
