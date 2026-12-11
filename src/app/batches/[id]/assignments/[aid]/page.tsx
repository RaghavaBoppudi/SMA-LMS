import Link from "next/link";
import { notFound } from "next/navigation";
import { Flash, Shell, StatusBadge } from "@/components/Shell";
import { BatchHeader } from "@/components/BatchHeader";
import { approvedStudents, loadBatch } from "@/lib/batch";
import { fmtDue, type RubricLine } from "@/lib/rubric";
import { deleteAssignment, gradeSubmission, publishAssignment, submitWork } from "@/app/batches/assignment-actions";
import type { AssignmentRow } from "@/components/AssignmentForm";

type Submission = {
  id: string; student_id: string; repo_url: string; note: string | null; submitted_at: string; is_late: boolean;
  marks: number | null; rubric_scores: Record<string, number> | null; feedback: string | null; graded_at: string | null;
};

const when = (iso: string, tz?: string | null) =>
  new Intl.DateTimeFormat("en-US", { timeZone: tz ?? "Asia/Kolkata", dateStyle: "medium", timeStyle: "short" }).format(new Date(iso));

export default async function AssignmentPage({ params, searchParams }: { params: Promise<{ id: string; aid: string }>; searchParams: Promise<{ error?: string; notice?: string; filter?: string }> }) {
  const { id, aid } = await params;
  const sp = await searchParams;
  const { profile, supabase, batch, manages } = await loadBatch(id);
  const { data: a } = await supabase.from("assignments").select("*").eq("id", aid).eq("batch_id", id).maybeSingle<AssignmentRow>();
  if (!a) notFound();
  const rubric = (a.rubric ?? []) as RubricLine[];

  const header = (
    <div className="card mb-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-2">
            {a.is_capstone && <span className="badge bg-violet-50 text-violet-700 ring-1 ring-violet-600/20 dark:bg-violet-500/10 dark:text-violet-300">Capstone</span>}
            <h2 className="text-xl font-semibold">{a.title}</h2>
            {manages && !a.published && <StatusBadge status="draft" />}
          </div>
          <p className="muted mt-1">Due {fmtDue(a.due_at, manages ? null : profile.time_zone)} · {a.max_marks} marks{a.topic_tags.length ? ` · ${a.topic_tags.join(", ")}` : ""}</p>
        </div>
        {manages && (
          <div className="flex flex-wrap gap-2">
            {!a.published && (
              <form action={publishAssignment}>
                <input type="hidden" name="batch_id" value={id} /><input type="hidden" name="assignment_id" value={aid} />
                <button className="btn">Publish & email students</button>
              </form>
            )}
            <Link href={`/batches/${id}/assignments/${aid}/edit`} className="btn-secondary">Edit</Link>
            <form action={deleteAssignment}>
              <input type="hidden" name="batch_id" value={id} /><input type="hidden" name="assignment_id" value={aid} />
              <button className="btn-danger py-2" data-confirm="Delete this assignment and all its submissions? This can't be undone.">Delete</button>
            </form>
          </div>
        )}
      </div>
      {a.instructions && <p className="mt-4 whitespace-pre-line text-sm leading-relaxed">{a.instructions}</p>}
      {a.attachment_url && <a href={a.attachment_url} target="_blank" rel="noopener noreferrer" className="link mt-3 inline-block text-sm">📎 Attachment</a>}
      {rubric.length > 0 && (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer font-medium">Rubric ({rubric.length} parts)</summary>
          <ul className="mt-2 grid gap-1 sm:grid-cols-2">{rubric.map((l) => <li key={l.key} className="flex justify-between rounded-lg bg-zinc-50 px-3 py-1.5 dark:bg-zinc-800/50"><span>{l.label}</span><span className="muted">{l.max}</span></li>)}</ul>
        </details>
      )}
    </div>
  );

  // ---------------- Student ----------------
  if (!manages) {
    const { data: mine } = await supabase.from("submissions").select("*").eq("assignment_id", aid).eq("student_id", profile.id).maybeSingle<Submission>();
    const locked = Boolean(mine?.graded_at && !a.allow_resubmit);
    return (
      <Shell profile={profile}>
        <Flash error={sp.error} notice={sp.notice} />
        <BatchHeader batch={batch} active="assignments" />
        <Link href={`/batches/${id}/assignments`} className="muted mb-4 inline-block hover:underline">← Assignments</Link>
        {header}
        <div className="grid gap-6 lg:grid-cols-2">
          {mine?.graded_at && (
            <div className="card">
              <p className="muted">Your grade</p>
              <p className="mt-1 text-3xl font-semibold">{mine.marks ?? "—"} <span className="text-lg text-zinc-400">/ {a.max_marks}</span></p>
              {rubric.length > 0 && mine.rubric_scores && (
                <ul className="mt-3 space-y-1 text-sm">{rubric.map((l) => <li key={l.key} className="flex justify-between"><span>{l.label}</span><span>{mine.rubric_scores?.[l.key] ?? "—"} / {l.max}</span></li>)}</ul>
              )}
              {mine.feedback && <div className="mt-4 rounded-xl bg-zinc-50 p-3 text-sm whitespace-pre-line dark:bg-zinc-800/50">{mine.feedback}</div>}
            </div>
          )}
          <div className="card space-y-3">
            <h3 className="font-medium">{mine ? "Your submission" : "Submit your work"}</h3>
            {mine && (
              <p className="muted">
                Submitted {when(mine.submitted_at, profile.time_zone)} {mine.is_late && <StatusBadge status="late" label="Late" />}
              </p>
            )}
            {locked ? (
              <a href={mine!.repo_url} target="_blank" rel="noopener noreferrer" className="link text-sm break-all">{mine!.repo_url}</a>
            ) : (
              <form action={submitWork} className="space-y-3">
                <input type="hidden" name="batch_id" value={id} /><input type="hidden" name="assignment_id" value={aid} />
                <div>
                  <label className="label">GitHub link to your work</label>
                  <input name="repo_url" type="url" required className="input" defaultValue={mine?.repo_url ?? profile.repo_url ?? ""} placeholder="https://github.com/you/repo/tree/main/week3" />
                </div>
                <div>
                  <label className="label">Note for your mentor (optional)</label>
                  <textarea name="note" rows={3} className="input" defaultValue={mine?.note ?? ""} />
                </div>
                <button className="btn">{mine ? "Resubmit" : "Submit"}</button>
                {mine?.graded_at && <p className="muted">Resubmitting clears your current grade until your mentor reviews it again.</p>}
              </form>
            )}
          </div>
        </div>
      </Shell>
    );
  }

  // ---------------- Mentor / admin: grade the whole batch on one screen ----------------
  const [students, { data: subs }] = await Promise.all([
    approvedStudents(supabase, id),
    supabase.from("submissions").select("*").eq("assignment_id", aid).returns<Submission[]>(),
  ]);
  const rows = students.map((st) => ({ st, sub: subs?.find((s) => s.student_id === st.id) }));
  const filter = sp.filter ?? "all";
  const shown = rows.filter(({ sub }) => filter === "all" || (filter === "todo" && sub && !sub.graded_at) || (filter === "missing" && !sub) || (filter === "graded" && sub?.graded_at));
  const count = (f: string) => rows.filter(({ sub }) => (f === "todo" ? sub && !sub.graded_at : f === "missing" ? !sub : f === "graded" ? sub?.graded_at : true)).length;

  return (
    <Shell profile={profile}>
      <Flash error={sp.error} notice={sp.notice} />
      <BatchHeader batch={batch} active="assignments" />
      <Link href={`/batches/${id}/assignments`} className="muted mb-4 inline-block hover:underline">← Assignments</Link>
      {header}
      <div className="mb-4 flex flex-wrap gap-2">
        {[["all", "All"], ["todo", "To grade"], ["graded", "Graded"], ["missing", "Not submitted"]].map(([k, l]) => (
          <Link key={k} href={`?filter=${k}`} className={`rounded-full px-3 py-1 text-sm ${filter === k ? "bg-brand-600 text-white" : "bg-zinc-100 text-zinc-700 hover:bg-zinc-200 dark:bg-zinc-800 dark:text-zinc-300"}`}>
            {l} ({count(k)})
          </Link>
        ))}
      </div>
      <div className="space-y-3">
        {shown.map(({ st, sub }) => (
          <div key={st.id} id={sub ? `s-${sub.id}` : undefined} className="card">
            <div className="flex flex-wrap items-center gap-3">
              <div className="min-w-0 flex-1">
                <Link href={`/batches/${id}/students/${st.id}`} className="font-medium hover:underline">{st.name ?? st.email}</Link>
                <p className="muted text-xs">{st.email}</p>
              </div>
              {sub ? (
                <>
                  <a href={sub.repo_url} target="_blank" rel="noopener noreferrer" className="btn-secondary py-1.5">Open repo ↗</a>
                  <span className="muted text-xs">{when(sub.submitted_at)}</span>
                  {sub.is_late && <StatusBadge status="late" label="Late" />}
                  {sub.graded_at ? <StatusBadge status="graded" label={`${sub.marks ?? "—"}/${a.max_marks}`} /> : <StatusBadge status="submitted" label="To grade" />}
                </>
              ) : (
                <StatusBadge status="missing" label="Not submitted" />
              )}
            </div>
            {sub?.note && <p className="mt-3 rounded-xl bg-zinc-50 p-3 text-sm whitespace-pre-line dark:bg-zinc-800/50">{sub.note}</p>}
            {sub && (
              <form action={gradeSubmission} className="mt-4 grid gap-3 border-t border-zinc-100 pt-4 dark:border-zinc-800 lg:grid-cols-3" key={sub.graded_at ?? "new"}>
                <input type="hidden" name="batch_id" value={id} /><input type="hidden" name="assignment_id" value={aid} /><input type="hidden" name="submission_id" value={sub.id} />
                {rubric.length > 0 ? (
                  <div className="grid grid-cols-2 gap-2 sm:grid-cols-5 lg:col-span-2">
                    {rubric.map((l) => (
                      <label key={l.key} className="text-xs">
                        <span className="mb-1 block truncate text-zinc-500" title={l.label}>{l.label} /{l.max}</span>
                        <input name={`r_${l.key}`} type="number" min={0} max={l.max} step="0.5" defaultValue={sub.rubric_scores?.[l.key] ?? ""} className="input py-1" />
                      </label>
                    ))}
                  </div>
                ) : (
                  <label className="text-sm">
                    <span className="label">Marks / {a.max_marks}</span>
                    <input name="marks" type="number" min={0} max={a.max_marks} step="0.5" defaultValue={sub.marks ?? ""} className="input" />
                  </label>
                )}
                <div className={rubric.length ? "" : "lg:col-span-2"}>
                  <span className="label">Feedback</span>
                  <textarea name="feedback" rows={rubric.length ? 4 : 2} defaultValue={sub.feedback ?? ""} className="input" />
                </div>
                <div className="lg:col-span-3 flex justify-end">
                  <button className="btn">{sub.graded_at ? "Update grade" : "Save grade & notify"}</button>
                </div>
              </form>
            )}
          </div>
        ))}
        {shown.length === 0 && <p className="muted">Nobody here.</p>}
      </div>
    </Shell>
  );
}
