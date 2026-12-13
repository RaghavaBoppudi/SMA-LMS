"use client";
import { useState } from "react";
import { deleteAccount, signOut } from "@/lib/actions";
import { Confirm, useAct } from "@/components/client";
import { I } from "@/components/ui";

export function SignOutRow() {
  return (
    <button type="button" className="row ic" onClick={() => signOut()}>
      <span className="ico"><I n="arrow_right_square" /></span>
      <span className="tx"><span className="t1" style={{ display: "block" }}>Sign out</span></span>
    </button>
  );
}

export function DeleteAccountRow({ student }: { student: boolean }) {
  const [ask, setAsk] = useState(false);
  const { act, pending } = useAct();
  return (
    <>
      <button type="button" className="row ic" disabled={pending} onClick={() => setAsk(true)}>
        <span className="ico"><I n="trash" /></span>
        <span className="tx">
          <span className="t1" style={{ display: "block", color: "var(--red)" }}>{pending ? "Deleting…" : "Delete account"}</span>
          <span className="t2" style={{ display: "block" }}>{student ? "Removes your sign-in, enrollments, files and grades" : "Removes your sign-in and your grading access"}</span>
        </span>
      </button>
      {ask && (
        <Confirm title="Delete your account?" ok="Delete account" onClose={() => setAsk(false)}
          msg={student ? "Your enrollments, submissions, uploaded files and grades are deleted for good. Download anything you want to keep first. This can’t be undone." : "Your sign-in is deleted and you’re taken off every course. Grades you gave stay, without your name. This can’t be undone."}
          onOk={() => { setAsk(false); act(() => deleteAccount(), { go: true }); }} />
      )}
    </>
  );
}
