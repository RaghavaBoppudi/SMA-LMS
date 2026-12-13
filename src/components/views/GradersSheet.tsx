"use client";
import { useState } from "react";
import { setAssignmentGraders } from "@/lib/actions";
import { Sheet, useAct } from "@/components/client";
import { I } from "@/components/ui";

/** "Change" on the Graders row of an assignment: pick from the course's graders. */
export function GradersSheet({ assignmentId, all, current }: { assignmentId: string; all: { id: string; name: string }[]; current: string[] }) {
  const [open, setOpen] = useState(false);
  const [pick, setPick] = useState(current);
  const { act, pending } = useAct();
  return (
    <>
      <button type="button" className="btn t sm" onClick={() => { setPick(current); setOpen(true); }}>Change</button>
      {open && (
        <Sheet title="Graders" ok="Save" busy={pending} onClose={() => setOpen(false)}
          onOk={() => act(() => setAssignmentGraders(assignmentId, pick), { then: () => setOpen(false) })}>
          <div className="form">
            <div className="fl">
              <span>Who grades this assignment</span>
              <div className="chips">
                {all.length ? all.map((g) => (
                  <button key={g.id} type="button" className="chip" aria-pressed={pick.includes(g.id)} onClick={() => setPick(pick.includes(g.id) ? pick.filter((x) => x !== g.id) : [...pick, g.id])}>
                    {pick.includes(g.id) && <I n="checkmark" />}{g.name}
                  </button>
                )) : <span className="note" style={{ margin: 0 }}>Add graders on the course’s People tab first.</span>}
              </div>
              <small>{pick.length > 1 ? "They share one queue. Each submission is held for whoever opens it." : pick.length ? "" : "You’ll grade every submission yourself."}</small>
            </div>
          </div>
        </Sheet>
      )}
    </>
  );
}
