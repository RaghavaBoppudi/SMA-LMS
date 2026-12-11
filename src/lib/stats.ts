import "server-only";
import type { createClient } from "@/lib/supabase/server";

type Supa = Awaited<ReturnType<typeof createClient>>;
export const LOW_ATTENDANCE = 75;

export type StudentStats = { percent: number | null; present: number; partial: number; absent: number; counted: number; submitted: number; graded: number; late: number; avgPct: number | null };

/** Per-student attendance and assignment numbers for one batch (managers; RLS decides what is visible). */
export async function batchStudentStats(supabase: Supa, batchId: string) {
  const [{ data: summary }, { data: assignments }] = await Promise.all([
    supabase.from("attendance_summary").select("student_id, sessions_counted, present, partial, absent, percent").eq("batch_id", batchId),
    supabase.from("assignments").select("id, max_marks").eq("batch_id", batchId).eq("published", true),
  ]);
  const max = new Map((assignments ?? []).map((a) => [a.id as string, Number(a.max_marks)]));
  const { data: subs } = max.size
    ? await supabase.from("submissions").select("assignment_id, student_id, marks, is_late").in("assignment_id", [...max.keys()])
    : { data: [] as { assignment_id: string; student_id: string; marks: number | null; is_late: boolean }[] };

  const stats = new Map<string, StudentStats>();
  const get = (id: string) => {
    if (!stats.has(id)) stats.set(id, { percent: null, present: 0, partial: 0, absent: 0, counted: 0, submitted: 0, graded: 0, late: 0, avgPct: null });
    return stats.get(id)!;
  };
  for (const s of summary ?? []) {
    Object.assign(get(s.student_id), { percent: s.percent === null ? null : Number(s.percent), present: s.present, partial: s.partial, absent: s.absent, counted: s.sessions_counted });
  }
  const pctSums = new Map<string, number>();
  for (const s of subs ?? []) {
    const st = get(s.student_id);
    st.submitted++;
    if (s.is_late) st.late++;
    if (s.marks !== null) {
      st.graded++;
      pctSums.set(s.student_id, (pctSums.get(s.student_id) ?? 0) + (100 * Number(s.marks)) / (max.get(s.assignment_id) || 100));
    }
  }
  for (const [id, sum] of pctSums) get(id).avgPct = Math.round(sum / get(id).graded);
  return { stats, published: max.size };
}

export function pctClass(p: number | null) {
  if (p === null) return "text-zinc-400";
  return p < LOW_ATTENDANCE ? "font-medium text-red-600 dark:text-red-400" : "text-emerald-700 dark:text-emerald-400";
}
