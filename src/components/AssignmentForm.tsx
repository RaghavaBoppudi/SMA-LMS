import { saveAssignment } from "@/app/batches/assignment-actions";
import { TOPIC_TAGS, isoToIstLocal, type RubricLine } from "@/lib/rubric";

export type AssignmentRow = {
  id: string; title: string; instructions: string | null; attachment_url: string | null; due_at: string | null;
  max_marks: number; is_capstone: boolean; rubric: RubricLine[] | null; topic_tags: string[]; published: boolean; allow_resubmit: boolean;
};

export function AssignmentForm({ batchId, a }: { batchId: string; a?: AssignmentRow }) {
  const customRubric = a?.rubric && !a.is_capstone ? a.rubric.map((l) => `${l.label}: ${l.max}`).join("\n") : "";
  return (
    <form action={saveAssignment} className="card max-w-3xl space-y-5">
      <input type="hidden" name="batch_id" value={batchId} />
      {a && <input type="hidden" name="assignment_id" value={a.id} />}
      <div>
        <label className="label" htmlFor="title">Title</label>
        <input id="title" name="title" className="input" required defaultValue={a?.title} placeholder="Week 3: Pandas groupby and merges" />
      </div>
      <div>
        <label className="label" htmlFor="instructions">Instructions</label>
        <textarea id="instructions" name="instructions" rows={6} className="input" defaultValue={a?.instructions ?? ""} placeholder="What to build, what to push to the repo, how it's graded…" />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="due_at">Due (IST)</label>
          <input id="due_at" name="due_at" type="datetime-local" className="input" defaultValue={isoToIstLocal(a?.due_at ?? null)} />
        </div>
        <div>
          <label className="label" htmlFor="max_marks">Max marks</label>
          <input id="max_marks" name="max_marks" type="number" min={1} step="0.5" className="input" defaultValue={a?.max_marks ?? 10} />
        </div>
      </div>
      <div>
        <label className="label" htmlFor="attachment_url">Attachment link (Drive, optional)</label>
        <input id="attachment_url" name="attachment_url" type="url" className="input" defaultValue={a?.attachment_url ?? ""} placeholder="https://drive.google.com/…" />
      </div>
      <div>
        <span className="label">Topics</span>
        <div className="flex flex-wrap gap-2">
          {TOPIC_TAGS.map((t) => (
            <label key={t} className="flex cursor-pointer items-center gap-1.5 rounded-full border border-zinc-200 px-3 py-1 text-sm has-[:checked]:border-brand-500 has-[:checked]:bg-brand-50 dark:border-zinc-700 dark:has-[:checked]:bg-brand-500/15">
              <input type="checkbox" name="topic_tags" value={t} defaultChecked={a?.topic_tags.includes(t)} className="sr-only" /> {t}
            </label>
          ))}
        </div>
      </div>
      <div className="space-y-2 rounded-xl bg-zinc-50 p-4 dark:bg-zinc-800/40">
        <label className="flex items-center gap-2 text-sm font-medium">
          <input type="checkbox" name="is_capstone" defaultChecked={a?.is_capstone} /> Capstone milestone (uses the 10-topic capstone rubric, scaled to max marks)
        </label>
        <div>
          <label className="label" htmlFor="rubric_lines">Custom rubric (optional, one line each as “Label: points”)</label>
          <textarea id="rubric_lines" name="rubric_lines" rows={3} className="input font-mono text-xs" defaultValue={customRubric} placeholder={"Correctness: 6\nCode quality: 2\nREADME: 2"} />
        </div>
        <label className="flex items-center gap-2 text-sm">
          <input type="checkbox" name="allow_resubmit" defaultChecked={a?.allow_resubmit ?? true} /> Allow resubmission after grading
        </label>
      </div>
      <div className="flex flex-wrap items-center gap-4 border-t border-zinc-100 pt-4 dark:border-zinc-800">
        {!a?.published && (
          <label className="flex items-center gap-2 text-sm font-medium">
            <input type="checkbox" name="publish" /> Publish now and email students
          </label>
        )}
        <button className="btn ml-auto">{a ? "Save changes" : "Create assignment"}</button>
      </div>
    </form>
  );
}
