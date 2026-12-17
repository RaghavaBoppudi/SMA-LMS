"use client";
// Interactive parts of the course tabs: the announcement form, the new
// assignment sheet, the notes drop zone and the enrollment request picker.

import { useRef, useState } from "react";
import { useRouter } from "next/navigation";
import * as A from "@/lib/actions";
import type { Result } from "@/lib/actions";
import { Confirm, DeleteWarning, Sheet, toast, useAct } from "@/components/client";
import type { EditableAssignment } from "@/lib/queries";
import { Av, I } from "@/components/ui";
import { tzLabel } from "@/lib/format";

const clearErrs = (f: HTMLElement) => {
  f.querySelectorAll(".bad").forEach((x) => x.classList.remove("bad"));
  f.querySelectorAll("[data-err]").forEach((x) => (x.textContent = ""));
};
const showErr = (f: HTMLElement, r: Result) => {
  if (r.ok) return;
  const el = r.field ? (f.querySelector(`[name="${r.field}"]`) as HTMLElement | null) : null;
  const slot = r.field ? f.querySelector(`[data-err="${r.field}"]`) : null;
  if (el) el.classList.add("bad");
  if (slot) slot.textContent = r.error;
  el?.focus();
};

// ---------------- announcements ----------------
export function AnnounceForm({ courseId }: { courseId: string }) {
  const form = useRef<HTMLFormElement>(null);
  const { act, pending } = useAct();
  return (
    <form ref={form} className="card pad form" noValidate style={{ marginBottom: 20 }}
      onSubmit={async (e) => {
        e.preventDefault();
        const f = form.current!;
        clearErrs(f);
        const r = await act(() => A.postAnnouncement(courseId, new FormData(f)), { quiet: false });
        if (r.ok) f.reset(); else showErr(f, r);
      }}>
      <label className="fl"><span>Title</span><input className="inp" name="title" placeholder="What’s it about?" /><div className="err" data-err="title" /></label>
      <label className="fl"><span>Message</span><textarea className="inp" name="body" placeholder="Students see this on the course’s Announcements tab." /><div className="err" data-err="body" /></label>
      <div className="actions right"><button className="btn p" type="submit" disabled={pending}>{pending ? <span className="spin" /> : "Post"}</button></div>
    </form>
  );
}

// ---------------- new and edit assignment ----------------
const TYPES = ["any", "ipynb", "py", "sql", "csv", "pdf", "docx", "zip"];

/** "New assignment", or with `a`, "Edit" for an existing one. */
export function AssignmentSheet({ courseId, graders, a, defaultMb }: { courseId: string; graders: { id: string; name: string }[]; a?: EditableAssignment; defaultMb: number }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      {a ? <button type="button" className="btn s sm" onClick={() => setOpen(true)}>Edit</button>
        : <button type="button" className="btn p" onClick={() => setOpen(true)}><I n="plus" />New assignment</button>}
      {open && <AssignmentForm courseId={courseId} graders={graders} a={a} defaultMb={defaultMb} onClose={() => setOpen(false)} />}
    </>
  );
}

