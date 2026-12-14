"use client";
// Admin People: the invite sheet and the per-person sheet.

import { useRef, useState } from "react";
import * as A from "@/lib/actions";
import type { Result } from "@/lib/actions";
import { Confirm, Sheet, toast, useAct, DeleteWarning } from "@/components/client";
import { Av, I, Pill } from "@/components/ui";

const linkToast = (r: Result) => {
  // Mock mode only: no email is sent, so show the invite link instead.
  if (r.ok && typeof r.data === "string") toast(r.message ?? "Invite ready", undefined, { href: r.data, label: "Open link" });
};

export function InviteSheet() {
  const [open, setOpen] = useState(false);
  const form = useRef<HTMLFormElement>(null);
  const { act, pending } = useAct();
  const submit = async () => {
    const f = form.current!;
    f.querySelectorAll("[data-err]").forEach((x) => (x.textContent = ""));
    f.querySelectorAll(".bad").forEach((x) => x.classList.remove("bad"));
    const r = await act(() => A.inviteStaff(new FormData(f)), { quiet: true });
    if (r.ok) { setOpen(false); if (typeof r.data === "string") linkToast(r); else toast(r.message ?? "Invite sent"); }
    else if (r.field) {
      f.querySelector(`[name="${r.field}"]`)?.classList.add("bad");
      const e = f.querySelector(`[data-err="${r.field}"]`);
      if (e) e.textContent = r.error;
    }
  };
  return (
    <>
      <button type="button" className="btn p" onClick={() => setOpen(true)}><I n="plus" />Invite</button>
      {open && (
        <Sheet title="Invite staff" ok="Send invite" busy={pending} onOk={submit} onClose={() => setOpen(false)}>
          <form ref={form} className="form" noValidate onSubmit={(e) => { e.preventDefault(); submit(); }}>
            <label className="fl"><span>Their Google email</span><input className="inp" name="email" type="email" placeholder="name@gmail.com" /><div className="err" data-err="email" />
              <small>They sign in with Google using exactly this address. The link works for 7 days.</small></label>
            <label className="fl"><span>Role</span>
              <select className="inp" name="role" defaultValue="instructor"><option value="instructor">Instructor</option><option value="grader">Grader</option></select>
            </label>
            <p className="note" style={{ margin: 0 }}>Instructors and graders can only join by invite. Students sign up themselves and request a seat in a batch.</p>
            <button type="submit" hidden />
          </form>
        </Sheet>
      )}
    </>
  );
}

type Person = { kind: "user" | "invite"; id: string; name: string; email: string; role: "student" | "grader" | "instructor" | "admin"; status: "active" | "deactivated" | "invited"; expires: string; meta: string };

export function PersonRow({ p, me }: { p: Person; me: string }) {
  const [open, setOpen] = useState(false);
  const [ask, setAsk] = useState<null | "deact" | "revoke" | "delete">(null);
  const [role, setRole] = useState(p.role);
  const { act, pending } = useAct();
  const label = p.name || p.email;
  const done = () => setOpen(false);
  const save = () => {
    if (role === p.role) return done();
    const f = new FormData();
    f.set("role", role);
    act(() => A.setRole(p.id, f), { then: done });
  };
  return (
    <>
      <button type="button" className="row ic" onClick={() => setOpen(true)}>
        <Av n={label} size={32} />
        <span className="tx">
          <span className="t1" style={{ display: "block" }}>{label}</span>
          <span className="t2" style={{ display: "block" }}>{p.name && p.email ? p.email + " · " : ""}{p.role[0].toUpperCase() + p.role.slice(1)}</span>
        </span>
        <span className="rt">
          {p.status === "invited" ? <Pill c="o">Invited</Pill> : p.status === "deactivated" ? <Pill>Deactivated</Pill> : null}
          <i className="f7-icons chev">chevron_right</i>
        </span>
      </button>
      {open && (
        <Sheet title={label} ok={p.kind === "user" ? "Save" : "Done"} busy={pending} onOk={p.kind === "user" ? save : done} onClose={done}>
          <div className="form">
            <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
              <Av n={label} size={52} />
              <div><b style={{ fontSize: 17 }}>{label}</b><div style={{ color: "var(--ink2)", fontSize: 14 }}>{p.meta}</div></div>
            </div>
            {p.kind === "user" ? (
              <>
                <label className="fl"><span>Role</span>
                  <select className="inp" value={role} disabled={p.id === me} onChange={(e) => setRole(e.target.value as Person["role"])}>
                    <option value="student">Student</option><option value="grader">Grader</option><option value="instructor">Instructor</option><option value="admin">Admin</option>
                  </select>
                  {p.id === me && <small>You can’t change your own role.</small>}
                </label>
                {p.id !== me && (
                  <div className="actions">
                    {p.status === "active"
                      ? <button type="button" className="btn s" onClick={() => setAsk("deact")}>Deactivate</button>
                      : <button type="button" className="btn s" onClick={() => act(() => A.setStatus(p.id, "active"), { then: done })}>Reactivate</button>}
                    <button type="button" className="btn d" onClick={() => setAsk("delete")}>Delete account</button>
                  </div>
                )}
                {p.id === me && <small className="note" style={{ margin: 0 }}>To delete your own account, use Settings.</small>}
              </>
            ) : (
              <div className="actions">
                <button type="button" className="btn s" disabled={pending} onClick={() => act(() => A.resendInvite(p.id), { quiet: true, then: (r) => { if (r.ok && typeof r.data === "string") linkToast(r); else if (r.ok) toast(r.message ?? "Sent"); done(); } })}>Resend link</button>
                <button type="button" className="btn d" onClick={() => setAsk("revoke")}>Cancel invite</button>
              </div>
            )}
          </div>
        </Sheet>
      )}
      {ask === "deact" && <Confirm title={`Deactivate ${label}?`} msg="They’re signed out everywhere and can’t sign in. Their work and grades are kept." ok="Deactivate" onClose={() => setAsk(null)} onOk={() => { setAsk(null); act(() => A.setStatus(p.id, "deactivated"), { then: done }); }} />}
      {ask === "delete" && <DeleteWarning title={`Delete ${label}’s account?`} onClose={() => setAsk(null)}
        items={p.role === "student" ? ["Their sign-in and profile", "Their course enrollments", "Every assignment they submitted, and the uploaded files", "Their grades and feedback"] : ["Their sign-in and profile", "Their place on every course they grade"]}
        keeps={p.role === "student" ? undefined : "Grades they gave stay with the students, without their name."}
        onOk={() => { setAsk(null); act(() => A.deleteAccount(p.id), { then: done }); }} />}
      {ask === "revoke" && <Confirm title="Cancel this invite?" msg={`The link sent to ${p.email} stops working.`} ok="Cancel invite" onClose={() => setAsk(null)} onOk={() => { setAsk(null); act(() => A.revokeInvite(p.id), { then: done }); }} />}
    </>
  );
}

export function ResendBtn({ id }: { id: string }) {
  const { act, pending } = useAct();
  return (
    <button type="button" className="btn s sm" disabled={pending} onClick={() => act(() => A.resendInvite(id), { quiet: true, then: (r) => { if (r.ok && typeof r.data === "string") linkToast(r); else if (r.ok) toast(r.message ?? "Sent"); } })}>
      {pending ? <span className="spin" /> : "Resend"}
    </button>
  );
}
