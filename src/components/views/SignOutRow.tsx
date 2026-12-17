"use client";
// Sign out and Delete account live far apart in Settings: Sign out next to the
// profile at the top, Delete account alone at the very bottom, behind a typed
// confirmation. Nobody should hit one while reaching for the other.
import { useState } from "react";
import { deleteAccount, signOut } from "@/lib/actions";
import { DeleteWarning, useAct } from "@/components/client";
import { I } from "@/components/ui";

export function SignOutButton() {
  const [busy, setBusy] = useState(false);
  return (
    <button type="button" className="btn s sm" disabled={busy} onClick={() => { setBusy(true); signOut(); }}>
      <I n="arrow_right_square" />{busy ? "Signing out…" : "Sign out"}
    </button>
  );
}

export function DeleteAccount({ student }: { student: boolean }) {
  const [ask, setAsk] = useState(false);
  const { act, pending } = useAct();
  return (
    <div className="danger">
      <div>
        <b>Delete account</b>
        <p>{student ? "Removes your sign-in, enrollments, uploaded files and grades. Download anything you want to keep first." : "Removes your sign-in and your grading access. Grades you gave stay with the students."}</p>
      </div>
      <button type="button" className="btn d" disabled={pending} onClick={() => setAsk(true)}>{pending ? "Deleting…" : "Delete account…"}</button>
      {ask && (
        <DeleteWarning title="Delete your account?" onClose={() => setAsk(false)}
          items={student ? ["Your sign-in and profile", "Your course enrollments", "Every assignment you submitted, and the uploaded files", "Your grades and feedback"] : ["Your sign-in and profile", "Your place on every course you grade"]}
          keeps={student ? "Download anything you want to keep before you continue." : "Grades you gave stay with the students, without your name."}
          onOk={() => { setAsk(false); act(() => deleteAccount(), { go: true }); }} />
      )}
    </div>
  );
}