function AssignmentForm({ courseId, graders, a, defaultMb, onClose }: { courseId: string; graders: { id: string; name: string }[]; a?: EditableAssignment; defaultMb: number; onClose: () => void }) {
  const router = useRouter();
  const box = useRef<HTMLDivElement>(null);
  const { act, pending } = useAct();
  const [types, setTypes] = useState<string[]>(a?.types ?? ["ipynb"]);
  const [pick, setPick] = useState<string[]>(a?.graders ?? graders.map((g) => g.id));
  const [rub, setRub] = useState<{ label: string; pts: string }[]>(a?.rubric ?? [{ label: "Correctness", pts: "6" }, { label: "Code quality", pts: "2" }, { label: "Explanation", pts: "2" }]);
  const locked = !!a?.graded; // scores point at these lines
  const total = rub.reduce((t, r) => t + (Number(r.pts) || 0), 0);
  const toggle = (arr: string[], set: (v: string[]) => void, v: string) => set(arr.includes(v) ? arr.filter((x) => x !== v) : [...arr, v]);
  const toggleType = (t: string) => setTypes((cur) => (t === "any" ? (cur.includes("any") ? [] : ["any"]) : cur.includes(t) ? cur.filter((x) => x !== t) : [...cur.filter((x) => x !== "any"), t]));

  const submit = async () => {
    const f = box.current!;
    clearErrs(f);
    const v = (n: string) => (f.querySelector(`[name="${n}"]`) as HTMLInputElement).value;
    const r = await act(() => A.saveAssignment({
      id: a?.id, courseId, title: v("title"), instructions: v("instructions"), dueDate: v("due"), dueTime: v("dueTime"), lateBlock: v("late") === "block",
      types, graders: pick, rubric: rub.map((x) => ({ label: x.label, max_points: Number(x.pts) })), maxMb: Number(v("max_mb")) || null,
    }));
    if (r.ok) {
      onClose();
      if (!a && typeof r.data === "string") router.push(`/assignments/${r.data}/submissions`);
    } else showErr(f, r);
  };

  return (
        <Sheet title={a ? "Edit assignment" : "New assignment"} ok={a ? "Save" : "Publish"} busy={pending} onOk={submit} onClose={onClose}>
          <div className="form" ref={box}>
            <label className="fl"><span>Title</span><input className="inp" name="title" defaultValue={a?.title} placeholder="Week 5: Logistic regression" /><div className="err" data-err="title" /></label>
            <label className="fl"><span>Instructions</span><textarea className="inp" name="instructions" defaultValue={a?.instructions} placeholder="What should students hand in?" /></label>
            <div className="two">
              <label className="fl"><span>Due date</span><input className="inp" type="date" name="due" defaultValue={a?.due} /><div className="err" data-err="due" /></label>
              <label className="fl"><span>Time ({tzLabel(Intl.DateTimeFormat().resolvedOptions().timeZone)})</span><input className="inp" type="time" name="dueTime" defaultValue={a?.dueTime ?? "21:30"} /></label>
            </div>
            <label className="fl"><span>Late work</span>
              <select className="inp" name="late" defaultValue={a?.lateBlock ? "block" : "accept"}><option value="accept">Accept, marked late</option><option value="block">Don’t accept</option></select>
            </label>
            <div className="fl"><span>Accepted files</span>
              <div className="chips" data-name="types">
                {TYPES.map((t) => (
                  <button key={t} type="button" className="chip" aria-pressed={types.includes(t)} onClick={() => toggleType(t)}>
                    {types.includes(t) && <I n="checkmark" />}{t === "any" ? "Any type" : "." + t}
                  </button>
                ))}
              </div>
              <input type="hidden" name="types" />
              <div className="err" data-err="types">{types.length ? "" : "Pick at least one type, or Any type"}</div>
            </div>
            <label className="fl"><span>Largest file</span>
              <select className="inp" name="max_mb" defaultValue={a?.maxMb ? String(a.maxMb) : ""}>
                <option value="">{defaultMb} MB (default)</option>
                {[10, 20, 50].filter((m) => m !== defaultMb).map((m) => <option key={m} value={m}>{m} MB</option>)}
              </select>
              <div className="err" data-err="max_mb" />
              <small>Per file. Notebooks with outputs or zipped datasets may need more.</small>
            </label>
            <div className="fl"><span>Graders</span>
              <div className="chips">
                {graders.length ? graders.map((g) => (
                  <button key={g.id} type="button" className="chip" aria-pressed={pick.includes(g.id)} onClick={() => toggle(pick, setPick, g.id)}>
                    {pick.includes(g.id) && <I n="checkmark" />}{g.name}
                  </button>
                )) : <span className="note" style={{ margin: 0 }}>No graders on this course yet.</span>}
              </div>
              <small>{pick.length > 1 ? "They share one queue. Each submission is held for whoever opens it." : pick.length ? "" : "You’ll grade every submission yourself."}</small>
            </div>
            <div className="fl"><span>Rubric · {total} points</span>
              <div className="list">
                {rub.map((r, i) => (
                  <div className="rub" key={i}>
                    <input className="inp sm" style={{ width: "100%" }} value={r.label} placeholder="Criterion" aria-label="Criterion name" readOnly={locked}
                      onChange={(e) => setRub(rub.map((x, j) => (j === i ? { ...x, label: e.target.value } : x)))} />
                    <input className="inp sm" style={{ width: 72, textAlign: "center" }} value={r.pts} inputMode="numeric" aria-label="Points" readOnly={locked}
                      onChange={(e) => setRub(rub.map((x, j) => (j === i ? { ...x, pts: e.target.value.replace(/[^0-9.]/g, "") } : x)))} />
                    <button type="button" className="btn d sm" aria-label="Remove criterion" disabled={locked || rub.length < 2} onClick={() => setRub(rub.filter((_, j) => j !== i))}><I n="minus_circle" /></button>
                  </div>
                ))}
              </div>
              <input type="hidden" name="rubric" />
              <div className="err" data-err="rubric" />
              {locked ? <small>The rubric can’t change because work has been graded.</small> : <button type="button" className="btn t sm" onClick={() => setRub([...rub, { label: "", pts: "" }])}><I n="plus" />Add criterion</button>}
            </div>
          </div>
        </Sheet>
  );
}

