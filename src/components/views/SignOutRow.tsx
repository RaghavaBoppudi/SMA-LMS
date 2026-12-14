"use client";
import { useState } from "react";
import { deleteAccount, signOut } from "@/lib/actions";
import { DeleteWarning, useAct } from "@/components/client";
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
        <DeleteWarning title="Delete your account?" onClose={() => setAsk(false)}
          items={student ? ["Your sign-in and profile", "Your course enrollments", "Every assignment you submitted, and the uploaded files", "Your grades and feedback"] : ["Your sign-in and profile", "Your place on every course you grade"]}
          keeps={student ? "Download anything you want to keep before you continue." : "Grades you gave stay with the students, without your name."}
          onOk={() => { setAsk(false); act(() => deleteAccount(), { go: true }); }} />
      )}
    </>
  );
}
