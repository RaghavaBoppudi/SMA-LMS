"use client";
import { useRouter } from "next/navigation";
import { useTransition } from "react";
import { mockReset, mockSignIn } from "@/lib/actions";
import { I } from "./ui";
import { toast } from "./client";

const ROLES = ["student", "grader", "instructor", "admin"] as const;

export function DemoBarClient({ role }: { role: string | null }) {
  const router = useRouter();
  const [, start] = useTransition();
  return (
    <div className="demo" role="group" aria-label="View demo as">
      <span>Demo data · View as</span>
      {ROLES.map((r) => (
        <button key={r} type="button" aria-pressed={role === r} onClick={() => start(async () => { await mockSignIn(r); router.push("/"); })}>
          {r[0].toUpperCase() + r.slice(1)}
        </button>
      ))}
      <button type="button" title="Start the demo over" onClick={() => start(async () => { await mockReset(); router.push("/login"); toast("Demo reset", "arrow_counterclockwise"); })}>
        <I n="arrow_counterclockwise" />
      </button>
    </div>
  );
}