/** Edit and Delete for one assignment. */
export function AssignmentActions({ courseId, graders, a, defaultMb }: { courseId: string; graders: { id: string; name: string }[]; a: EditableAssignment; defaultMb: number }) {
  const [ask, setAsk] = useState(false);
  const { act, pending } = useAct();
  const del = () => { setAsk(false); act(() => A.deleteAssignment(a.id, courseId), { go: true }); };
  return (
    <div className="actions">
      <AssignmentSheet courseId={courseId} graders={graders} a={a} defaultMb={defaultMb} />
      <button type="button" className="btn d sm" disabled={pending} onClick={() => setAsk(true)}>Delete</button>
      {ask && (a.submitted ? (
        <DeleteWarning title={`Delete ${a.title}?`} ok="Delete assignment" onClose={() => setAsk(false)} onOk={del}
          items={["The assignment and its rubric", `${a.submitted} submission${a.submitted === 1 ? "" : "s"}, and the uploaded files`, ...(a.graded ? [`${a.graded} grade${a.graded === 1 ? "" : "s"} and feedback`] : [])]} />
      ) : <Confirm title={`Delete ${a.title}?`} msg="No one has submitted yet. This can’t be undone." ok="Delete" onClose={() => setAsk(false)} onOk={del} />)}
    </div>
  );
}

// ---------------- course notes upload ----------------
export function CourseFileDrop({ courseId }: { courseId: string }) {
  const [busy, setBusy] = useState<string[]>([]);
  const [over, setOver] = useState(false);
  const router = useRouter();
  const send = async (list: FileList | null) => {
    if (!list?.length) return;
    const files = [...list];
    setBusy(files.map((f) => f.name));
    for (const file of files) {
      const intent = { name: file.name, size: file.size, type: file.type || "application/octet-stream" };
      const b = await A.beginCourseFile(courseId, intent);
      if (!b.ok) { toast(b.error, "exclamationmark_circle"); continue; }
      const { path, url } = b.data as { path: string; url: string };
      const put = await fetch(url, { method: "PUT", body: file, headers: { "content-type": intent.type, "x-upsert": "false" } }).catch(() => null);
      if (!put?.ok) { toast(`${file.name} didn’t upload. Try again.`, "exclamationmark_circle"); continue; }
      const r = await A.finishCourseFile(courseId, intent, path);
      toast(r.ok ? r.message ?? "Uploaded" : r.error, r.ok ? undefined : "exclamationmark_circle");
    }
    setBusy([]);
    router.refresh();
  };
  return (
    <label className={`drop${over ? " over" : ""}`} style={{ marginBottom: 4 }}
      onDragOver={(e) => { e.preventDefault(); setOver(true); }} onDragLeave={() => setOver(false)}
      onDrop={(e) => { e.preventDefault(); setOver(false); send(e.dataTransfer.files); }}>
      {busy.length ? <span className="spin" style={{ color: "var(--acc)", margin: "0 auto 8px", display: "block" }} /> : <I n="cloud_upload" />}
      <b>{busy.length ? `Uploading ${busy.length === 1 ? busy[0] : busy.length + " files"}…` : "Drop slides or notes"}</b>
      <div>Stored in the portal. Students can open them right away. Up to 50 MB each.</div>
      <input type="file" multiple className="vh" disabled={!!busy.length} onChange={(e) => { send(e.target.files); e.target.value = ""; }} />
    </label>
  );
}

// ---------------- enrollment requests ----------------
export function RequestsPicker({ seatsLeft, seats, requests }: { seatsLeft: number; seats: number; requests: { id: string; name: string; sub: string }[] }) {
  const [sel, setSel] = useState<string[]>([]);
  const { act, pending } = useAct();
  const over = sel.length > seatsLeft;
  const decide = (approve: boolean) => act(() => A.decideEnrollment(sel, approve), { then: () => setSel([]) });
  return (
    <>
      <div className="banner n"><I n="person_2" /><span>{seatsLeft} of {seats} seats left{over && <> · <b style={{ color: "var(--error)" }}>More selected than seats</b></>}</span></div>
      <div className="list">
        {requests.map((r) => (
          <label key={r.id} className="row ic" style={{ cursor: "pointer" }}>
            <input type="checkbox" checked={sel.includes(r.id)} onChange={() => setSel(sel.includes(r.id) ? sel.filter((x) => x !== r.id) : [...sel, r.id])} />
            <Av n={r.name} size={32} />
            <span className="tx"><span className="t1" style={{ display: "block" }}>{r.name}</span><span className="t2" style={{ display: "block" }}>{r.sub}</span></span>
          </label>
        ))}
      </div>
      <div className="actions mt2">
        <button type="button" className="btn p" disabled={pending || !sel.length || over} onClick={() => decide(true)}>Approve{sel.length ? " " + sel.length : ""}</button>
        <button type="button" className="btn s" disabled={pending || !sel.length} onClick={() => decide(false)}>Decline</button>
        <button type="button" className="btn t" onClick={() => setSel(sel.length === requests.length ? [] : requests.map((r) => r.id))}>{sel.length === requests.length ? "Clear" : "Select all"}</button>
      </div>
    </>
  );
}
