import Link from "next/link";
import { EmptyState, Flash, Shell, StatusBadge } from "@/components/Shell";
import { BatchHeader } from "@/components/BatchHeader";
import { loadBatch } from "@/lib/batch";
import { fmtDue } from "@/lib/rubric";

type A = { id: string; title: string; due_at: string | null; max_marks: number; is_capstone: boolean; published: boolean; topic_tags: string[] };
type Sub = { assignment_id: string; student_id: string; is_late: boolean; graded_at: string | null; marks: number | null };

export default async function AssignmentsPage({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ error?: string; notice?: string }> }) {
  const { id } = await params;
  const sp = await searchParams;
  const { profile, supabase, batch, manages } = await loadBatch(id);
  const [{ data: list }, { data: subs }, { count: studentCount }] = await Promise.all([
    supabase.from("assignments").select("id, title, due_at, max_marks, is_capstone, published, topic_tags").eq("batch_id", id).order("due_at", { ascending: true, nullsFirst: false }).returns<A[]>(),
    supabase.from("submissions").select("assignment_id, student_id, is_late, graded_at, marks, assignments!inner(batch_id)").eq("assignments.batch_id", id).returns<Sub[]>(),
    supabase.from("enrollments").select("id", { count: "exact", head: true }).eq("batch_id", id).eq("status", "approved"),
  ]);
  const now = Date.now();

  function studentStatus(a: A) {
    const mine = subs?.find((s) => s.assignment_id === a.id && s.student_id === profile.id);
    if (mine?.graded_at) return <StatusBadge status="graded" label={`Graded · ${mine.marks ?? "—"}/${a.max_marks}`} />;
    if (mine) return <StatusBadge status={mine.is_late ? "late" : "submitted"} label={mine.is_late ? "Submitted late" : "Submitted"} />;
    if (a.due_at && new Date(a.due_at).getTime() < now) return <StatusBadge status="missing" label="Missing" />;
    return <StatusBadge status="pending" label="To do" />;
  }

  return (
    <Shell profile={profile}>
      <Flash error={sp.error} notice={sp.notice} />
      <BatchHeader batch={batch} active="assignments" />
      {manages && (
        <div className="mb-6 flex justify-end">
          <Link href={`/batches/${id}/assignments/new`} className="btn">New assignment</Link>
        </div>
      )}
      {!list?.length ? (
        <EmptyState title="No assignments yet">{manages ? "Create the first one, or a capstone milestone." : "Your mentor will post assignments here."}</EmptyState>
      ) : (
        <div className="grid gap-3">
          {list.map((a) => {
            const forA = (subs ?? []).filter((s) => s.assignment_id === a.id);
            const toGrade = forA.filter((s) => !s.graded_at).length;
            return (
              <Link key={a.id} href={`/batches/${id}/assignments/${a.id}`} className="card flex flex-wrap items-center gap-4">
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    {a.is_capstone && <span className="badge bg-violet-50 text-violet-700 ring-1 ring-violet-600/20 dark:bg-violet-500/10 dark:text-violet-300">Capstone</span>}
                    <h3 className="font-medium">{a.title}</h3>
                    {manages && !a.published && <StatusBadge status="draft" />}
                  </div>
                  <p className="muted mt-1">
                    Due {fmtDue(a.due_at, manages ? null : profile.time_zone)} · {a.max_marks} marks
                    {a.topic_tags.length > 0 && ` · ${a.topic_tags.join(", ")}`}
                  </p>
                </div>
                {manages ? (
                  <div className="flex items-center gap-3 text-sm">
                    <span className="muted">{forA.length}/{studentCount ?? 0} submitted</span>
                    {toGrade > 0 && <span className="badge bg-amber-50 text-amber-800 ring-1 ring-amber-600/20 dark:bg-amber-500/10 dark:text-amber-300">{toGrade} to grade</span>}
                  </div>
                ) : (
                  studentStatus(a)
                )}
              </Link>
            );
          })}
        </div>
      )}
    </Shell>
  );
}
