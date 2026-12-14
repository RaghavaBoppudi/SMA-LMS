"use client";
// The grading panel: file preview tabs, rubric steppers, feedback and the
// release / send-for-approval button.

import { useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { saveGrade } from "@/lib/actions";
import { useAct } from "@/components/client";
import { I } from "@/components/ui";

export function PreviewTabs({ tabs }: { tabs: { name: string; href: string; node: ReactNode }[] }) {
  const [i, setI] = useState(0);
  return (
    <div className="prev">
      <div className="ph" style={{ alignItems: "center" }}>
        {tabs.map((t, j) => <button key={j} type="button" className="chip" aria-pressed={i === j} onClick={() => setI(j)}>{t.name}</button>)}
        {tabs[i] && <a className="btn s sm" href={tabs[i].href} download style={{ marginLeft: "auto", flexShrink: 0 }}><i className="f7-icons" aria-hidden="true">arrow_down_circle</i> Download</a>}
      </div>
      {tabs[i]?.node}
    </div>
  );
}

export function GradeForm({ submissionId, rubric, initial, feedback, student, teaches, isDraft, points, next }: {
  submissionId: string; rubric: { id: string; label: string; max: number }[]; initial: Record<string, number> | null; feedback: string;
  student: string; teaches: boolean; isDraft: boolean; points: number; next: string;
}) {
  const [vals, setVals] = useState<string[]>(rubric.map((r) => (initial?.[r.id] != null ? String(initial[r.id]) : "")));
  const [fb, setFb] = useState(feedback);
  const router = useRouter();
  const { act, pending } = useAct();
  const total = vals.reduce((t, v) => t + (Number(v) || 0), 0);
  const ok = vals.every((v, i) => v !== "" && Number(v) >= 0 && Number(v) <= rubric[i].max);
  const set = (i: number, v: string) => setVals(vals.map((x, j) => (j === i ? v : x)));
  const step = (i: number, d: number) => set(i, String(Math.min(rubric[i].max, Math.max(0, (Number(vals[i]) || 0) + d))));
  const send = () =>
    act(() => saveGrade(submissionId, Object.fromEntries(rubric.map((r, i) => [r.id, Number(vals[i])])), fb, teaches), {
      then: () => router.push(next),
    });

  return (
    <div>
      <div className="gh" style={{ fontSize: 13, fontWeight: 600, color: "var(--ink2)", margin: "0 4px 8px" }}>Rubric</div>
      <div className="list">
        {rubric.map((r, i) => (
          <div className="rub" key={r.id}>
            <span className="tx">
              <span style={{ fontWeight: 500 }}>{r.label}</span>
              {vals[i] !== "" && Number(vals[i]) > r.max && <div className="err">Max is {r.max}</div>}
            </span>
            <span className="step">
              <button type="button" aria-label="Decrease" onClick={() => step(i, -1)}><I n="minus" /></button>
              <input inputMode="decimal" aria-label={`${r.label} score`} value={vals[i]} placeholder="–" onChange={(e) => set(i, e.target.value.replace(/[^0-9.]/g, ""))} />
              <span className="of">/{r.max}</span>
              <button type="button" aria-label="Increase" onClick={() => step(i, 1)}><I n="plus" /></button>
            </span>
          </div>
        ))}
        <div className="total" style={{ borderTop: "1px solid var(--line)" }}>
          <span style={{ color: "var(--ink2)", fontWeight: 500 }}>Total</span>
          <b>{total}<span style={{ fontSize: 17, color: "var(--ink2)" }}>/{points}</span></b>
        </div>
      </div>
      <label className="fl mt">
        <span>Feedback for {student}</span>
        <textarea className="inp" value={fb} onChange={(e) => setFb(e.target.value)} placeholder="What went well, and one thing to improve." />
      </label>
      <div className="actions mt">
        <button type="button" className="btn p l" style={{ flex: 1 }} disabled={!ok || pending} onClick={send}>
          {pending ? <span className="spin" /> : teaches ? (isDraft ? "Approve and release" : "Grade and release") : isDraft ? "Update and resend" : "Send for approval"}
        </button>
      </div>
      <p className="note" style={{ textAlign: "center" }}>{teaches ? "The student is emailed when you release it." : "Your instructor approves it before the student sees it."}</p>
    </div>
  );
}
