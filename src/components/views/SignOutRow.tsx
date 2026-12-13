"use client";
import { signOut } from "@/lib/actions";
import { I } from "@/components/ui";

export function SignOutRow() {
  return (
    <button type="button" className="row ic" onClick={() => signOut()}>
      <span className="ico"><I n="arrow_right_square" /></span>
      <span className="tx"><span className="t1" style={{ display: "block", color: "var(--red)" }}>Sign out</span></span>
    </button>
  );
}
